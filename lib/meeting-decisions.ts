import { and, eq, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { amendingOf, answeringMeetings, changedBy, CHOOSE, day, draftNamed, fromWhen, json, missingIn, missingOf, takesEffect, TO_SEND } from './amendments.ts'
import { API_VERSION, failure } from './api.ts'
import { db, type Executor } from './db.ts'
import { isKeptInMeetings, isLater, isSameMeeting, isSameSetting, SentApproval, SentDecision, type DecisionSpec } from './decision-spec.ts'
import { findCommit, handbookAt, inForce, latestAdoption, writeCommit, writeFiles, type Adoption } from './documents.ts'
import {
  asDecided,
  asVote,
  baseHandbook,
  become,
  changeOf,
  correctionOf,
  createDraft,
  draftHandbook,
  DraftError,
  editDraft,
  findDraft,
  finishedAs,
  heldIn,
  historyOf,
  isFinished,
  mergeOnto,
  nothingLeft,
  progressOf,
  recordVoteTold,
  saysDecided,
  sendForReview,
  setDay,
  setState,
  withdrawTold,
  writeOnto,
  type Decision,
  type Draft,
} from './drafts.ts'
import { MOST } from './forms/limits.ts'
import type { GroupRef } from './groups.ts'
import { goesAgainst } from './handbook/against.ts'
import { amendedText, amendingBetween, type AmendedText } from './handbook/amended.ts'
import { canDecide } from './handbook/bodies.ts'
import { changesBetween } from './handbook/changes.ts'
import { readable } from './handbook/checklist.ts'
import { beyond, withDecided, type Changed, type Held } from './handbook/correcting.ts'
import { dayAfter, dayOf } from './handbook/dates.ts'
import { canonical, digestOf, filesOf, saysTheSame } from './handbook/files.ts'
import { linesIn } from './handbook/line-ends.ts'
import { asWords } from './handbook/markdown.ts'
import type { Handbook } from './handbook/model.ts'
import { settingIn, settingsIn, whyNotAlone, type Setting } from './handbook/settings.ts'
import { suggestOurs } from './handbook/suggest.ts'
import { readWhole } from './handbook/whole-change.ts'
import { isWordForWord, wordForWordOf, wordsAskedOf } from './handbook/word-for-word.ts'
import { homesOf } from './handbook/placement.ts'
import { begin as beginDrafts, BY, comingBefore, decidedSince, groupsFor, isKeptElsewhere, isSettled, latestOf, oneAtATime, replacedIn, saidSince, settle, settleNow, titleOf, withValue, type Ahead, type Replaced, type Since } from './in-turn.ts'
import { decisions, drafts, votes, type Telling } from './schema.ts'
import type { Site } from './site.ts'
import { ofMeeting, votesIn } from './votes.ts'

/**
 * What a meeting decided, where it changes the documents: the meetings service
 * tells each motion that was adopted, and what it does. A number that it
 * changes is changed in its policy. For anything else there is a draft to
 * write, or one there is already, with the motion over it. What is decided once,
 * such as something to buy, or a day to hold something on, is no policy: it is
 * kept in Meetings, which only asks here what it would go against.
 *
 * Each is a draft like any other, which this service writes and sends for
 * review. It takes what the documents in force say it takes, and an officer
 * puts it into force: that a meeting decided it makes nothing easier. A vote of
 * everybody who votes is written down on it, since that is theirs to give, and
 * only on the very change that they decided.
 *
 * Told again, it is the same one; a later telling takes the place of an
 * earlier. Every step can be taken twice, so that one which was cut short is
 * finished the next time it is told.
 *
 * Until the minutes that have it are approved, a later meeting can put it right
 * with them. That is a draft of its own once the first is in force, and what
 * that takes is in `correcting.ts`.
 */

const TOKEN_TYPE = 'fg-decision+jwt'

/*
 * What can be changed by a value alone.
 */

/** By the version in force, since working them out tries every answer to every question. */
const settings = new Map<string, Setting[]>()
const MOST_KEPT = 20

const settingsOf = (key: string, handbook: Handbook): Setting[] => {
  const known = settings.get(key) ?? settingsIn(handbook)
  // The one asked for last goes last.
  settings.delete(key)
  settings.set(key, known)
  if (settings.size > MOST_KEPT) settings.delete(settings.keys().next().value!)
  return known
}

/** `GET /api/v1alpha1/settings`: each value that a motion can change, with what it is now. */
export const listSettings = (segment: unknown, request: Request): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async ({ tenant, url }) => {
    const { adoption, handbook } = await inForce(tenant)
    const homes = homesOf(handbook)
    const wordForWord = wordForWordOf(handbook)
    const found = adoption ? settingsOf(`${tenant} ${adoption.commit}`, handbook) : []
    return json({
      apiVersion: API_VERSION,
      kind: 'SettingList',
      metadata: {},
      items: found.map(({ id, kind, ...setting }) => ({
        apiVersion: API_VERSION,
        kind: 'Setting',
        metadata: { name: id },
        status: { ...setting, type: kind, bylaws: homes.get(setting.policy)?.place === 'bylaws', ...wordForWord(setting.policy), url: `${url}/policies/${setting.policy}` },
      })),
    })
  })

/*
 * What a decision does to the documents.
 */

class Refused extends Error {
  readonly answer: [number, string, string]
  constructor(...answer: [number, string, string]) {
    super(answer[2])
    this.answer = answer
  }
}

type Told = Pick<DecisionSpec, 'body' | 'motion' | 'applies' | 'heldOn'>

const NOT_BY_THAT_NAME = 'Nothing in the documents in force can be changed by that name.'

/** The documents with it carried out: what is not changed by a value alone is as it was. */
const carriedOut = async (handbook: Handbook, { applies }: Pick<Told, 'applies'>): Promise<Handbook> => {
  if (applies.kind !== 'setting') return handbook
  const after = await withValue(handbook, applies)
  if (after === 'unknown') throw new Refused(422, 'UnknownSetting', whyNotAlone(handbook, applies.setting) ?? NOT_BY_THAT_NAME)
  if (after === 'unfit') throw new Refused(422, 'Unfit', 'That is no value it can have.')
  return after
}

/*
 * Keeping it, and the draft that carries it out.
 */

export const findDecision = async (tenant: string, uid: string, executor?: Executor): Promise<Decision | undefined> => {
  const [found] = await (executor ?? (await db())).select().from(decisions).where(and(eq(decisions.tenant, tenant), eq(decisions.uid, uid)))
  return found
}

/** Whether a later telling is put right in the draft there is: it changes the same thing. */
const isAlike = (one: Pick<DecisionSpec, 'applies'>, other: Pick<DecisionSpec, 'applies'>): boolean => isSameSetting(one, other) || (one.applies.kind === 'draft' && other.applies.kind === 'draft')

/** The draft that a decision names, if it names one: there is one, and nobody gave it up. */
const draftFor = async (tenant: string, { applies }: Pick<DecisionSpec, 'applies'>): Promise<Draft | undefined> => {
  if (applies.kind !== 'draft' || applies.name === undefined) return undefined
  const named = await findDraft(tenant, applies.name)
  if (!named || named.kind === 'repository') throw new DraftError('not_found')
  if (named.state === 'closed') throw new Refused(422, 'Finished', 'That draft was given up.')
  return named
}

/** One telling of a decision, as it is kept once another takes its place. */
const tellingOf = ({ revision, spec, draft, version, commit }: Telling): Telling => ({ revision, spec, draft, version, commit })

/** Whether nothing is left in its draft because the documents came to say it by another way: somebody's own is open still. */
const isSaidAndOver = async (known: Decision, draft: Draft | undefined): Promise<boolean> => {
  const nothing = draft && (await nothingLeft(draft))
  if (!nothing?.settled) return false
  const [{ held }] = await heldIn(await db(), [known], { before: nothing.documents, after: nothing.documents })
  return saysDecided(nothing, held)
}

/** What of it is in force, as it was told then: with a correction still on its way, what that corrects. */
const standingOf = async (known: Decision | undefined, draft: Draft | undefined): Promise<Telling | undefined> => {
  if (!known) return undefined
  const { vote, corrected } = known.spec
  const agreed = vote.adopted && (known.was.length === 0 || corrected?.vote.adopted !== false)
  return agreed && (isSettled(known) || draft?.state === 'adopted' || (await isSaidAndOver(known, draft))) ? tellingOf(known) : known.was.at(-1)
}

/** What was decided, to keep beside the draft: the version it was changed from, and the documents with it. */
interface Words {
  from: string | null
  after: Handbook
}

/** A telling, with what is known of the words that it names. */
interface Naming {
  /** With the day that they have. */
  spec: DecisionSpec
  words?: Words
  /** Where those are kept, since it was told before: what they were does not turn on what the draft has come to since. */
  commit?: string
}

/** What a telling comes to: which draft carries it out, what is written in that, and what is kept of it. */
interface Coming {
  /** One that there is. */
  draft?: Draft
  /** Or one to write, from the version that `from` is, or else from what is in force. */
  begin?: { from?: string; groups: GroupRef[] }
  /** What the draft is to say, where it does not already, and what it said. `onto` what is in force now, where it was begun from something before that. */
  write?: Changed & { onto?: Adoption }
  /** The day it is to take effect, where that is this service's to say: null, as soon as it is adopted. */
  on?: string | null
  /** What was decided, where that is known word for word. */
  words?: Words
  /** It is in force as it is, and nothing is left to do for it. */
  settled?: true
  kept: Pick<Telling, 'version'> & { /** Where it is kept already. */ commit?: string | null; spec?: DecisionSpec; was?: Telling[] }
}

const MOST_LOOKED_AT = 50

/** The words that a draft had where it was the change that they decided, by its version, and the day: as it is now, or as it was saved before that. */
const wordsOf = async (draft: Draft, version: string | undefined): Promise<(Words & { on: string | null }) | undefined> => {
  if (version === undefined) return undefined
  const database = await db()
  if ((await amendingOf(draft)).version === version) return { from: draft.base, after: await handbookAt(database, draft.tenant, draft.head), on: draft.effectiveOn }
  const base = await baseHandbook(draft)
  // Of the days it has had, only the one it has is known; and that it can have been given that since.
  const days = [...new Set([draft.effectiveOn, null])]
  for (const { id } of (await historyOf(draft)).slice(0, MOST_LOOKED_AT)) {
    const after = await handbookAt(database, draft.tenant, id)
    const on = days.find((day) => amendingBetween(base, after, day).version === version)
    if (on !== undefined) return { from: draft.base, after, on }
  }
  return undefined
}

const anotherDay = (on: string | null) => new Refused(422, 'Invalid', `The day it takes effect is the draft’s own, and part of what is voted on. ${takesEffect(on)} Leave \`effectiveOn\` out, or send that.`)

/**
 * What a telling names: the draft's own words, as it had them when they voted,
 * and the day that it says they are from. That is part of what they voted on,
 * so there is no other.
 */
const namedIn = async (tenant: string, sent: DecisionSpec, known: Decision | undefined): Promise<Naming> => {
  const { applies, effectiveOn, ...rest } = sent
  const draft = applies.kind === 'draft' && applies.name !== undefined ? await findDraft(tenant, applies.name) : undefined
  if (applies.kind !== 'draft' || !draft) return { spec: sent }
  const before = known && tellingsOf(known).findLast(({ spec }) => canonical(spec.applies) === canonical(applies))
  const { on, ...words } = (!before?.commit && (await wordsOf(draft, applies.version))) || { on: before ? (before.spec.effectiveOn ?? null) : draft.effectiveOn }
  if (effectiveOn !== undefined && effectiveOn !== on) throw anotherDay(on)
  return { spec: { ...rest, applies, ...fromWhen({ effectiveOn: on }) }, ...(before?.commit ? { commit: before.commit } : 'after' in words ? { words } : {}) }
}

/** What it changed, as far as that is known: what was decided word for word, or else what was written of it by now. */
const did = async ({ tenant, commit }: Decision, draft: Draft | undefined): Promise<Changed | undefined> => {
  const database = await db()
  const kept = await findCommit(database, tenant, commit)
  if (kept) return { before: await handbookAt(database, tenant, kept.parents[0] ?? null), after: await handbookAt(database, tenant, kept.id) }
  return draft?.head && draft.head !== draft.base ? changedBy(draft) : undefined
}

type Applying = Pick<DecisionSpec, 'applies' | 'effectiveOn'>

/** Whether nobody has said yet what the words are. */
const isToWrite = ({ applies }: Applying): boolean => applies.kind === 'draft' && applies.version === undefined

const isSameDay = (one: Applying, other: Applying): boolean => one.effectiveOn === other.effectiveOn

/** Whether a later telling is of the same value or the same words, from the same day; or names those that were still to be written. */
const isSaidIn = (one: Applying, other: Applying): boolean =>
  one.applies.kind === 'draft' && other.applies.kind === 'draft' && isToWrite(one)
    ? one.effectiveOn === undefined || isSameDay(one, other)
    : isSameDay(one, other) && (canonical(one.applies) === canonical(other.applies) || (one.applies.kind === 'draft' && other.applies.kind === 'draft' && one.applies.version === other.applies.version))

/** Once the minutes that have it are approved, it is what they say, by whoever it is told: put right by the meeting that approved them, or by one before that. */
const heldToMinutes = ({ approved, spec: known }: Decision, spec: DecisionSpec): void => {
  if (!approved) return
  const { corrected } = spec
  const isLate = corrected !== undefined && isLater(corrected, approved) && !isSameMeeting(corrected.meeting, known.corrected?.meeting)
  if (isLate || (!isSaidIn(known, spec) && !(corrected && !isLater(corrected, approved)))) throw new Refused(422, 'MinutesApproved', `The minutes that have it were approved on ${approved.heldOn}. What changes it since is a decision of its own.`)
}

/** Minutes put right what was decided, and nothing that it was not about: no vote on them counts for that. */
const heldToChange = (done: readonly Changed[], change: Changed): void => {
  const more = beyond(done, change)
  if (more.length > 0) throw new Refused(422, 'AnotherChange', `Minutes put right only what the decision changed. This changes something else as well: ${more.map((title) => `“${title}”`).join(', ')}.`)
}

/**
 * What somebody has written in a draft of this service's besides the value that
 * it was for, on what is in force now. Undefined where that goes against
 * something adopted since: which of the two it is, is for them to say.
 */
const besideValue = async (draft: Draft, { spec: { applies } }: Decision, current: Handbook): Promise<Handbook | undefined> => {
  if (applies.kind !== 'setting') return undefined
  const base = await baseHandbook(draft)
  const was = settingIn(base, applies.setting)?.value
  const without = was === undefined ? 'unknown' : await withValue(await draftHandbook(draft), { ...applies, value: was })
  if (typeof without === 'string') return undefined
  const { handbook, conflicts } = mergeOnto(current, base, without)
  return conflicts.length === 0 ? handbook : undefined
}

/** What a decision comes to for the first time, or before it is in force. */
const comesTo = async (tenant: string, { spec, words, commit }: Naming, known: Decision | undefined, had: Draft | undefined, own: Draft | undefined): Promise<Coming> => {
  const { applies, vote, corrected } = spec
  // What it was put right to is not what they decided, and nothing in force says what is.
  if (corrected?.vote.adopted === false) throw new Refused(422, 'NotInForce', 'It is not in force, so nothing needs putting back. Tell it as it was decided, without `corrected`.')
  if (known) heldToMinutes(known, spec)
  const before = known?.spec.corrected
  // As it was put right to, with something else about it put right: what that rests on stays with it.
  const again = known && before && !corrected && isSaidIn(known.spec, spec) ? { spec: { ...spec, corrected: before } } : {}
  if (known && before && corrected && isLater(before, corrected) && !isSaidIn(known.spec, spec)) throw new Refused(422, 'Finished', `It was put right at a meeting after that already, on ${before.heldOn}.`)
  const named = await draftFor(tenant, spec)
  const version = applies.kind === 'draft' ? (applies.version ?? null) : null
  if (!vote.adopted) return { kept: { version, commit: null, ...again } }

  /** What it did before it was put right, where this puts it right, and that is known. */
  const done = known && corrected && !isSameSetting(known.spec, spec) ? await did(known, had) : undefined
  const isHeld = known !== undefined && corrected !== undefined && !isSameSetting(known.spec, spec) && canonical(known.spec.applies) !== canonical(applies)
  const fits = (change: Changed): void => {
    if (corrected && isWordForWord(change.before, change.after)) throw wordForWord()
    // Where nobody had said what the words are, and still nobody has written any, there is nothing to hold them to but that they are written.
    if (isHeld && (done || !isToWrite(known.spec) || applies.kind !== 'draft')) heldToChange(done ? [done] : [], change)
  }
  if (named) {
    fits(await changedBy(named))
    return { draft: named, words, kept: { version, ...(commit ? { commit } : {}), ...again } }
  }
  const { handbook: current, adoption } = await inForce(tenant)
  const would = await carriedOut(current, spec)
  if (applies.kind === 'setting') {
    fits({ before: current, after: would })
    // It is what the documents say already, and there is nothing to put into force: see `in-turn.ts` for what can still come before it.
    if (saysTheSame(current, would)) return { kept: { version, commit: adoption?.commit ?? null, ...again } }
  }
  const from = adoption?.commit ?? null
  /** The draft there is, where this is to be put right in it. */
  const there = own && !isFinished(own) && known && isAlike(known.spec, spec) ? own : undefined
  // Written onto what is in force, as in a new one. On what it was begun from it could come to nothing, where that said it once.
  const isBehind = there !== undefined && applies.kind === 'setting' && there.base !== from
  const beside = isBehind ? await besideValue(there, known!, current) : there && (await draftHandbook(there))
  const mine = beside && there
  const now = mine ? await draftHandbook(mine) : current
  // A rule that somebody has changed there by hand has no such value by that name any more: it is as it was decided now, and whatever else they wrote stays.
  const isByHand = beside !== undefined && applies.kind === 'setting' && !settingIn(beside, applies.setting)
  const after = !beside ? would : isByHand ? withDecided({ before: current, after: would }, { before: current, after: beside }, { alone: false }) : await carriedOut(beside, spec)
  // Of words that are somebody's to write, the day is theirs to say as well, where the meeting said none.
  const saysDay = applies.kind === 'setting' || (known !== undefined && !isSameDay(known.spec, spec))
  return {
    ...(mine ? { draft: mine, ...(saysDay ? { on: spec.effectiveOn ?? null } : {}) } : { begin: { groups: groupsFor(spec.body, current, would) } }),
    ...(isBehind && mine ? { write: { before: now, after, onto: adoption } } : saysTheSame(now, after) ? {} : { write: { before: now, after } }),
    // Of words still to be written, it is kept what they were to put right: they are held to that once they are.
    ...(applies.kind === 'setting' ? { words: { from, after: would } } : {}),
    kept: { version, ...(applies.kind === 'draft' && corrected && known ? { commit: known.commit } : {}), ...again },
  }
}

const wordForWord = () => new Refused(422, 'WordForWord', 'It is voted on in the words that were sent out before the meeting, so no minutes put it right. What it should say is sent out, and voted on, as a change of its own.')
const IN_FORCE = 'It is in force already. The minutes that have it can put it right, and after they are approved another decision.'
const OTHERWISE = 'Something else was adopted than what was decided, by whoever can change that by themselves. That is in force, and what changes it is a decision of its own.'

/** The same of one that is in force: nothing but the minutes that have it puts that right, and only as far as it went. */
const comesToMore = async (tenant: string, { spec, words, commit }: Naming, decision: Decision, standing: Telling, own: Draft | undefined): Promise<Coming> => {
  const { approved, was: had, ...known } = decision
  const { applies, vote, corrected } = spec
  const earlier = standing.spec.corrected
  const past = standing.revision === known.revision ? had : had.slice(0, -1)
  const isSaid = canonical(applies) === canonical(standing.spec.applies) && isSameDay(spec, standing.spec) && (!corrected || isSameMeeting(corrected.meeting, earlier?.meeting))
  const version = applies.kind === 'draft' ? (applies.version ?? null) : null
  const became = standing.draft === null ? undefined : await changeOf({ tenant, id: standing.draft })
  const [stood] = became ? await heldIn(await db(), [{ ...decision, ...standing, was: past }], became) : []
  // What whoever can change it by themselves adopted in its place is theirs, and no minutes of another meeting change that.
  if (became && stood?.held?.is === false && !isSaid) {
    heldToMinutes(decision, spec)
    const isInForce = applies.kind === 'setting' ? saysTheSame(became.after, await carriedOut(became.after, spec)) : version !== null && amendingBetween(became.before, became.after, became.on).version === version
    const isEarly = spec.effectiveOn !== undefined && spec.effectiveOn > dayOf(became.after.organization, became.at)
    if (!isInForce || isEarly || !vote.adopted || corrected?.vote.adopted === false) throw new Refused(422, 'Finished', OTHERWISE)
    // What was decided is what they say, after all.
    return { draft: await findDraft(tenant, standing.draft!), words: { from: became.from, after: became.after }, kept: { version, was: past } }
  }
  if (!vote.adopted || (isSaid && corrected?.vote.adopted === false) || (!isSaid && !corrected)) throw new Refused(422, 'Finished', stood?.held?.is === false ? OTHERWISE : IN_FORCE)
  // As it is in force, with something else about it put right: what was to correct it is given up.
  if (isSaid || !corrected) return { ...(standing.draft === null ? { settled: true } : { draft: await findDraft(tenant, standing.draft) }), kept: { version: standing.version, commit: standing.commit, was: past, spec: { ...spec, ...(earlier && !corrected ? { corrected: earlier } : {}) } } }

  if (approved && isLater(corrected, approved)) heldToMinutes(decision, spec)
  if (earlier && isLater(earlier, corrected)) throw new Refused(422, 'Finished', `It was put right at a meeting after that already, on ${earlier.heldOn}.`)
  const was = [...past, standing]
  if (!corrected.vote.adopted) return { kept: { version: null, commit: null, was } }
  const over = became || standing.draft === null ? undefined : await findDraft(tenant, standing.draft)

  const [first] = was
  const done = first.draft === null ? undefined : await changeOf({ tenant, id: first.draft })
  const fits = (change: Changed) => {
    if ((done && isWordForWord(done.before, done.after)) || isWordForWord(change.before, change.after)) throw wordForWord()
    if (!isSameSetting(first.spec, spec)) heldToChange(done ? [done] : [], change)
  }
  const named = await draftFor(tenant, spec)
  if (named) {
    fits(await changedBy(named))
    return { draft: named, words, kept: { version, ...(commit ? { commit } : {}), was } }
  }

  // From the documents as they were with it in force, so that whatever changed the same words since is seen, and settled by somebody.
  const from = (became ? became.commit : (over?.base ?? standing.commit)) ?? (await inForce(tenant)).adoption!.commit
  const then = await handbookAt(await db(), tenant, from)
  const after = await carriedOut(then, spec)
  fits({ before: then, after })
  const underway = own && !isFinished(own) && own.id !== standing.draft && isAlike(known.spec, spec) ? own : undefined
  if (applies.kind === 'draft') return { ...(underway ? { draft: underway, ...(isSameDay(known.spec, spec) ? {} : { on: spec.effectiveOn ?? null }) } : { begin: { from, groups: groupsFor(spec.body, then, done?.after ?? then) } }), kept: { version: null, commit: null, was } }
  // The meeting put the minutes right, and what came of it stays as it is: the same value, or a day that it is in force before. That takes as many there as any other: see `correctionOf`.
  if (saysTheSame(then, after)) return { kept: { version: null, commit: from, was } }
  // What it has caught up with since is not this service's to undo.
  const again = underway?.base === from ? underway : undefined
  const before = again ? await draftHandbook(again) : then
  // Only officers work on it, since whatever is to be settled in it is theirs to settle.
  return { ...(again ? { draft: again, on: spec.effectiveOn ?? null } : { begin: { from, groups: [] } }), ...(saysTheSame(before, after) ? {} : { write: { before, after } }), words: { from, after }, kept: { version: null, was } }
}

/** Write it down, with a draft that has it: all of that, or nothing. What it was told of before gives way to a higher revision. */
const keep = async ({ tenant }: Site, uid: string, revision: number, sent: DecisionSpec): Promise<{ decision: Decision; written: boolean }> => {
  const there = await findDecision(tenant, uid)
  if (there && there.revision >= revision) return { decision: there, written: false }
  // What is in force already is that before this one is on its way, and is put right as what is in force: this decision's own as well.
  await settleNow(tenant)
  // What is in force first, and then this: whatever is adopted in between can have begun its draft.
  const from = (await latestAdoption(await db(), tenant))?.commit
  const known = await findDecision(tenant, uid)

  const naming = await namedIn(tenant, sent, known)
  const { spec } = naming
  const had = known?.draft ? await findDraft(tenant, known.draft) : undefined
  // Written here, and nobody else's: what it says is this service's to put right, or to give up.
  const own = had?.author === BY ? had : undefined
  if (had?.state === 'approved') throw finishedAs(had)
  const standing = await standingOf(known, had)
  const { draft: its, begin, write, on, words, settled, kept } = known && standing ? await comesToMore(tenant, naming, known, standing, own) : await comesTo(tenant, naming, known, had, own)

  return (await db()).transaction(async (tx) => {
    // Told twice at once, it is one decision, with one draft.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:decision:${tenant}:${uid}`}, 0))`)
    // Nor is anything adopted while it is written down: what the documents say already is so of what is in force.
    await oneAtATime(tx, tenant)
    const now = await findDecision(tenant, uid, tx)
    if (now?.revision !== known?.revision || now?.draft !== known?.draft || (await latestAdoption(tx, tenant))?.commit !== from) throw new DraftError('changed_meanwhile')

    const title = titleOf(spec).slice(0, MOST.title)
    const draft = its?.id ?? (begin ? (await createDraft(tenant, BY, { title, ...begin, effectiveOn: spec.effectiveOn }, tx)).id : null)
    if (write?.onto) await writeOnto(tx, tenant, draft!, BY, write.onto, { seen: write.before, after: write.after })
    else if (write) await editDraft(tenant, draft!, BY, (handbook) => become(handbook, write.after), { of: filesOf, digest: digestOf(filesOf(write.before)) }, tx)
    if (on !== undefined) await setDay(tenant, draft!, BY, on, tx)
    // What it was before is given up: a draft of its own, or the vote on somebody else's.
    if (own && !isFinished(own) && own.id !== draft) await setState(tenant, own.id, BY, 'closed', tx)
    if (had && !own && !isFinished(had) && had.id !== draft) await withdrawTold(tx, had, BY, known!)
    // As they decided it, and never as anybody saves it: what the draft comes to say is held to this.
    const decided = words && (await writeCommit(tx, tenant, { tree: await writeFiles(tx, tenant, filesOf(words.after)), parents: words.from === null ? [] : [words.from], author: BY, message: title, bundle: null }))

    const values = {
      revision,
      spec,
      was: [],
      commit: decided?.id ?? null,
      ...(settled ? { carried: revision } : {}),
      ...kept,
      // One that was given up says still what it was for; somebody else's is theirs again.
      draft: draft ?? (spec.vote.adopted || standing ? null : (own?.id ?? null)),
      updatedAt: new Date(),
    }
    const [decision] = await tx
      .insert(decisions)
      .values({ tenant, uid, ...values })
      .onConflictDoUpdate({ target: [decisions.tenant, decisions.uid], set: values })
      .returning()
    return { decision, written: true }
  })
}

/** What is said of a decision is no reason to refuse it: its draft says what is in the way, and to whom. */
const IN_ITS_DRAFT = new Set<DraftError['code']>(['checks_failed', 'changed_meanwhile', 'not_in_review', 'nothing_changed', 'finished', 'on_its_way'])
const orInItsDraft = (error: unknown): void => {
  if (!(error instanceof DraftError && IN_ITS_DRAFT.has(error.code))) throw error
}

/** Whether it is written down already, on what the draft says now: also under the vote of a later meeting. */
const isToldOf = async ({ tenant, id, head }: Draft, { revision, spec }: Pick<Decision, 'revision' | 'spec'>): Promise<boolean> => {
  const [there] = await (await db())
    .select()
    .from(votes)
    .where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, head!)))
  const its = there ? ofMeeting(votesIn(there).filter(({ recordedBy }) => recordedBy === BY), spec.meeting) : []
  return its.some((one) => (one.revision ?? 0) >= revision)
}

/** Its vote, on the draft that says what they voted on, once that is in front of everybody. What puts it right rests on another: see `correcting.ts`. */
const tellVote = async (tenant: string, decision: Decision): Promise<void> => {
  const { uid, revision, version, commit, draft: id, spec, was } = decision
  const draft = id === null || was.length > 0 ? undefined : await findDraft(tenant, id)
  // A committee's vote, or a board's, is its own: it approves what is its to approve here, as anything.
  if (!draft || draft.state !== 'review' || spec.body !== 'membership' || !spec.vote.adopted || (await isToldOf(draft, decision))) return
  const { decisions: carried } = await progressOf(draft)
  // On that and nothing else, from the day they said: whatever more the draft says was in nobody's mind.
  const held = carried.find((one) => one.uid === uid)?.held
  if (held?.day) return
  if (commit === null ? version === null || (await amendingOf(draft)).version !== version : !held?.is || held.besides) return
  const { vote, heldOn, meeting, minutes, noticedOn = null } = spec
  await recordVoteTold(tenant, draft.id, BY, { ...asVote(vote), meeting, heldOn, minutes, noticedOn, revision, version }, (now) => now.draft.head === draft.head, { decided: true }).catch(orInItsDraft)
}

/** Put it in front of whoever has to agree to it, and write down how it was voted on. Taken twice, it does what is left of it. */
const carry = async (tenant: string, decision: Decision): Promise<Decision> => {
  const { uid, revision, draft: id, spec } = decision
  let now = decision
  if (decision.carried < revision && id !== null && spec.vote.adopted) {
    let { version } = decision
    if (spec.applies.kind !== 'draft') {
      // Where the checks would not have it, it is not saved: somebody puts that right, and sends it then.
      await sendForReview(tenant, id, BY, titleOf(spec).slice(0, MOST.note)).catch(orInItsDraft)
      const draft = (await findDraft(tenant, id))!
      version = draft.working ? null : (await amendingOf(draft)).version
    }
    const [kept] = await (await db())
      .update(decisions)
      .set({ carried: revision, version })
      .where(and(eq(decisions.tenant, tenant), eq(decisions.uid, uid), eq(decisions.revision, revision)))
      .returning()
    now = kept ?? now
  }
  await tellVote(tenant, now)
  return now
}

/**
 * All that is left to do for a decision, whoever asks how it stands: whatever
 * waited is in force, or has its draft, and its vote is written down once the
 * draft says what they voted on. That can be only since the day they said.
 */
const bringOn = async (tenant: string, decision: Decision): Promise<Decision> => {
  const { uid, draft, carried, revision, spec } = decision
  if (draft !== null || carried >= revision || !spec.vote.adopted) return carry(tenant, decision)
  await (await db()).transaction(async (tx) => {
    await oneAtATime(tx, tenant)
    await settle(tx, tenant)
    const documents = await handbookAt(tx, tenant, (await latestAdoption(tx, tenant))?.commit ?? null)
    await beginDrafts(tx, tenant, documents)
  })
  return carry(tenant, (await findDecision(tenant, uid))!)
}

/** Put the drafts that were begun as something was adopted in front of whoever has to agree. What is cut short, or can't be, is done as somebody asks for it next. */
export const carryBegun = async (tenant: string): Promise<void> => {
  const found = await (await db())
    .select({ decision: decisions })
    .from(decisions)
    .innerJoin(drafts, and(eq(drafts.tenant, decisions.tenant), eq(drafts.id, decisions.draft), eq(drafts.author, BY), eq(drafts.state, 'open')))
    .where(and(eq(decisions.tenant, tenant), lt(decisions.carried, decisions.revision)))
  for (const { decision } of found) {
    await carry(tenant, decision).catch((error: unknown) => console.error(`[procedure] what was decided as ${decision.uid} could not be put in front of anybody on ${tenant}`, error))
  }
}

/** The vote on each decision that a draft carries out, once that is what they voted on and is in front of everybody: from when somebody sends it, or from the day that they said. */
export const tellVotesOn = async (tenant: string, draft: string): Promise<void> => {
  const found = await (await db()).select().from(decisions).where(and(eq(decisions.tenant, tenant), eq(decisions.draft, draft)))
  for (const decision of found) await tellVote(tenant, decision)
}

/*
 * How it stands.
 */

export const DECISION_STATES = ['to-write', 'waiting', 'ready', 'in-force', 'something-else', 'given-up'] as const
export type DecisionState = (typeof DECISION_STATES)[number]

/** One text that says something else than was decided: as that has it, and as it is said. Null, where the one or the other has none. */
export const Otherwise = z.object({ title: z.string(), decided: z.string().nullable(), says: z.string().nullable() })
export type Otherwise = z.infer<typeof Otherwise>

/** Each text that is not as it was decided, both ways; and the day, where that is another. */
const otherwiseIn = ({ decided, otherwise, day }: Held, says: Handbook): Otherwise[] => [
  ...(decided
    ? changesBetween(says, decided)
        .filter(({ path }) => otherwise.includes(path))
        .map((one) => amendedText(says, decided, one))
        .map(({ title, before, after }) => ({ title, decided: after, says: before }))
    : []),
  ...(day ? [{ title: 'When it takes effect', decided: takesEffect(day.decided), says: takesEffect(day.says) }] : []),
]

interface Stands {
  state: DecisionState
  /** When it came into force. */
  since?: Date
  /** What took its place since, where something did. */
  replaced?: Replaced
  /** What was decided since about the same thing, the first of them first. Each is in `missing` as well. */
  later?: Since[]
  missing: string[]
  differs?: Otherwise[]
}

const NOT_AS_DECIDED = 'The draft says something else than what was decided.'
const CHOSEN_OVER_IT = 'Somebody chose what is in force over all of it, so that stays as it is.'
const SAID_OTHERWISE = 'Nothing is left in the draft, and what is in force says something else than what was decided.'
/** As its page says it. */
const MORE_BESIDES = 'This draft has all of what was decided, and changes more besides.'

/** What else was decided about the same thing: whether that takes the place of this one, no program can tell. */
const sinceThen = ({ spec, by }: Since): string =>
  by === 'later'
    ? `Decided since about the same thing, on ${day(spec.heldOn)}: “${titleOf(spec)}”. The chair can say whether that took its place.`
    : `In force about the same thing, from ${day(spec.effectiveOn!)}, which is after this was to be: “${titleOf(spec)}”, decided on ${day(spec.heldOn)}. The chair can say which of the two counts.`

/** What it waits for while the documents say it already. */
const waitsFor = (coming: Ahead): string =>
  'on' in coming ? `The documents say this already. It is looked at again on ${day(coming.on)}.` : `The documents say this already. “${coming.draft.title}” is on its way and changes the same thing, so this is looked at again once that is in force, or given up.`

/** Said where the documents say something else and nothing is on its way that would change it. */
const NOT_SAID = 'The documents say something else than what was decided, and it has no draft yet that would change them.'

const KEPT_ELSEWHERE = 'It is kept in the organization’s repository, and is changed there.'

/** One without a draft: it is what the documents say already, which is in force once nothing is to come before it. */
const standsAlone = async (telling: Decision): Promise<Stands> => {
  const { tenant, spec, was, createdAt } = telling
  const { handbook } = await inForce(tenant)
  // What it corrects has been in force since that was.
  const inForceSince = was.length > 0 ? { state: 'in-force' as const, missing: [] } : { state: 'in-force' as const, since: latestOf(createdAt, spec, handbook), missing: [] }
  if (isSettled(telling)) return inForceSince
  if (was.length > 0) {
    const need = await correctionOf(await db(), telling)
    return !need || need.met ? inForceSince : { state: 'waiting', missing: missingOf(need, { current: handbook }) }
  }
  if (isKeptElsewhere(handbook, spec)) return { state: 'waiting', missing: [KEPT_ELSEWHERE] }
  const coming = await comingBefore(tenant, [telling])
  return coming ? { state: 'waiting', missing: [waitsFor(coming)] } : inForceSince
}

/**
 * How one telling of it stands, with the draft that carries that out. Whatever
 * that comes to, two things are so of each. What is in force is what the
 * documents say, unless something later took its place, and then it says that.
 * And what waits says what for.
 */
const standsNow = async (telling: Decision, draft: Draft | undefined): Promise<Stands> => {
  const stands = await worksOutTo(telling, draft)
  if (stands.state === 'waiting' && stands.missing.length === 0) return { ...stands, missing: [TO_LOOK_AT] }
  // What stayed as it was, where somebody chose that for a part of it, is said already.
  if (stands.state !== 'in-force' || stands.differs) return stands
  const replaced = await replacedIn(telling.tenant, telling)
  if (replaced !== 'never') return replaced ? { ...stands, replaced } : stands
  return { state: 'waiting', missing: [NOT_SAID] }
}

const TO_LOOK_AT = 'Somebody has to look at its draft, which can’t be put into force as it is.'

const worksOutTo = async (telling: Decision, draft: Draft | undefined): Promise<Stands> => {
  const { uid, spec, was } = telling
  const corrects = was.length > 0
  if (!spec.vote.adopted) return { state: 'given-up', missing: ['The motion was not adopted.'] }
  if (corrects && spec.corrected?.vote.adopted === false) return { state: 'given-up', missing: ['The correction was not approved.'] }
  if (!draft) return standsAlone(telling)
  const differing = (held: Held | undefined, says: Handbook) => {
    const differs = held ? otherwiseIn(held, says) : []
    return differs.length > 0 ? { differs } : {}
  }
  // With nothing left in it, what is in force says what they decided, or somebody chose that over it: whoever wrote it, and whether or not it was given up by now.
  const nothing = await nothingLeft(draft)
  if (nothing) {
    const { how, documents } = nothing
    const [{ held }] = await heldIn(await db(), [telling], { before: documents, after: documents })
    if (saysDecided(nothing, held)) {
      const coming = nothing.settled ? undefined : await comingBefore(draft.tenant, [telling])
      return coming ? { state: 'waiting', missing: [waitsFor(coming)] } : { state: 'in-force', since: await saidSince(draft.tenant, telling, nothing.settled ? draft.base : null), missing: [] }
    }
    return { state: 'given-up', missing: [how === 'kept' ? CHOSEN_OVER_IT : SAID_OTHERWISE], ...differing(held, documents) }
  }
  if (draft.state === 'closed') return { state: 'given-up', missing: ['The draft was given up.'] }
  if (draft.state === 'approved') return { state: 'waiting', missing: ['Everybody has agreed to it. It is in force once the site has been updated with it.'] }
  if (draft.state === 'adopted') {
    const change = await changeOf(draft)
    if (!change) return { state: 'in-force', missing: [] }
    const [{ held }] = await heldIn(await db(), [telling], change)
    const isIt = held?.is !== false
    return { state: isIt ? 'in-force' : 'something-else', since: change.at, missing: isIt ? [] : ['Something else was adopted than what was decided, by whoever can change that by themselves.'], ...differing(held, change.after) }
  }
  const begun = draft.working !== null || (draft.head !== null && draft.head !== draft.base)
  if (draft.state === 'open' && !begun) return { state: 'to-write', missing: ['Somebody has to write it, and send it for review.'] }
  const progress = await progressOf(draft)
  // It stops nothing: whoever adopts this one is told the same, on its page.
  const later = await decidedSince(progress)
  const since = later.map(sinceThen)
  const among = later.length > 0 ? { later } : {}
  const held = progress.decisions.find((one) => one.uid === uid)?.held
  // What puts it right with the minutes is held to them by what it takes, and says so there.
  const isOther = held?.is === false && !spec.corrected
  const other = isOther ? [NOT_AS_DECIDED] : held?.is && held.besides ? [MORE_BESIDES] : []
  const differs = differing(held, progress.merged)
  if (draft.state === 'review') return progress.ready && !isOther ? { state: 'ready', missing: since, ...among, ...differs } : { state: 'waiting', missing: [...other, ...missingIn(progress), ...since], ...among, ...differs }
  return {
    state: 'waiting',
    missing: [
      ...other,
      // Nobody can send it before that is settled.
      ...(progress.conflicts.length > 0 ? [CHOOSE] : [TO_SEND]),
      ...progress.needs.flatMap((need) => (need.kind === 'settled' || ((need.kind === 'corrected' || need.kind === 'effective') && !need.met) ? missingIn({ ...progress, needs: [need] }, { alone: true }) : [])),
      ...since,
    ],
    ...among,
    ...differs,
  }
}

/** Each telling of it that was in force, and the last, with those before it. */
const tellingsOf = (decision: Decision): Decision[] => [...decision.was, tellingOf(decision)].map((telling, index, all) => ({ ...decision, ...telling, was: all.slice(0, index) }))

/** The day its draft has, which is when it comes into force; or that was decided, where there is no draft. */
const dayFor = ({ spec }: Decision, draft: Draft | undefined): { effectiveOn?: string } => fromWhen(draft ?? { effectiveOn: spec.effectiveOn ?? null })

/** Since when it is in force, and until when it was, or all of it was. */
const whenIn = ({ since, replaced }: Stands): { since?: string; replaced?: { since: string; title: string; partly?: true } } => ({
  ...(since ? { since: since.toISOString() } : {}),
  ...(replaced ? { replaced: { since: replaced.since.toISOString(), title: replaced.title.trim() || UNNAMED, ...(replaced.partly ? { partly: true as const } : {}) } } : {}),
})

const UNNAMED = 'A change without a name'

const decisionObject = async ({ tenant, url }: Site, decision: Decision) => {
  const { uid, was, approved } = decision
  const tellings = tellingsOf(decision)
  const each = await Promise.all(
    tellings.map(async (telling) => {
      const draft = telling.draft === null ? undefined : await findDraft(tenant, telling.draft)
      const { later, ...stands } = await standsNow(telling, draft)
      return {
        ...stands,
        ...(later ? { decidedSince: later.map(({ uid, spec: { heldOn, effectiveOn, meeting, minutes, ...told } }) => ({ uid, title: titleOf(told), heldOn, ...(effectiveOn ? { effectiveOn } : {}), meeting, minutes })) } : {}),
        ...dayFor(telling, draft),
        ...whenIn(stands),
        ...(draft ? { draft: { name: draft.id, title: draft.title.trim() || UNNAMED, state: draft.state, version: (await amendingOf(draft)).version, editUrl: `${url}/drafts/${draft.id}` } } : {}),
      }
    })
  )
  // While it is being put right, it is in force as it was.
  const last = each.at(-1)!
  const now = each.findLast(({ state }) => state === 'in-force') ?? last
  // What minutes put right without anything to change for it is in force since it was, and by the draft that did it, where there was one.
  const under = now.state === 'in-force' && !('draft' in now) ? (each.findLast((one) => one.state === 'in-force' && 'draft' in one) ?? each.findLast((one) => one.state === 'in-force' && 'since' in one)) : undefined
  const { handbook } = await inForce(tenant)
  const { revision, spec } = tellings.at(-1)!
  const policy = spec.applies.kind === 'setting' ? spec.applies.setting.split('/')[0] : undefined
  return {
    apiVersion: API_VERSION,
    kind: 'Decision',
    metadata: { name: uid },
    spec: { uid, revision, ...spec },
    status: {
      ...(under && 'since' in under ? { since: under.since } : {}),
      ...(under && 'draft' in under ? { draft: under.draft } : {}),
      ...now,
      missing: last.missing,
      ...(was.length > 0
        ? {
            corrections: each.slice(1).map((stands, index) => {
              const { revision: nth, spec: said } = tellings[index + 1]
              const { heldOn, meeting, minutes, vote } = said.corrected!
              return { revision: nth, heldOn, meeting, minutes, vote, ...stands }
            }),
          }
        : {}),
      ...(approved ? { approved } : {}),
      ...(policy !== undefined && Object.hasOwn(handbook.policies, policy) ? { url: `${url}/policies/${policy}` } : {}),
    },
  }
}

const REFUSED: Partial<Record<DraftError['code'], [number, string, string]>> = {
  not_found: [404, 'NotFound', 'There is no such draft.'],
  changed_meanwhile: [409, 'Conflict', 'Something about it changed just then. Tell it again.'],
  finished: [422, 'Finished', 'Its draft is over.'],
  on_its_way: [422, 'Finished', 'Everybody has agreed to its draft already, and that is on its way. It can be put right once it is in force.'],
  in_repository: [422, 'KeptElsewhere', KEPT_ELSEWHERE],
}

const NOT_TOLD = () => failure(404, 'NotFound', 'No such decision has been told.')

const NOTHING_CHANGED = { texts: [], rules: [] }

/** One to be read, with all that was left to do for it done. What can't be is no reason not to say how it stands. */
const findToRead = async ({ tenant }: Site, uid: string): Promise<Decision | undefined> => {
  const found = await findDecision(tenant, uid)
  return (
    found &&
    bringOn(tenant, found).catch((error: unknown) => {
      console.error(`[procedure] what was decided as ${uid} could not be brought any further on ${tenant}`, error)
      return found
    })
  )
}

/** `GET /api/v1alpha1/decisions/{uid}/change`: what it changed, or would, to be read as a whole; and the same of each time that minutes put it right. */
export const readDecisionChange = (segment: unknown, request: Request, uid: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site) => {
    const found = await findToRead(site, uid)
    if (!found) return NOT_TOLD()
    const tellings = tellingsOf(found)
    const each = await Promise.all(
      tellings.map(async (telling) => {
        const draft = telling.draft === null ? undefined : await findDraft(site.tenant, telling.draft)
        const stands = await standsNow(telling, draft)
        const whole = draft ? await readWhole(await changedBy(draft)) : NOTHING_CHANGED
        return { state: stands.state, ...whenIn(stands), ...dayFor(telling, draft), ...whole }
      })
    )
    const [first, ...corrections] = each
    return json({
      apiVersion: API_VERSION,
      kind: 'DecisionChange',
      metadata: { name: uid },
      status: {
        ...first,
        ...(corrections.length > 0 ? { corrections: corrections.map((change, index) => ({ revision: tellings[index + 1].revision, heldOn: tellings[index + 1].spec.corrected!.heldOn, meeting: tellings[index + 1].spec.corrected!.meeting, ...change })) } : {}),
      },
    })
  })

/** What somebody who has a motion in front of them would read beside it: no program can tell whether its own words go against any of these. */
const readBeside = ({ url }: Site, handbook: Handbook, { motion }: Told) =>
  suggestOurs([motion.title, motion.text].filter(Boolean).join(' '), readable(handbook).filter(({ start }) => start.startsWith('policies:'))).map(({ start, title }) => {
    const policy = start.slice('policies:'.length)
    return { policy, title, url: `${url}/policies/${policy}` }
  })

/** Before a meeting: what it would change, as the documents are now, and what that would go against. Nothing is kept. */
const wouldChange = async (site: Site, handbook: Handbook, told: Told & Pick<DecisionSpec, 'effectiveOn'>) => {
  const { applies } = told
  let [texts, version, after]: [AmendedText[], string | undefined, Handbook] = [[], undefined, handbook]
  let on = told.effectiveOn ?? null
  if (applies.kind === 'draft') {
    const draft = applies.name === undefined ? undefined : await draftNamed(site, applies.name)
    if (applies.name !== undefined && !draft) throw new DraftError('not_found')
    if (draft) {
      if (told.effectiveOn !== undefined && told.effectiveOn !== draft.effectiveOn) throw anotherDay(draft.effectiveOn)
      on = draft.effectiveOn
      ;({ texts, version } = await amendingOf(draft))
      after = isFinished(draft) ? handbook : (await progressOf(draft)).merged
    }
  } else if (applies.kind === 'setting') {
    after = await carriedOut(handbook, told)
    ;({ texts, version } = amendingBetween(handbook, after, on))
  }
  return {
    apiVersion: API_VERSION,
    kind: 'Decision',
    metadata: {},
    status: {
      ...(version === undefined ? {} : { version }),
      ...fromWhen({ effectiveOn: on }),
      texts,
      ...wordsAskedOf(handbook, after),
      against: goesAgainst(handbook, after, asDecided(told)),
      ...(applies.kind === 'words' ? { related: readBeside(site, handbook, told) } : {}),
    },
  }
}

/** The board of an organization that has no members but its board is everybody who votes. */
const whose = ({ organization }: Handbook, body: string): string => (body === 'board' && organization.boardRun ? 'membership' : body)

/** `POST /api/v1alpha1/decisions`: what a meeting decided; or, without a vote, what it would change. */
export const takeDecision = (segment: unknown, request: Request): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site, sent) => {
    let body: unknown
    try {
      body = JSON.parse(sent)
    } catch {
      return failure(422, 'Invalid', 'Send a Decision as JSON.')
    }
    // The ends of its lines first: how long it is, is counted as it is kept.
    const read = SentDecision.safeParse(linesIn(body))
    if (!read.success) return failure(422, 'Invalid', z.prettifyError(read.error))
    const { uid, revision, heldOn, meeting, minutes, noticedOn, vote, corrected, ...asked } = read.data.spec
    if (vote && isKeptInMeetings(asked.applies)) return failure(422, 'KeptInMeetings', 'What a meeting decides once is kept in Meetings, with its other decisions. The documents have only what is to be gone by from then on: tell a `setting`, or a `draft`.')
    const { adoption, handbook } = await inForce(site.tenant)
    const said = { ...asked, body: whose(handbook, asked.body), motion: { ...asked.motion, text: asWords(asked.motion.text) } }
    if (!canDecide(handbook, said.body)) return failure(422, 'NoSuchBody', `The documents in force have no such body: ${asked.body}.`)
    if (!adoption && said.applies.kind !== 'draft') return failure(422, 'NothingInForce', 'Nothing is in force yet that it could be a change to. The first documents are written, and adopted, in a draft of their own.')
    try {
      if (!vote) return json(await wouldChange(site, handbook, { heldOn: heldOn ?? dayOf(handbook.organization, new Date()), ...said }))
      const { decision, written } = await keep(site, uid!, revision!, { ...said, heldOn: heldOn!, meeting: meeting!, minutes: minutes!, ...(noticedOn ? { noticedOn } : {}), vote, ...(corrected ? { corrected } : {}) })
      return json(await decisionObject(site, await bringOn(site.tenant, decision)), written ? 201 : 200)
    } catch (error) {
      const refused = error instanceof Refused ? error.answer : error instanceof DraftError ? REFUSED[error.code] : undefined
      if (!refused) throw error
      return failure(...refused)
    }
  })

/** `POST /api/v1alpha1/decisions/{uid}/approval`: the minutes that have it were approved. Told again, the one with the highest revision counts, whichever comes last. */
export const takeApproval = (segment: unknown, request: Request, uid: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site, sent) => {
    let body: unknown
    try {
      body = JSON.parse(sent)
    } catch {
      return failure(422, 'Invalid', 'Send a DecisionApproval as JSON.')
    }
    const read = SentApproval.safeParse(body)
    if (!read.success) return failure(422, 'Invalid', z.prettifyError(read.error))
    const found = await findDecision(site.tenant, uid)
    if (!found) return NOT_TOLD()
    const { spec: approved } = read.data
    if (approved.meeting.startedAt <= found.spec.meeting.startedAt) return failure(422, 'Invalid', 'Minutes are approved at a later meeting than the one they are of.')
    // It can be tomorrow already where the meeting was.
    if (approved.heldOn > dayAfter(dayOf((await inForce(site.tenant)).handbook.organization, new Date()))) return failure(422, 'Invalid', 'That meeting is still to come.')
    const [kept] = await (await db())
      .update(decisions)
      .set({ approved })
      .where(and(eq(decisions.tenant, site.tenant), eq(decisions.uid, uid), sql`coalesce((${decisions.approved} ->> 'revision')::integer, 0) < ${approved.revision}`))
      .returning()
    // One that was held up on the way changes nothing.
    return json(await decisionObject(site, await bringOn(site.tenant, kept ?? (await findDecision(site.tenant, uid))!)))
  })

/** `GET /api/v1alpha1/decisions/{uid}`: one of them, as it stands now. */
export const readDecision = (segment: unknown, request: Request, uid: string): Promise<Response> =>
  answeringMeetings(segment, request, TOKEN_TYPE, async (site) => {
    const found = await findToRead(site, uid)
    return found ? json(await decisionObject(site, found)) : NOT_TOLD()
  })
