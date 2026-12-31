import { z } from 'zod'
import { TooLargeError } from '@fairgarden/policy/delivery'
import { API_VERSION, failure, NO_STORE } from './api.ts'
import { signedBy } from './asked.ts'
import { changeOf, DraftError, draftsOf, findDraft, progressOf, recordVoteTold, takeBackVote, type Approvals, type Draft, type Progress } from './drafts.ts'
import { Meeting } from './decision-spec.ts'
import { MOST } from './forms/limits.ts'
import { committeeRef, groupName, knownIn } from './groups.ts'
import { amendingBetween, type Amending } from './handbook/amended.ts'
import { BOARD_APPROVES, LEAD_APPROVES, type Need, type Vote } from './handbook/approval.ts'
import { boardName, executiveName, leadOf } from './handbook/bodies.ts'
import type { Changed } from './handbook/correcting.ts'
import { capitalize } from './handbook/english.ts'
import { emptyHandbook, type Handbook } from './handbook/model.ts'
import { readWhole } from './handbook/whole-change.ts'
import { wordsAskedOf } from './handbook/word-for-word.ts'
import { byService } from './people.ts'
import { resolveSite, type Site } from './site.ts'

/**
 * Drafts as the meetings service has them on the screen of a meeting: which
 * there are, all that one changes, in words, and how the members voted on it.
 * The vote is of one version of that. It is written down here the way an
 * officer's is, and held to all that one is: what the bylaws in force say about
 * notice, how many were there, and how many were for it. Putting it into force
 * is an officer's to do still.
 *
 * It says whose meeting it was, and only the one of everybody who votes can
 * adopt anything: a committee, or an elected board, can vote on a draft too,
 * and what that comes to is for its own minutes to say.
 */

export const MEETINGS = 'meetings'
const TOKEN_TYPE = 'fg-amendment+jwt'

/** The documents without what a draft changes, as it was last saved, and with it: of one that is in force, as they were before it and from then on. */
export const changedBy = async (draft: Draft): Promise<Changed> => (await changedWith(draft)).change

/** The same, with how far along one is that nobody has adopted. */
const changedWith = async (draft: Draft): Promise<{ change: Changed; progress?: Progress }> => {
  if (draft.state === 'adopted') return { change: (await changeOf(draft)) ?? { before: emptyHandbook(), after: emptyHandbook() } }
  const progress = await progressOf(draft)
  return { change: { before: progress.current, after: progress.merged }, progress }
}

/** How many of the members their notice could not be sent to, of this version and once it had gone to the others. */
const unreachedOf = ({ draft, held }: Pick<Progress, 'draft' | 'held'>): { unreached?: number } =>
  held.noticedOn !== undefined && draft.announcedCommit === draft.head && draft.unreached !== null ? { unreached: draft.unreached } : {}

/**
 * Whose approval a draft takes before it is on the members’ agenda, by the name
 * that a sentence has for them, and whether it is there. Where nobody could
 * give it but whoever wrote it, nobody is asked for it.
 */
const approvalsOf = ({ approvals, current }: Pick<Progress, 'approvals' | 'current'>): { from: string; name: string; met: boolean }[] =>
  approvals.flatMap(({ from, met, alone, vacant }) => {
    if (alone || vacant) return []
    const board = from === BOARD_APPROVES || (from === LEAD_APPROVES && leadOf(current.organization) === 'board')
    const name = approvingIn(current, from)
    return [{ from: board ? 'board' : from === LEAD_APPROVES ? 'executive' : `committee:${from}`, name: /^the\s/i.test(name) ? name : `the ${name}`, met }]
  })

/** The same, in words. */
export const amendingOf = async (draft: Draft): Promise<Amending> => {
  const { before, after } = await changedBy(draft)
  return amendingBetween(before, after, draft.effectiveOn)
}

/** From which day it counts, where a draft says one: that is part of what is voted on. */
export const fromWhen = ({ effectiveOn }: Pick<Draft, 'effectiveOn'>): { effectiveOn?: string } => (effectiveOn ? { effectiveOn } : {})

/** One of them, as it is listed, and what it changes. */
const amendment = async ({ url }: Site, draft: Draft) => {
  const { id, title, state } = draft
  const {
    change: { before, after },
    progress,
  } = await changedWith(draft)
  const { texts, version } = amendingBetween(before, after, draft.effectiveOn)
  return {
    texts,
    listed: {
      apiVersion: API_VERSION,
      kind: 'Amendment',
      metadata: { name: id },
      status: { title: title.trim() || 'A change without a name', state, version, ...fromWhen(draft), ...wordsAskedOf(before, after), ...(progress && state !== 'closed' ? { ...progress.held, ...unreachedOf(progress) } : {}), approvals: progress && state !== 'closed' ? approvalsOf(progress) : [], editUrl: `${url}/drafts/${id}` },
    },
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE })
const NOT_FOUND = () => failure(404, 'NotFound', 'There is no such draft.')

/** Answer the meetings service, and nobody else, what it asks in a token of this kind. */
export const answeringMeetings = async (segment: unknown, request: Request, typ: string, answer: (site: Site, sent: string) => Promise<Response>): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  try {
    const asked = await signedBy(site, request, { name: MEETINGS, typ })
    return asked ? await answer(site, asked.sent) : failure(401, 'Unauthorized', 'Only the site’s meetings service asks this, in a request signed for just that with the key it signs in to the id service with.')
  } catch (error) {
    if (error instanceof TooLargeError) return failure(413, 'RequestEntityTooLarge', 'That is more than a meeting has to say.')
    throw error
  }
}

/** One that anybody at a meeting can read, as any member can: not what came with a deployment, which was nobody’s draft. */
export const draftNamed = async ({ tenant }: Site, name: string): Promise<Draft | undefined> => {
  const draft = /^[\w-]{1,64}$/.test(name) ? await findDraft(tenant, name) : undefined
  return draft?.kind === 'repository' ? undefined : draft
}

/** `GET /api/v1alpha1/amendments`: the drafts there are to vote on, those last worked on first. One with nothing saved in it has no words yet. */
export const listAmendments = (segment: unknown, request: Request): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site) => {
    const drafts = (await draftsOf(site.tenant, ['open', 'review'])).filter(({ head, base }) => head !== null && head !== base)
    const items = await Promise.all(drafts.map((draft) => amendment(site, draft)))
    return json({ apiVersion: API_VERSION, kind: 'AmendmentList', metadata: {}, items: items.flatMap(({ listed, texts }) => (texts.length > 0 ? [listed] : [])) })
  })

/** `GET /api/v1alpha1/amendments/{draft}`: one of them, with every text it changes. */
export const readAmendment = (segment: unknown, request: Request, name: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site) => {
    const draft = await draftNamed(site, name)
    if (!draft) return NOT_FOUND()
    const {
      listed: { status, ...rest },
      texts,
    } = await amendment(site, draft)
    return json({ ...rest, status: { ...status, texts } })
  })

/** `GET /api/v1alpha1/amendments/{draft}/change`: all it changes, to be read as a whole. */
export const readAmendmentChange = (segment: unknown, request: Request, name: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site) => {
    const draft = await draftNamed(site, name)
    if (!draft) return NOT_FOUND()
    const change = await changedBy(draft)
    return json({ apiVersion: API_VERSION, kind: 'AmendmentChange', metadata: { name: draft.id }, status: { version: amendingBetween(change.before, change.after, draft.effectiveOn).version, ...fromWhen(draft), ...(await readWhole(change)) } })
  })

/** Everybody who votes: the members, or the board where it alone does. Both go by this name, in every document. */
const WHO_VOTES = 'membership'

const Count = z.number().int().min(0).max(9_999_999)
export const SentVote = z.object({
  apiVersion: z.literal(API_VERSION),
  kind: z.literal('AmendmentVote'),
  spec: z
    .object({
      version: z.string().min(1).max(200).describe('`status.version` of the amendment, as it was when they voted.'),
      revision: z
        .int()
        .min(1)
        .max(2_147_483_647)
        .describe('Which telling of this vote it is: 1 at first, and higher with each correction. One vote is one draft at one meeting, by the id of that. A higher one takes the place of a lower one; the same or a lower one changes nothing, and is answered with what is written down.'),
      body: z.string().regex(/^(?:membership|board|executive|officers|committee:[a-z][a-z0-9-]*)$/).max(100).describe('Whose meeting it was, as the documents name it. Only the vote of `membership` is taken, which is everybody who votes: the members, or the board where it alone does.'),
      heldOn: z.iso.date().refine((day) => day >= '1000', 'That is no day of a meeting.').describe('The day of the meeting, by the organization’s own calendar.'),
      meeting: Meeting.describe('Which meeting it was. A vote told of the same one takes the place of this, and one of another never does.'),
      inFavor: Count,
      against: Count,
      abstained: Count.default(0),
      entitled: Count.describe('How many could have voted.'),
      minutes: z.url({ protocol: /^https?$/ }).max(MOST.note).describe('Where the minutes are.'),
      taken: z.boolean().default(true).describe('`false`, with a higher `revision`, where there was no vote after all: the draft is where it was before that. The counts mean nothing then, and `version` is not looked at.'),
    })
    .refine(({ inFavor, against, abstained, entitled }) => inFavor + against + abstained <= entitled, 'There are more votes than there are people who could vote.'),
})

/** `POST /api/v1alpha1/amendments/{draft}/votes`: how the members voted on it, at a meeting. */
export const takeVote = (segment: unknown, request: Request, name: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site, sent) => {
    let body: unknown
    try {
      body = JSON.parse(sent)
    } catch {
      return failure(422, 'Invalid', 'Send an AmendmentVote as JSON.')
    }
    const read = SentVote.safeParse(body)
    if (!read.success) return failure(422, 'Invalid', z.prettifyError(read.error))
    const draft = await draftNamed(site, name)
    if (!draft) return NOT_FOUND()
    const { version, body: whose, taken, ...vote } = read.data.spec
    if (whose !== WHO_VOTES) return failure(422, 'AnotherBody', `Everybody who votes decides on this, at a meeting of the ${WHO_VOTES}. This was a vote of another body: ${whose}.`)
    // Worked out from the same documents the vote is written down beside, or it could be one of other words by then.
    const seen = { id: draft.head, version: (await amendingOf(draft)).version }
    try {
      const told = await (taken
        ? recordVoteTold(site.tenant, draft.id, byService(MEETINGS), { ...vote, version }, (now) => now.draft.head === seen.id && seen.version === version)
        : takeBackVote(site.tenant, draft.id, byService(MEETINGS), { meeting: vote.meeting, heldOn: vote.heldOn, minutes: vote.minutes, revision: vote.revision }))
      if ('refused' in told) return failure(...REFUSED[told.refused]!)
      const isTaken = 'vote' in told
      const { meeting, heldOn, inFavor, against, abstained, entitled, minutes, revision } = isTaken ? told.vote : { ...NO_VOTE, ...told.takenBack }
      const { progress, instead } = told
      const status = progress ? standingOfVote(progress) : WHEN_OVER[told.draft.state === 'closed' ? 'closed' : 'adopted']
      const isOnThese = isTaken && told.vote.commit === told.draft.head
      const why = !isTaken ? undefined : !isOnThese ? OTHER_WORDS : instead ? `They voted on it again on ${day(instead.heldOn)}, and that is the vote on it now.` : undefined
      return json(
        {
          apiVersion: API_VERSION,
          kind: 'AmendmentVote',
          metadata: { name: draft.id },
          spec: { version: (isTaken && told.vote.version) || version, revision, body: whose, heldOn, meeting, inFavor, against, abstained, entitled, minutes, ...(isTaken ? {} : { taken: false }) },
          // What the draft still takes goes by the vote that counts, where that is another. This one decides nothing.
          status: {
            ...status,
            ...(isOnThese && !instead ? {} : { counts: false }),
            ...(why ? { missing: [why, ...status.missing] } : {}),
            ...(instead ? { instead: { heldOn: instead.heldOn, ...(instead.meeting ? { meeting: instead.meeting } : {}), ...(instead.minutes ? { minutes: instead.minutes } : {}) } } : {}),
          },
        },
        told.written ? 201 : 200
      )
    } catch (error) {
      const refused = error instanceof DraftError ? ((taken ? undefined : NOT_TAKEN_BACK[error.code]) ?? REFUSED[error.code]) : undefined
      if (!refused) throw error
      return failure(...refused)
    }
  })

/** How a vote stands on a draft that is over. */
const WHEN_OVER = {
  adopted: { counts: true, ready: true, missing: [] },
  closed: { counts: false, ready: false, missing: ['The draft was given up.'] },
} as const

const OTHER_WORDS = 'The draft says something else by now than what they voted on.'

/** Where there was no vote after all. */
const NO_VOTE = { inFavor: 0, against: 0, abstained: 0, entitled: 0 }

const NOT_TAKEN_BACK: Partial<Record<DraftError['code'], [number, string, string]>> = {
  finished: [422, 'Finished', 'The draft is in force already, so what is written down of the votes on it stays. What changes the documents again is another draft, or a decision of its own.'],
  on_its_way: [422, 'Finished', 'The repository has the draft already, so it is on its way into force, and what is written down of the votes on it stays.'],
}

const REFUSED: Partial<Record<DraftError['code'], [number, string, string]>> = {
  not_found: [404, 'NotFound', 'There is no such draft.'],
  changed_meanwhile: [409, 'Conflict', 'The draft says something else by now than what they voted on. Read it again.'],
  not_in_review: [422, 'NotInReview', 'The draft has not been sent for review, so nobody has had notice of it. Whoever wrote it sends it, on its page.'],
  finished: [422, 'Finished', 'The draft is in force already, or was given up.'],
  on_its_way: [422, 'Finished', 'The repository has the draft already, so it is on its way into force.'],
}

/*
 * What a vote came to.
 */

export const day = (on: Date | string, timeZone = 'UTC') => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone }).format(typeof on === 'string' ? new Date(`${on}T12:00:00Z`) : on)

/** From when it counts, in a sentence. */
export const takesEffect = (on: string | null): string => (on ? `It takes effect on ${day(on)}.` : 'It takes effect as soon as it is adopted.')

const VOTES = new Set<Need['kind']>(['vote', 'members', 'notice'])

const UNCOUNTED = 'Nobody counted the votes, and what it takes is a share of them, or so many of them, which only a count shows.'
/** Where the chair asked whether anybody objects, how many were there is all that can be too few. */
const nobodyObjected = ({ consent, present, entitled }: Pick<Vote, 'consent' | 'present' | 'entitled'>): string | undefined =>
  consent && typeof present === 'number' ? `Nobody objected, and ${present} of ${entitled} ${present === 1 ? 'was' : 'were'} there.` : undefined
/** Said of a draft that something else has caught up with. */
export const CHOOSE = 'Something adopted since changes the same thing, and one of the two has to be chosen.'

/** Whoever approves something, by the name that they have in it. */
const approvingIn = (current: Handbook, from: Approvals['from']): string => {
  const { organization } = current
  if (from === BOARD_APPROVES || (from === LEAD_APPROVES && leadOf(organization) === 'board')) return boardName(organization)
  return from === LEAD_APPROVES ? executiveName(organization) : (groupName(committeeRef(from), knownIn(current, [])) ?? from)
}

/** What there is yet to come of what one thing asks, in words. */
export const missingOf = (need: Need, { current }: Pick<Progress, 'current'>): string[] => {
  const { organization } = current
  if (need.met) return []
  if (need.kind === 'approvals') {
    const who = approvingIn(current, need.from)
    const left = need.needed - need.given.length
    return [left === 1 ? `Somebody on the ${who} still has to approve it.` : `${left} people on the ${who} still have to approve it.`]
  }
  if (need.kind === 'settled') return need.against.map(({ title, says }) => `It goes against “${title}”, and one of the two has to be changed first. ${says}`)
  if (need.kind === 'no_objections') return ['Somebody whose approval counts has asked for changes to it.']
  if (need.kind === 'notice' && !need.until && need.onItsWay) {
    if (need.couldNot) return ['Everyone who votes has to be told of it another way: the email about it could not be sent.']
    if (need.letters > 0) return [`${need.letters === 1 ? 'The letter to one member who gets notice on paper has' : `The letters to ${need.letters} members who get notice on paper have`} yet to be mailed, by whoever looks after deliveries. Everyone who votes has to have it in front of them for ${need.days} days from then.`]
    return [`Everyone who votes is being sent an email about it, and has to have it in front of them for ${need.days} days from then.`]
  }
  if (need.kind === 'notice') return [need.until ? `Everyone who votes has to have it in front of them until ${day(need.until, organization.timeZone)}.` : `Everyone who votes has to have it in front of them for ${need.days} days.`]
  if (need.kind === 'effective') return [takesEffect(need.on)]
  if (need.kind === 'consent') return [`${capitalize(need.by)} has to agree to it as well, in writing.`]
  if (need.kind === 'corrected') {
    return [
      ...(need.ahead ? ['The day the correction was voted on is still to come.'] : []),
      ...(need.passed ? [] : [...(need.uncounted ? [UNCOUNTED] : [nobodyObjected(need.vote) ? `${nobodyObjected(need.vote)} That is not as much as the change itself took.` : 'The correction did not get as many votes as the change itself took.']), ...need.because]),
      ...(need.same ? [] : ['The draft says something else by now than what was approved with the minutes.']),
      ...(need.beyond.length > 0 ? [`It changes more than what was decided, and that takes a decision of its own: ${need.beyond.map((title) => `“${title}”`).join(', ')}.`] : []),
    ]
  }
  if (!need.vote) return ['It takes a vote of everybody who votes, at a meeting.']
  if (need.unsettled) return [`Somebody wrote down a vote of ${day(need.vote.heldOn)} by hand as well, and an officer has to say which of the two counts.`]
  if (need.ahead) return ['The day it was voted on is still to come.']
  const uncounted = need.uncounted ? [UNCOUNTED] : []
  const there = nobodyObjected(need.vote)
  if (need.kind === 'members') return [...(there ? [there] : []), ...(need.lost ? ['It did not get enough votes.'] : []), ...uncounted, ...need.because]
  return [...(there && !(need.passed && need.quorate) ? [there] : []), ...(need.lost ? ['It did not get enough votes.'] : []), ...uncounted, ...(need.quorate ? [] : ['Too few took part in the vote.']), ...(need.afterNotice ? [] : ['It was voted on before everyone had their notice.']), ...need.because]
}

/** Said of a draft that nobody has been sent, or that was taken back to work on. */
export const TO_SEND = 'Whoever is working on the draft has to send it for review.'

/**
 * What a draft in review still takes, in words: `alone`, only what those needs
 * do. A vote of the members that adopts nothing is said first, where it takes
 * none of theirs: it changes nothing, and this is why. The bylaws and the
 * members’ own rules can each find the same wanting in one vote, which is said
 * once.
 */
export const missingIn = (progress: Progress, { alone = false }: { alone?: boolean } = {}): string[] => {
  const { needs, voted, checks, conflicts, draft } = progress
  const asked = [...(voted && !alone ? [voted] : []), ...needs].flatMap((need) => missingOf(need, progress))
  const more = [
    ...(conflicts.length > 0 ? [CHOOSE] : checks?.passed ? [] : ['The checks have to pass on it as it is now.']),
    ...(draft.working ? ['Somebody has changes in the draft that are not saved yet. They have to be saved, or taken back, before it is put into force.'] : []),
  ]
  return [...new Set([...asked, ...(alone ? [] : more)])]
}

/** Whether a vote decides what it was about, and what the draft still takes, that or anything else. */
export const standingOfVote = (progress: Progress): { counts: boolean; ready: boolean; missing: string[] } => {
  const { needs, ready, draft } = progress
  // In front of nobody, it takes that first, and what else it takes is known from then on.
  if (draft.state === 'open') return { counts: false, ready, missing: [TO_SEND] }
  const asked = needs.some(({ kind }) => kind === 'vote' || kind === 'members')
  return {
    counts: asked && needs.every(({ kind, met }) => met || !VOTES.has(kind)),
    ready,
    missing: missingIn(progress),
  }
}
