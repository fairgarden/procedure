'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { deliver } from '@fairgarden/procedure/lib/deliveries'
import { settingsOf } from '@fairgarden/procedure/lib/draft-settings'
import * as comments from '@fairgarden/procedure/lib/comments'
import * as drafts from '@fairgarden/procedure/lib/drafts'
import { signTheirs, UnansweredError } from '@fairgarden/procedure/lib/countersigning'
import { AddressError, readAffiliates } from '@fairgarden/procedure/lib/forms/affiliates'
import { readBinding, startBinding as writeBinding } from '@fairgarden/procedure/lib/forms/binding'
import { DraftError, type DraftErrorCode } from '@fairgarden/procedure/lib/drafts'
import { readLocal } from '@fairgarden/procedure/lib/forms/local'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { titleOf } from '@fairgarden/procedure/lib/in-turn'
import { tellVotesOn } from '@fairgarden/procedure/lib/meeting-decisions'
import { refer, takeBack } from '@fairgarden/procedure/lib/referrals'
import { IncompleteError, askedOf, fieldsOf, intentOf, nextId, number, oneOf, optional, row, text, type Fields } from '@fairgarden/procedure/lib/forms/fields'
import {
  addChapter,
  addPolicy,
  addProcedure,
  movePolicy,
  readBylaws,
  endProgram,
  programIn,
  readOutline,
  readProgram,
  readProcedure,
  readStructure,
  removePolicy,
  removeProcedure,
  structureIn,
  wantedPolicy,
} from '@fairgarden/procedure/lib/forms/outline'
import { putExample, readExample, readPolicy } from '@fairgarden/procedure/lib/forms/policy'
import { settledIn } from '@fairgarden/procedure/lib/forms/settle'
import { agreedDigest } from '@fairgarden/procedure/lib/handbook/agreed'
import { agreementSentence, agreementTitle, agreementTo, bindingsOnUs, isBinding } from '@fairgarden/procedure/lib/handbook/bindings'
import { aYearAgo, dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { pathOf } from '@fairgarden/procedure/lib/handbook/files'
import { canDecide } from '@fairgarden/procedure/lib/handbook/bodies'
import { writeMotion } from '@fairgarden/procedure/lib/handbook/from-a-motion'
import { bylawsAsRule, ruleAsBylaws } from '@fairgarden/procedure/lib/handbook/in-step'
import { keysToKeep, takeUpdate, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { asTheyAre, keep, keepAbout, keptIn } from '@fairgarden/procedure/lib/kept'
import { askingOf, followedBy, newestOf } from '@fairgarden/procedure/lib/parents'
import { sign, writeDown, type Side, type SignedAs } from '@fairgarden/procedure/lib/signatures'
import { lookOver } from '@fairgarden/procedure/lib/upkeep'
import type { KeptKind } from '@fairgarden/procedure/lib/handbook/upkeep'
import { standingOf } from '@fairgarden/procedure/lib/people'
import { updatesNow, updatingOf } from '@fairgarden/procedure/lib/updates-page'
import { ABOUT, Day, decides, emptyHandbook, Id, idFrom, isRefusal, namespaceOf, READERS, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { chapterOf, homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { alsoTakes, alsoWhen } from '@fairgarden/procedure/lib/handbook/additions'
import { withAsks, type Asking } from '@fairgarden/procedure/lib/handbook/asks'
import { countSoFar, countsSoFar, MUST_SAY, textsOnDues, wholeOnlyThough } from '@fairgarden/procedure/lib/handbook/dues-ways'
import { agree, setTerms, takeOut, turn, unreadIn } from '@fairgarden/procedure/lib/handbook/adjust'
import { setUnneeded } from '@fairgarden/procedure/lib/handbook/basics'
import { findingsIn, keyOf, noteOf } from '@fairgarden/procedure/lib/handbook/consistent'
import { inconsistenciesOf, inconsistencyIn, reopenInconsistency, settleInconsistency as settleIt } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { moveToPnp, suggestionsIn } from '@fairgarden/procedure/lib/handbook/suggestions'
import { tellAgent } from '@fairgarden/procedure/lib/agent/findings'
import { readReply, ReplyError } from '@fairgarden/procedure/lib/agent/reply'
import { addBlank, BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { askedFor, blankCandidates, candidatesIn, copyTheirs, formFor, itemIn, oursIn, readBy, settleWith, writeItem } from '@fairgarden/procedure/lib/handbook/checklist'
import { firstQuestions, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { withTaken } from '@fairgarden/procedure/lib/free-times'
import { readAnswers, tooLong, unanswered, unreadable, wholeOnly, type Answers, type Lacking, type Question, type TooLong } from '@fairgarden/procedure/lib/handbook/questions'
import { tryOut } from '@fairgarden/procedure/lib/handbook/trial'
import { follow, makeOwn, readPasted, readSent, stopFollowing, takeOver, UnreadableError } from '@fairgarden/procedure/lib/handbook/inherit'
import { namesSomebody, setReaders } from '@fairgarden/procedure/lib/handbook/readers'
import { endTaskForce } from '@fairgarden/procedure/lib/handbook/committee-list'
import { amongFixed, besideFixed, onlyThere, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { addStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { isGroupRef } from '@fairgarden/procedure/lib/groups'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { dropReply, keepReply, putIn } from '@fairgarden/procedure/lib/replies'
import { VERDICTS } from '@fairgarden/procedure/lib/schema'
import { currentSession } from '@fairgarden/procedure/lib/session'
import type { Site } from '@fairgarden/procedure/lib/site'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import { canPropose } from '@fairgarden/procedure/lib/propose'
import { tendPulls } from '@fairgarden/procedure/lib/pulls'

/*
 * Each action is bound to where the page is — its tenant and locale, and
 * which draft — which a client could change. What it may do is decided from
 * the session, in `lib/drafts.ts`, under the lock it writes with, so changing
 * it gets nowhere.
 */

/** A number that was typed and could not be used: what it was for, and what it takes. */
export interface Unread {
  label: string
  min: number
  /** None, where it takes any number from `min` up. */
  max?: number
  /** Whole numbers only. */
  whole: boolean
}

export interface ActionState {
  error?: DraftErrorCode | 'session_ended' | 'incomplete' | 'no_chapter' | 'address' | 'numbers' | 'too_long' | 'unreadable' | 'unfit' | 'held' | 'unanswered' | 'unknown'
    /** Said in the browser: it never got here, or its answer never got back; or the page is of the site as it was before an update. */
    | 'not_sent'
    | 'outdated'
  /** When it was answered, so the same answer twice is two. */
  at?: number
  /** The list a row was added to, to go on in. */
  added?: string
  /** Which row of it, by its id, where the list is not in the order things were added to it. */
  row?: string
  /** The comment that was left, or answered: where they are taken. */
  comment?: string
  /** What somebody wrote of a draft, or in answer to that, and was not taken; or had begun to answer with when they went to settle it. Given back to them: without JavaScript the page they get has a new box. */
  begun?: string
  /** For a comment that was refused without JavaScript: the paragraph it is about, where that is now. Null where it is nowhere; and not there where nobody has looked. */
  found?: NonNullable<Awaited<ReturnType<typeof comments.stillThere>>> | null
  /** What its checks are stopped by, each with where it is put right. */
  fix?: { title: string; href: string }[]
  /** What an AI agent has to be told, for what it gave back to be any use. */
  tell?: string
  /** The numbers that could not be read, for `numbers`. */
  numbers?: Unread[]
  /** The answers there is no room for, for `too_long`. */
  long?: TooLong[]
  /** What was typed in a form that was refused, by field, where that is given back: without JavaScript the page they get has new boxes. */
  typed?: Readonly<Record<string, string>>
  /** The answers to a few questions that were refused, as they were sent: the same, for those. */
  sent?: Fields
  /** Where in a list of those something is missing. */
  lacking?: readonly Lacking[]
  /** Which button of a draft's own page it answers, by its `intent`. */
  asked?: string
  /** What has become of the draft since the page that it was pressed on was drawn, where that was refused. */
  since?: SinceDrawn
}

/** Where a draft has got to since somebody's page of it was drawn; or `changed`, with the version that they had in front of them. */
export type SinceDrawn = { now: drafts.Draft['state'] } | { now: 'changed'; seen: string }

export type EditorAction = (state: ActionState, form: FormData) => Promise<ActionState>

type Who = { tenant: string; sub: string; site: Site }

/** Do something as whoever is signed in, and say what went wrong as a code the form has words for. Goes `to` a page, if it says where. */
const act = async (place: Place, work: (who: Who) => Promise<{ to?: string; added?: string; row?: string; comment?: string; begun?: string } | void>): Promise<ActionState> => {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  if (!session) return { error: 'session_ended', at: Date.now() }
  const since = new Date()
  let done
  try {
    done = await work({ tenant: site.tenant, sub: session.sub, site })
  } catch (error) {
    if (error instanceof DraftError) {
      // What is there now is somebody else's, or the checks have more to say: show it.
      refresh()
      return { error: error.code, at: Date.now() }
    }
    if (error instanceof StoppedError) {
      refresh()
      return { error: 'checks_failed', at: Date.now(), fix: error.fix }
    }
    if (error instanceof ReplyError) return { error: 'unfit', at: Date.now(), tell: tellAgent(error.findings) }
    if (error instanceof UnreadableError) return { error: 'unreadable', at: Date.now() }
    if (error instanceof UnansweredError) {
      console.warn('[procedure] a signature was not taken:', error.message)
      return { error: 'unanswered', at: Date.now() }
    }
    if (error instanceof HeldError) return { error: 'held', at: Date.now() }
    if (error instanceof AddressError) return { error: 'address', at: Date.now() }
    if (error instanceof NumbersError) return { error: 'numbers', at: Date.now(), numbers: error.numbers }
    if (error instanceof LongError) return { error: 'too_long', at: Date.now(), long: error.long }
    if (error instanceof NoChapterError) return { error: 'no_chapter', at: Date.now() }
    if (error instanceof IncompleteError) return { error: 'incomplete', at: Date.now(), ...(error.lacking.length > 0 ? { lacking: error.lacking } : {}) }
    if (isRefusal(error)) return { error: 'incomplete', at: Date.now() }
    console.error('[procedure] an action failed', error)
    return { error: 'unknown', at: Date.now() }
  }
  // What it changes of the repository's goes there too, which nobody waits for.
  if (canPropose()) after(() => tendPulls(site, since))
  if (done?.to) redirect(href(done.to, place))
  refresh()
  return { at: Date.now(), ...(done?.added ? { added: done.added, ...(done.row ? { row: done.row } : {}) } : {}), ...(done?.comment ? { comment: done.comment } : {}), ...(done?.begun ? { begun: done.begun } : {}) }
}

/** It is a parent organization's, and not this one's to change. */
class HeldError extends Error {}

/** Numbers were typed that cannot be used as they are: nothing is changed, rather than any of them made into another. */
class NumbersError extends Error {
  readonly numbers: Unread[]

  constructor(numbers: Unread[]) {
    super('Some numbers could not be read')
    this.numbers = numbers
  }
}

/** Somebody named more than there is room for: nothing is changed, rather than the last of them cut short. */
class LongError extends Error {
  readonly long: TooLong[]

  constructor(long: TooLong[]) {
    super('Some answers are too long')
    this.long = long
  }
}

/** The checks do not pass, and these are the rules that they stop at. */
class StoppedError extends Error {
  readonly fix: NonNullable<ActionState['fix']>

  constructor(fix: NonNullable<ActionState['fix']>) {
    super('The checks do not pass')
    this.fix = fix
  }
}

const refuseHeld = (handbook: Handbook, kind: 'policies' | 'procedures', id: string) => {
  if (onlyThere(handbook, { kind, id })) throw new DraftError('in_repository')
  if (isFixed(handbook, { kind, id })) throw new HeldError()
}

/** Fill in everything a form cannot do without. */
const needed = (...values: (string | undefined)[]) => {
  if (values.some((value) => !value)) throw new IncompleteError()
}

const seenIn = (form: FormData, path: string) => {
  const digest = String(form.get('seen') ?? '')
  return digest ? { path, digest } : undefined
}

/** The same, of a form that is not one file: what `of` the documents it was made from. */
const seenOf = (form: FormData, of: (handbook: Handbook) => unknown) => {
  const digest = String(form.get('seen') ?? '')
  return digest ? { of, digest } : undefined
}

const groupsIn = (form: FormData) => form.getAll('groups').filter(isGroupRef)

/*
 * Drafts.
 */

export async function startDraft(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub, site }) => {
    // What it starts from: an item of the checklist, to settle first; or an example, which is in it from the start.
    const start = String(form.get('start') ?? '')
    const handbook = await asTheyAre(site, (await drafts.inForce(tenant)).handbook)
    const ours = oursIn(handbook).find((candidate) => candidate.start === start)
    const from = ours ?? [...candidatesIn(handbook), ...blankCandidates()].find((candidate) => candidate.start === start)
    const typed = text(String(form.get('title') ?? '')).slice(0, MOST.title)
    // A word typed to find it is not what they would call it.
    const title = from && !from.start.startsWith('blank:') && !typed.includes(' ') ? from.title : typed
    needed(title)
    const summary = text(String(form.get('summary') ?? '')).slice(0, MOST.summary) || null
    // Named for the item it starts from, as picked: it follows what it settles, as one the checklist starts does.
    const named = !ours && from?.start.startsWith('item:') && title === from.title
    const draft = await drafts.createDraft(tenant, sub, { title, summary, groups: groupsIn(form), ...(named ? { kind: 'checklist' as const } : {}) })
    if (form.get('with') === 'agent') return { to: `/drafts/${draft.id}/agent` }
    if (ours) return { to: `/drafts/${draft.id}/${ours.to}` }
    const [kind, id] = from?.start.split(':') ?? []
    if (kind === 'item') return { to: `/drafts/${draft.id}/checklist/${id}` }
    if (kind === 'blank' || STARTERS.some((starter) => starter.id === id && starter.questions)) return { to: `/drafts/${draft.id}/starters/${id}` }
    if (kind === 'starter') await drafts.editDraft(tenant, draft.id, sub, (blank) => addStarter(blank, id))
    return { to: `/drafts/${draft.id}` }
  })
}

/** What came of some answers, with those that were not taken: whoever sent them puts right what is wrong, and types nothing twice. */
const withSent = (state: ActionState, form: FormData): ActionState => (state.error === 'incomplete' || state.error === 'numbers' || state.error === 'too_long' ? { ...state, sent: row(fieldsOf(form).answers) } : state)

/** What a form answered to some questions. Throws for one there is nothing to write without. */
const answersIn = (questions: readonly Question[], form: FormData): Answers => {
  const given = withTaken(questions, row(fieldsOf(form).answers))
  const wrong = unreadable(questions, (question) => given[question])
  if (wrong.length > 0) throw new NumbersError(wrong.map((question) => ({ label: question.label, min: question.min, max: question.max, whole: wholeOnly(question) })))
  const long = tooLong(questions, (question) => given[question])
  if (long.length > 0) throw new LongError(long)
  const answers = readAnswers(questions, (question) => given[question])
  if (unanswered(questions, answers).length > 0) throw new IncompleteError()
  return answers
}

/** Write a first draft from one page of questions: the least a group needs, all at once. Called `title` until somebody calls it something else. */
export async function startFirst(place: Place, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub, site }) => {
    const answers = answersIn(firstQuestions(withAsks(emptyHandbook(), await askingOf(site))), form)
    const zone = text(String(form.get('timeZone') ?? ''))
    // Tried first, so that an answer that will not do leaves no empty draft behind.
    writeFirst(emptyHandbook(), answers, zone)
    const draft = await drafts.createDraft(tenant, sub, { title })
    await drafts.editDraft(tenant, draft.id, sub, (handbook) => writeFirst(handbook, answers, zone))
    return { to: `/drafts/${draft.id}` }
  })
}

const WAYS = ['agent', 'agent/import', 'inherit'] as const

/** The same without the questions: a draft with nothing in it, at the page for one of the other ways to write it. */
export async function startFirstWith(place: Place, title: string, way: (typeof WAYS)[number], _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const page = oneOf(way, WAYS, 'agent')
    return { to: `/drafts/${(await drafts.createDraft(tenant, sub, { title })).id}/${page}` }
  })
}

/** On to the draft, for somebody who has just given away what they could do with it: its settings have nothing for them any more. */
const unlessTheirs = async (tenant: string, id: string, sub: string): Promise<{ to: string } | void> => {
  const draft = await drafts.findDraft(tenant, id)
  const { handbook } = await drafts.inForce(tenant)
  if (!draft || !(await settingsOf(draft, await standingOf(tenant, sub), handbook)).settles) return { to: `/drafts/${id}` }
}

export async function saveDetails(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const title = text(String(form.get('title') ?? '')).slice(0, MOST.title)
    needed(title)
    const summary = text(String(form.get('summary') ?? '')).slice(0, MOST.summary) || null
    // Only there while it can be changed; left empty, it takes effect as soon as it is adopted.
    const given = form.get('effectiveOn')
    const on = given === null ? undefined : text(String(given)) || null
    if (on && (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)))) throw new IncompleteError()
    await drafts.describeDraft(tenant, draft, sub, { title, summary, groups: groupsIn(form), effectiveOn: on })
    return unlessTheirs(tenant, draft, sub)
  })
}

/** Say which rules a refusal is about: nobody should have to look for them. */
const sending = async (tenant: string, id: string, send: () => Promise<unknown>): Promise<void> => {
  try {
    await send()
  } catch (error) {
    if (!(error instanceof DraftError) || error.code !== 'checks_failed' || !error.report) throw error
    const draft = await drafts.findDraft(tenant, id)
    const handbook = draft && (await drafts.draftHandbook(draft))
    const wrong = new Set(error.report.examples.filter(({ passed }) => !passed).map(({ policy }) => policy))
    throw new StoppedError([...wrong].map((policy) => ({ title: handbook?.policies[policy]?.title || policy, href: `/drafts/${id}/policies/${policy}` })))
  }
}

export async function saveVersion(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (intentOf(form).verb === 'discard') return drafts.discardWorking(tenant, draft, sub)
    const message = text(String(form.get('message') ?? '')).slice(0, MOST.note)
    needed(message)
    const group = form.get('group')
    await sending(tenant, draft, () => drafts.saveVersion(tenant, draft, sub, { message, group: isGroupRef(group) ? group : undefined }))
  })
}

/** One thing that a button on a draft's own page does. */
type Does = (who: Who, draft: string, form: FormData) => Promise<{ to: string } | void>

const leaving = (draft: string, form: FormData): { to: string } | undefined =>
  // Pressed on the page of its settings, which has nothing more to say of it.
  intentOf(form).path[0] === 'draft' ? { to: `/drafts/${draft}` } : undefined

const saveReview: Does = async ({ tenant, sub }, draft, form) => {
  const verdict = oneOf(intentOf(form).verb, VERDICTS, 'comment')
  const body = text(String(form.get('body') ?? '')).slice(0, MOST.said) || null
  if (verdict !== 'approve') needed(body ?? undefined)
  await drafts.review(tenant, draft, sub, { verdict, body, seen: String(form.get('seen') ?? '') })
}

/** A day, as a date field sends one. */
const isDay = (sent: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(sent) && !Number.isNaN(Date.parse(sent))

/** The day another organization agreed. What was agreed to longer ago than a year was something else. */
const agreedIn = async (tenant: string, fields: ReturnType<typeof fieldsOf>): Promise<string | null> => {
  const agreedOn = optional(fields.agreedOn) ?? null
  if (agreedOn && (!isDay(agreedOn) || agreedOn < aYearAgo((await drafts.inForce(tenant)).handbook.organization))) throw new IncompleteError()
  return agreedOn
}

const saveVote: Does = async ({ tenant, sub }, draft, form) => {
  const fields = fieldsOf(form)
  const heldOn = text(fields.heldOn)
  const count = (name: string) => {
    const given = number(fields[name])
    return given !== undefined && Number.isInteger(given) && given >= 0 && given < 10_000_000 ? given : undefined
  }
  const [inFavor, against, abstained, entitled] = ['inFavor', 'against', 'abstained', 'entitled'].map(count)
  if (
    !isDay(heldOn) ||
    inFavor === undefined ||
    against === undefined ||
    abstained === undefined ||
    entitled === undefined ||
    // More votes than voters is a slip of somebody's pen.
    inFavor + against + abstained > entitled
  ) {
    throw new IncompleteError()
  }
  const agreedOn = await agreedIn(tenant, fields)
  const minutes = optional(fields.minutes)?.slice(0, MOST.note) ?? null
  await drafts.recordVote(tenant, draft, sub, { heldOn, inFavor, against, abstained, entitled, minutes, agreedOn, seen: text(fields.seen), another: fields.another !== undefined })
}

const ON_DRAFT: Readonly<Record<string, Does>> = {
  check: ({ tenant, sub }, draft) => drafts.runChecks(tenant, draft, sub).then(() => undefined),
  reopen: async ({ tenant, sub }, draft, form) => {
    await drafts.setState(tenant, draft, sub, 'open')
    return leaving(draft, form)
  },
  close: async ({ tenant, sub }, draft, form) => {
    await drafts.setState(tenant, draft, sub, 'closed')
    return leaving(draft, form)
  },
  adopt: async ({ tenant, sub, site }, draft) => {
    // Every service that runs the policy is given it, which nobody waits for here; or, once a site is built with it, then.
    if (await drafts.adopt(tenant, draft, sub)) after(() => deliver(site))
  },
  'catch-up': ({ tenant, sub }, draft, form) => drafts.catchUp(tenant, draft, sub, settledIn(form)),
  'put-back': ({ tenant, sub }, draft, form) => drafts.putBackDecided(tenant, draft, sub, String(form.get('uid') ?? '')),
  approve: saveReview,
  changes: saveReview,
  comment: saveReview,
  vote: saveVote,
  // The day that another organization agreed, alone: under a vote that the app a meeting was held in told.
  agreed: async ({ tenant, sub }, draft, form) => {
    const fields = fieldsOf(form)
    await drafts.recordAgreement(tenant, draft, sub, { agreedOn: await agreedIn(tenant, fields), seen: text(fields.seen) })
  },
  // Which of two votes of one day counts: the one that was told, or the one that somebody wrote down.
  counts: ({ tenant, sub }, draft, form) => {
    const { seen, meeting, revision } = fieldsOf(form)
    return drafts.settleVotes(tenant, draft, sub, { seen: text(seen), beside: { meeting: text(meeting), revision: Number(revision) }, counts: intentOf(form).path[0] === 'told' ? 'told' : 'by-hand' })
  },
  // That it goes no further than what everybody was told.
  within: ({ tenant, sub }, draft, form) => drafts.ruleWithinNotice(tenant, draft, sub, String(form.get('seen') ?? '')),
  // Have these go to the repository too, since what the draft changes there does not hold without them: those that were shown.
  also: ({ tenant, sub }, draft, form) => drafts.sendAlso(tenant, draft, sub, form.getAll('key').map(String)),
}

/** What goes with the form, and nobody typed. */
const UNTYPED = new Set(['intent', 'seen', 'drawn', 'uid', 'key', 'meeting', 'revision'])
const typedIn = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form].flatMap(([name, value]) => (typeof value === 'string' && value !== '' && !name.startsWith('$') && !UNTYPED.has(name) ? [[name, value.slice(0, MOST.said)]] : [])))

/** What has become of a draft since a page of it was `drawn`, as that says: see `KeepAnswer`. */
const sinceDrawn = async (place: Place, id: string, drawn: string): Promise<SinceDrawn | undefined> => {
  const [state, seen] = drawn.split(' ')
  const draft = drawn ? await drafts.findDraft((await siteOf(place.tenant)).tenant, id) : undefined
  if (!draft) return undefined
  if (draft.state !== state) return { now: draft.state }
  return seen && draft.head !== seen ? { now: 'changed', seen } : undefined
}

/**
 * What every button on a draft's own page does, by its `intent`: one action for
 * all of them, so that what any is answered is kept by the page, whichever of
 * them are on it by then. `sent` is what a version saved along the way is
 * called, since only a page has words.
 */
export async function onDraft(place: Place, draft: string, sent: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const asked = askedOf(form)
  const [verb] = asked.split(':')
  const answer = await act(place, async (who) => {
    if (verb === 'review') {
      const { tenant, sub } = who
      await sending(tenant, draft, () => drafts.sendForReview(tenant, draft, sub, sent))
      // Where a meeting voted on these words before anybody was sent them, that is written down on it now.
      return tellVotesOn(tenant, draft)
    }
    if (!Object.hasOwn(ON_DRAFT, verb)) throw new IncompleteError()
    return ON_DRAFT[verb](who, draft, form)
  })
  if (!answer.error) return { ...answer, asked }
  const since = answer.error === 'session_ended' ? undefined : await sinceDrawn(place, draft, String(form.get('drawn') ?? ''))
  return { ...answer, asked, typed: typedIn(form), ...(since ? { since } : {}) }
}

/**
 * To the comment that was left, or answered, or settled. A form on the page it
 * is on, whose JavaScript is there, says that it is `here`, and that goes to it
 * with nothing in the address. Any other is answered with that page.
 */
const toComment = (draft: string, comment: string, form: FormData) => (form.has('here') ? { comment } : { to: `/drafts/${draft}#comment-${comment}` })

/** With why it was refused, what they wrote: see `begun`. */
const withWords = (answer: ActionState, form: FormData): ActionState => (answer.error ? { ...answer, begun: String(form.get('body') ?? '').slice(0, MOST.said) } : answer)

const commentIn = (form: FormData): string => {
  const body = text(String(form.get('body') ?? '')).slice(0, MOST.said)
  needed(body)
  return body
}

/** Say something about some lines of what a draft changes: which, is in the form, as somebody was shown them. */
export async function leaveComment(place: Place, draft: string, state: ActionState, form: FormData): Promise<ActionState> {
  const { path, first, reach, from, to } = fieldsOf(form)
  const on = { path: text(path), first: number(first) ?? -1, reach: text(reach) }
  let who: Who | undefined
  const answer = await act(place, async (it) => {
    who = it
    const comment = await comments.leaveComment(it.tenant, draft, it.sub, { ...on, from: number(from), to: number(to), body: commentIn(form) })
    return toComment(draft, comment, form)
  })
  if (!answer.error || form.has('here')) return answer
  return { ...withWords(answer, form), found: who ? ((await comments.stillThere(who.tenant, draft, who.sub, on)) ?? null) : state.found }
}

/** Answer a comment; or settle it, from the same form, so that an answer somebody has begun is not lost for pressing that: they are asked to post it first. */
export async function answerComment(place: Place, draft: string, comment: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const answer = await act(place, async ({ tenant, sub }) => {
    if (intentOf(form).verb !== 'settle') return toComment(draft, await comments.replyTo(tenant, draft, sub, comment, commentIn(form)), form)
    const begun = text(String(form.get('body') ?? ''))
    if (begun) return { begun }
    await comments.settleComment(tenant, draft, sub, comment, true)
    return form.has('here') ? undefined : toComment(draft, comment, form)
  })
  return form.has('here') ? answer : withWords(answer, form)
}


export async function settleComment(place: Place, draft: string, comment: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    await comments.settleComment(tenant, draft, sub, comment, intentOf(form).verb !== 'open-again')
    return toComment(draft, comment, form)
  })
}

/*
 * Writing.
 */

/** The chapters that are this organization's to put things in. */
const ours = (handbook: Handbook) => handbook.pnp.chapters.filter(({ id }) => !isFixed(handbook, { kind: 'chapters', id }))

export async function writeProcedure(place: Place, draft: string, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const named = text(String(form.get('title') ?? '')).slice(0, MOST.title)
    needed(named)
    const id = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      const wanted = String(form.get('chapter') ?? '')
      const chapter =
        ours(handbook).find((candidate) => candidate.id === wanted) ?? ours(handbook)[0] ?? addChapter(handbook, title)
      return addProcedure(handbook, { title: named, chapter: chapter.id }).id
    })
    return { to: `/drafts/${draft}/procedures/${id}?from=new` }
  })
}

export async function saveProcedure(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    const policy = await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.procedures, id)
        refuseHeld(handbook, 'procedures', id)
        if (intent.verb === 'delete') return void removeProcedure(handbook, id)
        const procedure = readProcedure(before, fields, intent)
        handbook.procedures[id] = procedure
        const wanted = wantedPolicy(fields, intent)
        const step = wanted && procedure.steps[wanted.step]
        const chapter = chapterOf(handbook, id)
        if (!wanted || !step || !chapter) return undefined
        // A policy starts in the chapter of the procedure that needed it: whether it belongs in the bylaws is asked once it says something.
        const made = addPolicy(handbook, { title: wanted.title.slice(0, 200), kind: wanted.kind, where: { place: 'pnp', chapter: chapter.id } })
        step.policies.push({ policy: made.id })
        return made.id
      },
      seenIn(form, pathOf('procedures', id))
    )
    if (intent.verb === 'delete') return { to: `/drafts/${draft}` }
    if (policy) return { to: `/drafts/${draft}/policies/${policy}?from=${id}` }
    return intent.verb === 'add' ? { added: intent.path.join('.') } : undefined
  })
}

/** One of the documents' own things, by its id: `constructor` is none of them. */
const own = <T>(things: Record<string, T>, id: string): T => {
  if (!Object.hasOwn(things, id)) throw new DraftError('not_found')
  return things[id]
}

export async function savePolicy(place: Place, draft: string, id: string, named: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.policies, id)
        if (intent.verb === 'own') {
          return makeOwn(handbook, id, chapterFor(handbook, named))
        }
        refuseHeld(handbook, 'policies', id)
        if (intent.verb === 'delete') return removePolicy(handbook, id)
        if (intent.verb === 'move') {
          const to = intent.path[0] === 'bylaws' ? 'bylaws' : 'pnp'
          return movePolicy(handbook, id, to, named)
        }
        handbook.policies[id] = readPolicy(before, fields, intent)
      },
      // Moving it changes where it is, and not what it says.
      intent.verb === 'move' ? undefined : seenIn(form, pathOf('policies', id))
    )
    if (intent.verb === 'delete') return { to: `/drafts/${draft}` }
    return intent.verb === 'add' ? { added: addedTo(intent.path) } : undefined
  })
}

/** Who can read a policy once it is adopted. */
export async function saveReaders(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const readers = READERS.find((each) => each === form.get('readers'))
    if (!readers) throw new IncompleteError()
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const policy = own(handbook.policies, id)
        refuseHeld(handbook, 'policies', id)
        // What names somebody is never for everybody, whatever is asked.
        if (namesSomebody(policy)) throw new DraftError('not_found')
        setReaders(handbook, id, readers)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
}

/**
 * Change a policy without taking it apart: the numbers in it, or one of the
 * things it asks. Or say that its examples should come out as they do now.
 */
export async function adjustPolicy(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    const turned = new Map([...form].flatMap(([name, value]) => (name.startsWith('turn:') ? [[name.slice('turn:'.length), String(value)] as const] : [])))
    const numbers = new Map(
      [...turned].flatMap(([at, typed]) => {
        const read = number(typed)
        return read === undefined ? [] : [[at, read] as const]
      })
    )
    // Compiled before it is changed: that takes a moment, and the draft is held while it is.
    const found = verb === 'agree' ? await drafts.findDraft(tenant, draft) : undefined
    const handbook = found && (await drafts.draftHandbook(found))
    const policy = handbook && own(handbook.policies, id)
    const set = new Map([...form].flatMap(([name, value]) => (name.startsWith('set:') ? [[name.slice('set:'.length), String(value)] as const] : [])))
    const evaluator = policy && decides(policy) ? (await tryOut(policy, handbook.organization)).evaluator : undefined
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (documents) => {
        const before = own(documents.policies, id)
        refuseHeld(documents, 'policies', id)
        const unread = unreadIn(before, turned, set)
        if (unread.length > 0) throw new NumbersError(unread.map((label) => ({ label, min: 0, whole: false })))
        if (!decides(before)) {
          documents.policies[id] = setTerms(before, set)
          return
        }
        if (verb === 'also') {
          const so = text(String(form.get('so') ?? ''))
          const told = text(String(form.get('told') ?? ''))
          needed(so)
          if (before.kind === 'permission') documents.policies[id] = alsoTakes(turn(before, numbers), so, told)
          else {
            needed(told)
            documents.policies[id] = alsoWhen(turn(before, numbers), so, told)
          }
          return
        }
        const changed =
          evaluator ? agree(before, (facts) => evaluator.evaluate(id, facts), documents.organization.currency) : verb === 'out' ? takeOut(turn(before, numbers), path[0] ?? '') : turn(before, numbers)
        documents.policies[id] = setTerms(changed, set)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
}

/** The texts of a form that has a box for each, by what each is known by; and what each box `was`, as the page came. */
const textsIn = (form: FormData, prefix: 'says:' | 'was:' = 'says:'): Record<string, string> =>
  Object.fromEntries([...form].flatMap(([name, value]) => (name.startsWith(prefix) ? [[name.slice(prefix.length), String(value).slice(0, MOST.said)]] : [])))

/**
 * Have a rule of the group's own count what is due so far of the year's dues,
 * in place of all of them, together with each of its texts that speaks of the
 * dues, as whoever is changing it has it say: in one change to the draft, or
 * in none. Of one that somebody else has count so by now, the texts alone.
 * Where it is refused, what they typed comes back, and not what they left as
 * it was: that is what the rule says by then.
 */
export async function countDuesSoFar(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const typed = textsIn(form)
  const answer = await act(place, async ({ tenant, sub }) => {
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.policies, id)
        refuseHeld(handbook, 'policies', id)
        const whole = wholeOnlyThough(handbook)
        // Nobody pays in parts any more, or its questions would do it.
        if (before.kind !== 'permission' || !((whole?.own && whole.standing.id === id) || countsSoFar(handbook, id))) throw new DraftError('changed_meanwhile')
        const says = Object.fromEntries(
          textsOnDues(handbook, before).flatMap(({ at, kind }) => {
            if (!Object.hasOwn(typed, at)) return []
            const said = text(typed[at])
            if (MUST_SAY.has(kind)) needed(said)
            // Each is one line, but for those that have room for more.
            return [[at, kind === 'purpose' || kind === 'notes' ? said : said.replace(/\s+/g, ' ')]]
          })
        )
        handbook.policies[id] = countSoFar(handbook, before, says)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
  if (!answer.error) return answer
  const was = textsIn(form, 'was:')
  return { ...answer, typed: Object.fromEntries(Object.entries(typed).filter(([at, words]) => text(words) !== text(was[at]))) }
}

/**
 * Where the rule for changing the bylaws and the numbers kept with them say
 * different things, make them say the same: `match:bylaws` has the rule say
 * what the bylaws do, `match:rule` the bylaws what the rule does.
 */
export async function matchAmending(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb !== 'match') throw new DraftError('not_found')
    await drafts.editDraft(tenant, draft, sub, (handbook) => (path[0] === 'rule' ? bylawsAsRule(handbook) : ruleAsBylaws(handbook)))
  })
}

/** `facts.yes_no` adds to `facts`; `facts.2.choices` to that. */
const addedTo = (path: string[]) => (path[0] === 'facts' && path.length === 2 ? 'facts' : path.join('.'))

/** An example of a policy's: a new one, one changed, or one taken away. */
export async function saveExample(place: Place, draft: string, id: string, example: string | null, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const policy = own(handbook.policies, id)
        refuseHeld(handbook, 'policies', id)
        if (!decides(policy)) throw new DraftError('not_found')
        if (intent.verb === 'remove') {
          if (policy.kind === 'permission') policy.examples = policy.examples.filter((candidate) => candidate.id !== example)
          else policy.examples = policy.examples.filter((candidate) => candidate.id !== example)
          return
        }
        // Answered by a button, for a situation that was suggested.
        const given = intent.verb === 'answer' ? { ...fields, answer: intent.path[0] ?? '' } : fields
        const made = readExample(policy, example ?? nextId('example', policy.examples), given)
        // Every question answered, and what should happen: an example that leaves something out shows nothing.
        if (!made || !made.title || policy.facts.some((fact) => made.facts[fact.id] === undefined)) throw new IncompleteError()
        putExample(policy, made)
      },
      seenIn(form, pathOf('policies', id))
    )
  })
}

export async function saveBylaws(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    const made = await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = homesOf(handbook)
        // Those that are not to be changed here are not on the form, and stay where they are.
        const ours = handbook.bylaws.articles.filter(({ id }) => !isFixed(handbook, { kind: 'articles', id }))
        const read = readBylaws({ ...handbook.bylaws, articles: ours }, fields, intent)
        // The rule that says how they change, in their words, is kept in step by `editDraft`.
        besideFixed(handbook, () => {
          handbook.bylaws = { ...handbook.bylaws, ...read, articles: amongFixed(handbook, 'articles', read.articles) }
        })
        keepPlaced(handbook, before)
        if (intent.verb !== 'write') return undefined
        const wanted = row(fields.write)
        const article = read.articles.find(({ id }) => id === text(wanted.article)) ?? read.articles[0]
        if (!article || !text(wanted.title)) throw new IncompleteError()
        return addPolicy(handbook, {
          title: text(wanted.title).slice(0, 200),
          kind: oneOf(wanted.kind, ['permission', 'choice', 'statement'], 'permission'),
          topic: 'membership',
          where: { place: 'bylaws', article: article.id },
        }).id
      },
      seenIn(form, 'bylaws/articles.json')
    )
    if (made) return { to: `/drafts/${draft}/policies/${made}?from=bylaws` }
    return intent.verb === 'add' ? { added: intent.path.join('.') } : undefined
  })
}

/** A section taken out of the bylaws takes its policy with it, unless something still uses it: that one goes to the P&P. */
const keepPlaced = (handbook: Handbook, before: ReturnType<typeof homesOf>) => {
  const now = homesOf(handbook)
  for (const id of before.keys()) {
    if (now.has(id) || !Object.hasOwn(handbook.policies, id)) continue
    const used = Object.values(handbook.procedures).some(({ steps }) => steps.some((step) => step.policies.some((turn) => turn.policy === id)))
    if (used && handbook.pnp.chapters.length > 0) movePolicy(handbook, id, 'pnp', handbook.pnp.chapters[0].title)
    else removePolicy(handbook, id)
  }
}

export async function saveOutline(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => {
      // Those that are not to be changed here are not on the form either.
      const before = { ...handbook, pnp: { ...handbook.pnp } }
      handbook.pnp.chapters = ours(handbook)
      besideFixed(handbook, () => readOutline(handbook, fields, intent))
      handbook.pnp.chapters = amongFixed(before, 'chapters', handbook.pnp.chapters)
    }, seenIn(form, 'pnp/chapters.json'))
  })
}

export async function saveStructure(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    const list = intent.verb === 'add' && (intent.path[0] === 'positions' || intent.path[0] === 'committees') ? intent.path[0] : undefined
    const row = await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = new Set(list ? Object.keys(handbook[list]) : [])
        besideFixed(handbook, () => readStructure(handbook, fields, intent))
        // The one there was not before. A committee comes with its head, and it is the committee that was added.
        return list ? Object.keys(handbook[list]).find((id) => !before.has(id)) : undefined
      },
      seenOf(form, structureIn)
    )
    // On to it, wherever among the others it is kept: only where something was added.
    return list && row ? { added: list, row } : undefined
  })
}

/** More than any organization's documents, as a file. */
const MOST_SENT = 900 * 1024

/** Bring in another organization's documents, to have or to follow; or stop following them. */
export async function bringIn(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb === 'stop') return drafts.editDraft(tenant, draft, sub, (handbook) => stopFollowing(handbook, path[0] ?? ''))
    const file = form.get('file')
    const kind = form.get('kind')
    if (!(file instanceof File) || file.size === 0 || (kind !== 'previous' && kind !== 'parent')) throw new IncompleteError()
    if (file.size > MOST_SENT) throw new UnreadableError()
    const sent = readSent(await file.text())
    await drafts.editDraft(tenant, draft, sub, (handbook) => (kind === 'parent' ? follow(handbook, sent) : takeOver(handbook, sent)))
  })
}

/** Put bylaws that were on paper in, in their own words. */
export async function pasteBylaws(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const pasted = String(form.get('text') ?? '').slice(0, MOST_SENT)
    const found = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      const articles = readPasted(pasted, handbook.bylaws.articles.map(({ id }) => id))
      handbook.bylaws.articles.push(...articles)
      return articles.length
    })
    if (!found) throw new IncompleteError()
    return { to: `/drafts/${draft}/bylaws` }
  })
}

/** Read what an AI agent gave back, for whoever pasted it to look over: nothing is in the draft yet. */
export async function pasteReply(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const pasted = String(form.get('reply') ?? '')
    needed(text(pasted))
    if (pasted.length > MOST_SENT) throw new ReplyError(['It is too long. Give only the files that change, and nothing that stays as it is.'])
    await keepReply(tenant, draft, sub, readReply(pasted))
    return { to: `/drafts/${draft}/agent/changes` }
  })
}

/** Put it in the draft, as they have seen it beside it, or throw it away. */
export async function takeReply(place: Place, draft: string, state: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (intentOf(form).verb === 'drop') {
      await dropReply(tenant, draft, sub)
      return { to: `/drafts/${draft}/agent` }
    }
    await putIn(tenant, draft, sub, state)
    return { to: `/drafts/${draft}` }
  })
}

/** What checking an item off does to the documents. Answers the procedure to go on in, where there is one. */
const settle = (handbook: Handbook, id: string, form: FormData, asking: readonly Asking[]): Id | undefined => {
  const { verb, path } = intentOf(form)
  const fields = fieldsOf(form)
  const item = itemIn(withAsks(handbook, asking), id)
  if (!item) throw new DraftError('not_found')
  switch (verb) {
    case 'open':
      return
    case 'write':
      return writeItem(handbook, item)
    case 'skip':
    case 'take':
      return void setUnneeded(handbook, id, verb === 'skip', verb === 'skip' ? text(fields.because) : '')
    case 'theirs':
      return void copyTheirs(handbook, item, asking.find((parent) => parent.id === item.from?.id)?.handbook)
    case 'have':
      needed(text(fields.have))
      return void settleWith(handbook, item, text(fields.have))
    case 'example':
      if (!item.starters.some((example) => example.id === path[0])) throw new DraftError('not_found')
      setUnneeded(handbook, id, false)
      return void addStarter(handbook, path[0])
  }
  if (!item.form) throw new DraftError('not_found')
  item.form.build(handbook, answersIn(readBy(handbook, item.form), form))
}

/**
 * Check an item off, by whichever way: the answers to its questions, an
 * example, the parent's own, something that is there already, or an empty
 * place to write it. Or put it aside. With no draft yet it starts one, named
 * for the item.
 */
export async function settleItem(place: Place, draft: string | null, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const state = await act(place, async ({ tenant, sub, site }) => {
    const { verb } = intentOf(form)
    const asking = await askingOf(site)
    let into = draft
    if (into === null) {
      const { handbook } = await drafts.inForce(tenant)
      const title = itemIn(withAsks(handbook, asking), id)?.title ?? ''
      // Tried first, so that a form with something missing leaves no empty draft behind.
      settle(handbook, id, form, asking)
      into = (await drafts.createDraft(tenant, sub, { title, kind: 'checklist' })).id
    }
    const made = await drafts.editDraft(tenant, into, sub, (handbook) => settle(handbook, id, form, asking))
    if (verb === 'write') return { to: made ? `/drafts/${into}/procedures/${made}?from=new` : `/drafts/${into}/bylaws` }
    if (verb === 'skip') return { to: `/drafts/${into}/checklist` }
    return draft === null ? { to: `/drafts/${into}/checklist/${id}` } : undefined
  })
  return withSent(state, form)
}

/**
 * Where the documents disagree with themselves. `start`, from what is in
 * force, starts a draft to settle it in, named for it; in a draft, `settle`
 * takes it off the list, once the words agree, and `reopen` puts it back as
 * the draft's base has it.
 */
export async function settleInconsistency(place: Place, draft: string | null, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    if (draft === null) {
      if (verb !== 'start') throw new DraftError('not_found')
      const { handbook } = await drafts.inForce(tenant)
      const noted = inconsistencyIn(handbook, id)
      if (!noted) throw new DraftError('changed_meanwhile')
      return { to: `/drafts/${(await drafts.createDraft(tenant, sub, { title: noted.title })).id}/inconsistencies` }
    }
    if (verb === 'settle') {
      await drafts.editDraft(tenant, draft, sub, (handbook) => {
        if (!inconsistencyIn(handbook, id)) throw new DraftError('changed_meanwhile')
        settleIt(handbook, id)
      })
      return
    }
    if (verb !== 'reopen') throw new DraftError('not_found')
    const found = await drafts.findDraft(tenant, draft)
    if (!found) throw new DraftError('not_found')
    const base = await drafts.baseHandbook(found)
    await drafts.editDraft(tenant, draft, sub, (handbook) => reopenInconsistency(handbook, id, base))
  })
}

/**
 * Something the checks found in a draft that does not go together, noted as an
 * inconsistency to resolve later: it is among those from then on, and is not
 * found again. `key` is the finding's, as `keyOf` makes it.
 */
export async function noteFinding(place: Place, draft: string, key: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const found = await drafts.findDraft(tenant, draft)
    if (!found) throw new DraftError('not_found')
    const seen = await drafts.draftHandbook(found)
    const finding = (await findingsIn(seen)).find((one) => keyOf(one) === key)
    if (!finding) throw new DraftError('changed_meanwhile')
    await drafts.editDraft(tenant, draft, sub, (handbook) => {
      handbook.inconsistencies = [...inconsistenciesOf(handbook), noteOf(handbook, finding)]
    })
  })
}

/**
 * A suggestion to move a section of the bylaws into the P&P. `move` moves it,
 * in the draft being written, or else in a new one called `title`; `aside`
 * puts it aside, and `all-aside` every one there is, for the site, since that
 * changes no rule. `key` is the suggestion's, as `moveKey` makes it.
 */
export async function actOnSuggestion(place: Place, draft: string | null, key: string, title: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb } = intentOf(form)
    const found = draft === null ? undefined : await drafts.findDraft(tenant, draft)
    if (draft !== null && !found) throw new DraftError('not_found')
    const handbook = found ? await drafts.draftHandbook(found) : (await drafts.inForce(tenant)).handbook
    const kept = await keptIn(tenant)
    const offered = suggestionsIn(handbook, kept)
    if (verb === 'all-aside' || verb === 'aside') {
      if (!(await standingOf(tenant, sub)).drafts) throw new DraftError('not_allowed')
      const keys = verb === 'all-aside' ? offered.map((suggestion) => suggestion.key) : offered.filter((suggestion) => suggestion.key === key).map((suggestion) => suggestion.key)
      if (keys.length === 0) throw new DraftError('changed_meanwhile')
      await keep(tenant, sub, keys)
      return
    }
    if (verb !== 'move') throw new DraftError('not_found')
    const suggestion = offered.find((each) => each.key === key)
    if (!suggestion) throw new DraftError('changed_meanwhile')
    const into = draft ?? (await drafts.createDraft(tenant, sub, { title })).id
    await drafts.editDraft(tenant, into, sub, (writing) => {
      if (!moveToPnp(writing, suggestion.article, suggestion.section)) throw new DraftError('changed_meanwhile')
    })
    return draft === null ? { to: `/drafts/${into}` } : undefined
  })
}

/**
 * Keeping one policy or procedure in force up to date. `change` starts a draft
 * called `title`, at the questions it was written from where it was, or else
 * at the thing itself; `right` says that it is right as it is, which changes
 * no rule, and is kept for the site.
 */
export async function keepUp(place: Place, kind: KeptKind, thing: string, title: string, seen: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [kept, id] = [oneOf(kind, ['policies', 'procedures'] as const, 'policies'), Id.parse(thing)]
    const { handbook } = await drafts.inForce(tenant)
    if (!Object.hasOwn(handbook[kept], id)) throw new DraftError('changed_meanwhile')
    if (intentOf(form).verb === 'right') {
      const { drafts: writes, advisor } = await standingOf(tenant, sub)
      // That it is right is for the group itself to say.
      if (!writes || advisor) throw new DraftError('not_allowed')
      // Only what they read is right as it is: not what somebody adopted while they did.
      if (!(await lookOver(tenant, sub, kept, id, seen))) throw new DraftError('changed_meanwhile')
      return
    }
    refuseHeld(handbook, kept, id)
    const named = title.slice(0, 200)
    // Pressed again by somebody who looked and went back: the one they have, and not another to give up. From what is in force now, whenever they started it.
    const theirs = await drafts.untouchedDraft(tenant, sub, named)
    if (theirs) await drafts.catchUp(tenant, theirs.id, sub, {})
    const draft = theirs ?? (await drafts.createDraft(tenant, sub, { title: named }))
    return { to: `/drafts/${draft.id}/${askedFor(handbook, kept, id) ?? `${kept}/${id}`}` }
  })
}

/** Nobody said which chapter it goes in. */
class NoChapterError extends Error {}

/** Begin a policy with the words of what a meeting decided, in the draft that is the place to write it. */
export async function writeDecided(place: Place, draft: string, uid: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const decision = (await drafts.decidedIn({ tenant, id: draft })).find((one) => one.uid === uid)
    if (!decision) throw new DraftError('not_found')
    const { spec } = decision
    const written = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      if (!canDecide(handbook, spec.body)) throw new IncompleteError()
      const made = writeMotion(handbook, { title: titleOf(spec).slice(0, 200), text: spec.motion.text, body: spec.body, chapter: String(form.get('chapter') ?? '') })
      // None was picked, or it is gone by now.
      if (made === undefined) throw new NoChapterError()
      return made
    })
    return { to: `/drafts/${draft}/policies/${written}` }
  })
}

/** Leave a draft to another committee (`refer`); or, as `back`, take it back from one. */
export async function referDraft(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb === 'back') await takeBack(tenant, draft, sub, Id.parse(path[0]))
    else await refer(tenant, draft, sub, { from: Id.parse(form.get('from')), to: Id.parse(form.get('to')) })
    return unlessTheirs(tenant, draft, sub)
  })
}

/** A draft, called `title`, to change a program in. */
export async function changeProgram(place: Place, program: string, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const id = Id.parse(program)
    theirProgram((await drafts.inForce(tenant)).handbook, id)
    const draft = await drafts.createDraft(tenant, sub, { title: title.slice(0, 200) })
    return { to: `/drafts/${draft.id}/programs/${id}` }
  })
}

/** Refuse what is no program, and one that is not to be changed here. */
const theirProgram = (handbook: Handbook, id: Id): void => {
  if (!handbook.pnp.chapters.some((chapter) => chapter.id === id && chapter.program)) throw new DraftError('changed_meanwhile')
  if (isFixed(handbook, { kind: 'chapters', id })) throw new DraftError('in_repository')
}

/** What a program is called, what it is and who runs it; or, as `end`, that it is over, and all it ran by. */
export async function saveProgram(place: Place, draft: string, program: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [id, fields] = [Id.parse(program), fieldsOf(form)]
    const ends = intentOf(form).verb === 'end'
    if (!ends) needed(text(String(form.get('title') ?? '')))
    await drafts.editDraft(tenant, draft, sub, (handbook) => {
      theirProgram(handbook, id)
      if (ends) endProgram(handbook, id)
      else readProgram(handbook, id, fields)
    }, ends ? undefined : seenOf(form, (handbook) => programIn(handbook, id)))
    return ends ? { to: `/drafts/${draft}` } : undefined
  })
}

/** A draft, called `title`, in which a task force is off the list, now that it has reported. */
export async function startFinishing(place: Place, taskForce: string, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const id = Id.parse(taskForce)
    const { handbook } = await drafts.inForce(tenant)
    if (!Object.hasOwn(handbook.committees, id) || !handbook.committees[id].taskForce) throw new DraftError('changed_meanwhile')
    if (isFixed(handbook, { kind: 'committees', id })) throw new DraftError('in_repository')
    const draft = await drafts.createDraft(tenant, sub, { title: title.slice(0, 200) })
    await drafts.editDraft(tenant, draft.id, sub, (blank) => endTaskForce(blank, id))
    return { to: `/drafts/${draft.id}` }
  })
}

/** What the group does, or has: what is on its checklist follows, and no rule does. */
export async function saveAbout(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    if (!(await standingOf(tenant, sub)).drafts) throw new DraftError('not_allowed')
    const picked = new Set(form.getAll('about').map(String))
    await keepAbout(tenant, sub, ABOUT.filter((each) => picked.has(each)))
  })
}

/** A draft, called `title`, to find where what is in force disagrees with itself, with an AI agent. */
export async function startReviewing(place: Place, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => ({ to: `/drafts/${(await drafts.createDraft(tenant, sub, { title })).id}/agent/review` }))
}

/** The organizations affiliated with this one, and what in its documents makes them so. */
export async function saveAffiliates(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => readAffiliates(handbook, fields, intent))
  })
}

/** The chapter that what is between this organization and others is kept in, called `named` until somebody calls it something else. */
const chapterFor = (handbook: Handbook, named: string) => ours(handbook).find(({ title, from }) => title === named && !from) ?? addChapter(handbook, named)

/** Write a policy that binds an affiliate, or everyone that is one kind of them, to something in the documents. */
export async function startBinding(place: Place, draft: string, named: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const made = await drafts.editDraft(tenant, draft, sub, (handbook) => {
      const binding = writeBinding(handbook, fieldsOf(form), () => chapterFor(handbook, named))
      if (!binding) throw new IncompleteError()
      return binding.id
    })
    return { to: `/drafts/${draft}/policies/${made}` }
  })
}

export async function saveBinding(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(
      tenant,
      draft,
      sub,
      (handbook) => {
        const before = own(handbook.policies, id)
        refuseHeld(handbook, 'policies', id)
        if (intent.verb === 'delete') return removePolicy(handbook, id)
        if (!isBinding(before)) throw new DraftError('not_found')
        handbook.policies[id] = readBinding(handbook, before, fields, intent)
      },
      seenIn(form, pathOf('policies', id))
    )
    if (intent.verb === 'delete') return { to: `/drafts/${draft}/affiliates` }
  })
}

/*
 * Signing what is in force: no change to what was decided, and so no draft.
 */

/** A signature as somebody gave it: a name, the seal, or both. */
const signingIn = (form: FormData): SignedAs => {
  const said = (name: string) => text(String(form.get(name) ?? '')).slice(0, 200) || undefined
  const signing = { name: said('name'), as: said('as'), seal: form.get('seal') === 'yes' || undefined } as SignedAs
  if (!signing.name && !signing.seal) throw new IncompleteError()
  return signing
}

/** Sign policies that each bind an affiliate, for this organization: every one by its id, as it was `shown`. */
export async function signPolicies(place: Place, shown: Record<string, string>, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ sub, site }) => {
    if ((await sign(site, shown, sub, signingIn(form))).inForce) after(() => deliver(site))
  })
}

/** Write down what one side signed on paper, or, with `remove:signature`, take it out again. */
export async function writeDownSignature(place: Place, id: string, side: Side, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub, site }) => {
    const removing = intentOf(form).verb === 'remove'
    const on = Day.safeParse(form.get('on')).data
    // Nobody has signed on a day that has yet to come.
    if (!removing && (!on || on > dayOf((await drafts.inForce(tenant)).handbook.organization, new Date()))) throw new IncompleteError()
    const { inForce } = await writeDown(tenant, id, sub, side === 'us' ? 'us' : 'them', removing ? undefined : { ...signingIn(form), on: on! })
    if (inForce) after(() => deliver(site))
  })
}

/** The draft in which this organization agrees to a policy of another's that binds it, as that says now: the one open for that, or a new one. */
export async function startAgreeing(place: Place, parent: string, id: string, named: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub, site }) => {
    const followed = (await followedBy(site)).organizations.find((organization) => organization.id === parent)
    const theirs = followed && newestOf(followed)
    const binding = theirs && bindingsOnUs(theirs).find((one) => one.id === id)
    if (!binding) throw new DraftError('not_found')
    const title = agreementTitle(theirs, binding)
    const agrees = { with: namespaceOf(theirs.organization), to: binding.id, digest: agreedDigest(theirs, binding) }
    const open = (await drafts.draftsOf(tenant, ['open'])).find((one) => one.title === title)
    const draft = open ?? (await drafts.createDraft(tenant, sub, { title }))
    await drafts.editDraft(tenant, draft.id, sub, (handbook) => {
      const said = agreementTo(handbook, theirs, id)
      if (said) refuseHeld(handbook, 'policies', said.id)
      const policy = { title, topic: binding.topic, kind: 'statement' as const, ...said, id: said?.id ?? idFrom(title, Object.keys(handbook.policies), 'agreement'), text: agreementSentence(handbook, theirs, binding), agrees }
      handbook.policies[policy.id] = policy
      if (!said) chapterFor(handbook, named).policies.push(policy.id)
    })
    return { to: `/drafts/${draft.id}` }
  })
}

/** Sign it for this organization, whose members have agreed to it, and send that to the other's site. */
export async function signTheirPolicy(place: Place, parent: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ sub, site }) => {
    await signTheirs(site, parent, id, sub, signingIn(form))
    // What this site goes by may have moved with it.
    after(() => deliver(site))
  })
}

/** What this organization asks of its local groups. */
export async function saveLocal(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const [fields, intent] = [fieldsOf(form), intentOf(form)]
    await drafts.editDraft(tenant, draft, sub, (handbook) => readLocal(handbook, fields, intent), seenOf(form, ({ checklist }) => checklist?.local ?? []))
  })
}

/** Take up examples of what other groups have written. */
export async function takeStarter(place: Place, draft: string, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const { verb, path } = intentOf(form)
    if (verb !== 'add' || !Id.safeParse(path[0]).success) throw new DraftError('not_found')
    await drafts.editDraft(tenant, draft, sub, (handbook) => addStarter(handbook, path[0]))
  })
}

/** Write an example the way a group does it, or fill in one of the blank ones. */
export async function writeStarter(place: Place, draft: string, id: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const state = await act(place, async ({ tenant, sub }) => {
    const blank = BLANKS.find((candidate) => candidate.id === id)
    if (blank) {
      const answers = answersIn(blank.questions, form)
      return { to: `/drafts/${draft}/${await drafts.editDraft(tenant, draft, sub, (handbook) => addBlank(handbook, blank, answers))}` }
    }
    const starter = STARTERS.find((candidate) => candidate.id === id)
    const questions = starter && formFor(starter)
    if (!questions) throw new DraftError('not_found')
    await drafts.editDraft(tenant, draft, sub, (handbook) => questions.build(handbook, answersIn(readBy(handbook, questions), form)))
  })
  return withSent(state, form)
}

/**
 * Look over what has been improved in a basic of the bylaws or an example.
 * `take <path>` puts it in the draft, as any change. `keep <path>`, and
 * `usual <source>` for the new questions of one, keep what there is: no
 * change to any rule, and so for the site and without a draft. `draft` is null
 * on the page of what is in force, where there is only keeping.
 */
export async function settleUpdate(place: Place, draft: string | null, _state: ActionState, form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const words = String(form.get('intent') ?? '').split(' ')
    if (words[0] === 'take') {
      if (draft === null) throw new DraftError('not_found')
      await drafts.editDraft(tenant, draft, sub, (handbook) => {
        if (!takeUpdate(handbook, words[1] ?? '')) throw new DraftError('changed_meanwhile')
      })
      return
    }
    const standing = await standingOf(tenant, sub)
    if (!standing.drafts) throw new DraftError('not_allowed')
    const found = draft === null ? undefined : await drafts.findDraft(tenant, draft)
    if (draft !== null && !found) throw new DraftError('not_found')
    const handbook = found ? await drafts.draftHandbook(found) : (await updatesNow(tenant, standing)).handbook
    // Only what is offered now: what somebody else kept, or took, meanwhile is not.
    const keys = keysToKeep(updatesIn(handbook, await keptIn(tenant)), words)
    if (keys.length === 0) throw new DraftError('changed_meanwhile')
    await keep(tenant, sub, keys)
  })
}

/** The draft to look over what has been improved in, for what is in force: the one open for that, or a new one called `title`. */
export async function startUpdating(place: Place, title: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    const open = updatingOf(await drafts.draftsOf(tenant))
    const draft = open ?? (await drafts.createDraft(tenant, sub, { title, kind: 'updates' }))
    return { to: `/drafts/${draft.id}/updates` }
  })
}

/** Put a draft into force without anybody's leave: only while developing, which `promote` sees to. */
export async function promoteDraft(place: Place, draft: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return act(place, async ({ tenant, sub }) => {
    await drafts.promote(tenant, draft, sub)
  })
}
