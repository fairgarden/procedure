import { and, desc, eq, inArray, isNull, lt, ne, notInArray, or, sql } from 'drizzle-orm'
import { MEETINGS } from './amendments.ts'
import { db, type Executor } from './db.ts'
import { isLater, latestFirst, type Applies, type DecisionSpec, type HeldOn } from './decision-spec.ts'
import { handbookAt, inForce, latestAdoption, writeCommit, writeFiles } from './documents.ts'
import {
  become,
  bringUpToDate,
  changeIn,
  changeOf,
  correctionOf,
  createDraft,
  decidedChange,
  decisionsOn,
  editDraft,
  findDraft,
  heldIn,
  nothingLeft,
  noticeOf,
  onWhatIsInForce,
  saysDecided,
  UNDERWAY,
  type Decision,
  type Draft,
  type Progress,
} from './drafts.ts'
import { MOST } from './forms/limits.ts'
import { committeeRef, type GroupRef } from './groups.ts'
import { touchedBy } from './handbook/changes.ts'
import { isOnTheSame, type Changed } from './handbook/correcting.ts'
import { beginningOf, dayOf } from './handbook/dates.ts'
import { filesOf } from './handbook/files.ts'
import type { DecidingPolicy, Handbook, Organization } from './handbook/model.ts'
import { isFixed } from './handbook/repository.ts'
import { isSet, settingIn, withSetting } from './handbook/settings.ts'
import { stillSays, type Still } from './handbook/still-says.ts'
import { tryOut } from './handbook/trial.ts'
import { byService } from './people.ts'
import { adoptions, decisions, drafts, votes } from './schema.ts'

/**
 * Decisions about one thing, each in its turn: quiet hours that are longer
 * from June, and as they are now again from September. The documents say
 * already what the second one makes of them, so there is no draft for it yet;
 * and it is not in force either, since the first is still to come. It waits,
 * and has its draft as soon as something is adopted that has the documents say
 * something else.
 *
 * Which comes first is by the days they are from. One that has no day, and
 * was decided at a later meeting than what is on its way, waits for that as
 * well: somebody may have meant that it stays as it is, whatever was decided
 * before. Nobody but a person can know that, so whoever adopts the earlier one
 * is told of what was decided since.
 *
 * What had its turn is settled: nothing that comes later takes it up again.
 */

/** This service, as whoever writes a draft for a decision. */
export const BY = byService(MEETINGS)

type Told = Pick<DecisionSpec, 'motion' | 'applies'>
type Setting = Extract<Applies, { kind: 'setting' }>

/** What a motion is called that nobody named: the start of its words, with no point after them, as no title has. */
const startOf = (text: string): string => {
  const words = text.split('\n')[0].trim().replace(/\.$/, '')
  if (words.length <= 80) return words
  return `${words.slice(0, 79).replace(/\s+\S*$/, '')}…`
}

/** What it goes by: its name, or that of what it is about, or else the start of its words. */
export const titleOf = ({ motion, applies }: Told): string =>
  applies.kind === 'purchase' || applies.kind === 'project' || applies.kind === 'event' ? applies.name : (motion.title ?? startOf(motion.text))

/** The documents with a value as it was decided: `unknown` where there is no such value, and `unfit` where it cannot be that. */
export const withValue = async (handbook: Handbook, { setting, value }: Setting): Promise<Handbook | 'unknown' | 'unfit'> => {
  const changed = await withSetting(handbook, setting, value, async (policy: DecidingPolicy, { organization }) => {
    const { evaluator } = await tryOut(policy, organization)
    return (facts) => evaluator.evaluate(policy.id, facts)
  })
  if (typeof changed === 'string') return changed
  // How the bylaws change is said twice, and either way.
  const after = structuredClone(handbook)
  changeIn(after, (documents) => become(documents, changed.handbook))
  return after
}

/** Who works on it, besides its author and the officers: whoever decided it, and the committees whose documents it changes. */
export const groupsFor = (body: string, before: Handbook, after: Handbook): GroupRef[] => [...new Set([...(body === 'membership' ? [] : [body as GroupRef]), ...touchedBy(before, after).committees.map(committeeRef)])]

/** Of the site, what an adoption takes: whoever comes second finds that what is in force has moved. */
export const oneAtATime = async (tx: Executor, tenant: string): Promise<void> => void (await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:adopt:${tenant}`}, 0))`))

const isAdopted = sql`${decisions.spec} -> 'vote' ->> 'adopted' = 'true'`

/** Those that have no draft and have yet to have their turn. */
const waitingIn = (executor: Executor, tenant: string): Promise<Decision[]> =>
  executor
    .select()
    .from(decisions)
    .where(and(eq(decisions.tenant, tenant), isNull(decisions.draft), lt(decisions.carried, decisions.revision), isAdopted))
    .orderBy(decisions.createdAt, decisions.uid)

/** Whether it has had its turn, where it has no draft: it was in force once nothing was to come before it. */
export const isSettled = ({ draft, carried, revision }: Pick<Decision, 'draft' | 'carried' | 'revision'>): boolean => draft === null && carried >= revision

/** What is still to come before a decision is in force that the documents say already: its own day, or a draft that has them say something else. */
export type Ahead = { on: string } | { draft: Pick<Draft, 'id' | 'title'> }

/** A draft that somebody can put into force. */
interface OnItsWay {
  draft: Draft
  /** The documents as they would be: with what was sent, and with what has been changed in it since, as far as that is another. */
  coming: Handbook[]
  /** The meeting that decided it, or voted on it, where one did. */
  held: HeldOn | undefined
  /** What it carries out. */
  uids: ReadonlySet<string>
}

/** Those that are in front of people, or were agreed to; and what a meeting decided, whoever still works on it. */
const onTheirWay = async (executor: Executor, tenant: string): Promise<OnItsWay[]> => {
  const underway = await executor
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), inArray(drafts.state, UNDERWAY), or(isNull(drafts.kind), notInArray(drafts.kind, ['repository', 'signatures']))))
    .orderBy(drafts.createdAt, drafts.id)
  const found: OnItsWay[] = []
  for (const draft of underway) {
    const decided = (await decisionsOn(executor, draft)).filter(({ spec }) => spec.vote.adopted)
    if ((draft.state === 'open' && decided.length === 0) || (!draft.working && (draft.head === null || draft.head === draft.base))) continue
    const [vote] = decided.length > 0 || !draft.head ? [] : await executor.select().from(votes).where(and(eq(votes.tenant, tenant), eq(votes.draft, draft.id), eq(votes.commit, draft.head)))
    const drafted = draft.state === 'review' && draft.working ? [draft, { ...draft, state: 'open' as const }] : [draft]
    const coming: Handbook[] = []
    for (const one of drafted) coming.push((await onWhatIsInForce(one, executor)).merged)
    found.push({ draft, coming, held: decided[0]?.spec ?? vote, uids: new Set(decided.map(({ uid }) => uid)) })
  }
  return found
}

/** What later took the place of a decision that was in force: when that was adopted, and what its draft was called. */
export interface Replaced {
  since: Date
  title: string
  /** Only a part of what was decided says something else by now, and the rest is in force. */
  partly?: true
}

/**
 * What took the place of what was decided, where the documents have said it and
 * don’t any more, or not all of it: since when that is as it is now. `never`
 * where they never have since it was told: whatever is said of it then, it is
 * not in force. Nothing where they say all of it, whatever else was written in
 * the same policy since.
 */
export const replacedIn = async (tenant: string, decision: Decision): Promise<Replaced | 'never' | undefined> => {
  const database = await db()
  const saying = await sayingOf(database, decision)
  const versions = await database
    .select({ commit: adoptions.commit, adoptedAt: adoptions.adoptedAt, draft: adoptions.draft, title: drafts.title })
    .from(adoptions)
    .innerJoin(drafts, and(eq(drafts.tenant, adoptions.tenant), eq(drafts.id, adoptions.draft)))
    .where(eq(adoptions.tenant, tenant))
    .orderBy(desc(adoptions.number))
  let [now, next]: [Still | undefined, Replaced | undefined] = [undefined, undefined]
  for (const { commit, adoptedAt, draft, title } of versions) {
    const still = saying(await handbookAt(database, tenant, commit))
    // As its own draft was adopted, it was in force, and nothing had taken any of it yet.
    if (still === 'all' || (draft === decision.draft && draft !== null)) return next
    now ??= still
    // Something took the rest of it, or another part, before that: what it is now, it is since the last of them.
    if (next && still !== now) return next
    next = { since: adoptedAt, title, ...(now === 'part' ? { partly: true } : {}) }
    // Whatever was in force before it was told is none of its doing.
    if (adoptedAt < decision.createdAt) break
  }
  return versions.length === 0 ? undefined : 'never'
}

/** What a decision made of the documents: with what minutes put right of it since, from first to last. Nothing, where that is not known. */
const madeBy = async (executor: Executor, { tenant, commit, draft, was }: Decision): Promise<Changed[]> =>
  (
    await Promise.all(
      [...was, { commit, draft }].map(async (telling) => {
        const decided = await decidedChange(executor, tenant, telling.commit)
        // Where the words were left to somebody to write, it is what they wrote.
        return decided ?? (telling.draft === null ? undefined : await changeOf({ tenant, id: telling.draft }, executor))
      })
    )
  ).flatMap((change) => change ?? [])

/** How much of what was decided some documents say: a value, or each thing that it changed. All of it, where nobody knows what that was. */
const sayingOf = async (executor: Executor, decision: Decision): Promise<(documents: Handbook) => Still> => {
  const { tenant, commit, spec } = decision
  const { applies } = spec
  if (applies.kind === 'setting') {
    const then = commit === null ? undefined : await handbookAt(executor, tenant, commit)
    return (documents) => (isSet(documents, applies.setting, applies.value, then) ? 'all' : 'none')
  }
  const made = await madeBy(executor, decision)
  return (documents) => (made.length === 0 ? 'all' : stillSays(made, documents))
}

/** Whether these documents say all of what was decided. */
const says = async (executor: Executor, documents: Handbook, decision: Decision): Promise<boolean> => (await sayingOf(executor, decision))(documents) === 'all'

/** Whether what is on its way comes before this, by the days they are from: see above. */
const isBefore = ({ draft: { effectiveOn }, held = { heldOn: '' } }: OnItsWay, decision: DecisionSpec): boolean => {
  const { effectiveOn: on, heldOn } = decision
  if (!on && isLater(decision, held)) return true
  const [its, own] = [effectiveOn && effectiveOn > held.heldOn ? effectiveOn : held.heldOn, on && on > heldOn ? on : heldOn]
  return its < own || (its === own && !isLater(held, decision))
}

/** Since when the documents have said what nothing was done for: from its day, since it was told, or since something else had them say it, whichever was last. `by` is the version that says it, where that is not what is in force now. */
export const saidSince = async (tenant: string, decision: Decision, by?: string | null): Promise<Date> => {
  const { createdAt: told, spec } = decision
  const database = await db()
  const versions = await database.select().from(adoptions).where(eq(adoptions.tenant, tenant)).orderBy(desc(adoptions.number))
  const saying = await sayingOf(database, decision)
  let since = told
  for (const { commit, adoptedAt } of versions.slice(Math.max(0, versions.findIndex(({ commit }) => commit === by)))) {
    if (saying(await handbookAt(database, tenant, commit)) !== 'all') break
    since = adoptedAt > told ? adoptedAt : told
    if (adoptedAt <= told) break
  }
  return latestOf(since, spec, (await inForce(tenant)).handbook)
}

/** The day that was decided, where it is after that moment. */
export const latestOf = (since: Date, { effectiveOn: on }: Pick<DecisionSpec, 'effectiveOn'>, { organization }: Pick<Handbook, 'organization'>): Date => {
  const from = on === undefined ? since : beginningOf(organization, on)
  return from > since ? from : since
}

/** What decisions that the documents say already wait for, as they are asked about one after the other. */
const turnsIn = (executor: Executor, tenant: string, organization: Pick<Organization, 'timeZone'>) => {
  const today = dayOf(organization, new Date())
  let underway: Promise<OnItsWay[]> | undefined
  return async (decision: Decision): Promise<Ahead | undefined> => {
    const { effectiveOn: on } = decision.spec
    if (on && on > today) return { on }
    const before = (await (underway ??= onTheirWay(executor, tenant))).filter((way) => !way.uids.has(decision.uid) && isBefore(way, decision.spec))
    if (before.length === 0) return undefined
    const saying = await sayingOf(executor, decision)
    const first = before.find(({ coming }) => coming.some((documents) => saying(documents) !== 'all'))
    if (first) return { draft: first.draft }
    return undefined
  }
}

/** What is still to come before one is in force that the documents say already; or before the first of those that a draft with nothing left in it carries out. */
export const comingBefore = async (tenant: string, decided: readonly Decision[], executor?: Executor): Promise<Ahead | undefined> => {
  const database = executor ?? (await db())
  const { organization } = await handbookAt(database, tenant, (await latestAdoption(database, tenant))?.commit ?? null)
  const comingTo = turnsIn(database, tenant, organization)
  for (const decision of decided) {
    const coming = decision.spec.vote.adopted ? await comingTo(decision) : undefined
    if (coming) return coming
  }
  return undefined
}

/**
 * Settle those whose turn it is, before anything new is on its way or in
 * force: the documents say what they decided, their day has come, and nothing
 * is to come before them. A draft with nothing left in it for that is brought
 * up to date, and is over where this service wrote it: otherwise it would
 * change something again as soon as somebody adopts the next one.
 */
export const settle = async (tx: Executor, tenant: string): Promise<void> => {
  const latest = await latestAdoption(tx, tenant)
  if (!latest) return
  const waiting = await waitingIn(tx, tenant)
  const behind = await tx
    .selectDistinctOn([drafts.id], { draft: drafts })
    .from(drafts)
    .innerJoin(decisions, and(eq(decisions.tenant, drafts.tenant), eq(decisions.draft, drafts.id), isAdopted))
    .where(and(eq(drafts.tenant, tenant), inArray(drafts.state, ['open', 'review']), isNull(drafts.working), ne(drafts.base, latest.commit), ne(drafts.head, drafts.base)))
  if (waiting.length + behind.length === 0) return
  const current = await handbookAt(tx, tenant, latest.commit)
  const comingTo = turnsIn(tx, tenant, current.organization)

  const settled = async (decision: Decision): Promise<boolean> => {
    if (decision.was.length > 0) return (await correctionOf(tx, decision))?.met !== false
    return (await says(tx, current, decision)) && !(await comingTo(decision))
  }
  for (const decision of waiting) {
    if (!(await settled(decision))) continue
    const { uid, revision, was, spec } = decision
    // By a name that its policy has lost since, its value is found only in the documents from before that.
    const isNamed = spec.applies.kind !== 'setting' || settingIn(current, spec.applies.setting) !== undefined
    await tx
      .update(decisions)
      // From the documents as they are with it in force: that is what puts it right starts from.
      .set({ carried: revision, ...(was.length > 0 || !isNamed ? {} : { commit: latest.commit }) })
      .where(and(eq(decisions.tenant, tenant), eq(decisions.uid, uid), eq(decisions.revision, revision), isNull(decisions.draft)))
  }
  for (const { draft } of behind) {
    const nothing = await nothingLeft(draft, tx)
    if (nothing?.how !== 'said' || nothing.settled) continue
    const decided = (await decisionsOn(tx, draft)).filter(({ spec }) => spec.vote.adopted)
    const held = await heldIn(tx, decided, { before: current, after: current })
    if (decided.length === 0 || !held.every((one) => saysDecided(nothing, one.held))) continue
    let coming: Ahead | undefined
    for (const decision of decided) coming ??= await comingTo(decision)
    if (!coming) await bringUpToDate(tx, draft, BY, latest, draft.author === BY ? 'closed' : 'open')
  }
}

/** The same by itself, one at a time with whatever is adopted. */
export const settleNow = async (tenant: string): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    await oneAtATime(tx, tenant)
    await settle(tx, tenant)
  })
}

/** Whether nobody here changes this value any more: the repository has it by now, or another organization. */
export const isKeptElsewhere = (handbook: Handbook, { applies }: Pick<DecisionSpec, 'applies'>): boolean => applies.kind === 'setting' && isFixed(handbook, { kind: 'policies', id: applies.setting.split('/')[0] })

type Due = Decision & { spec: DecisionSpec & { applies: Setting } }
const isOfValue = (decision: Decision): decision is Due => decision.spec.applies.kind === 'setting'

/** Those that are still to have their turn, that these documents don’t say, and that have no draft yet. */
export const dueIn = async (executor: Executor, tenant: string, documents: Handbook): Promise<Due[]> => {
  const due: Due[] = []
  for (const decision of await waitingIn(executor, tenant)) {
    if (decision.was.length > 0 || !isOfValue(decision) || isKeptElsewhere(documents, decision.spec) || (await says(executor, documents, decision))) continue
    due.push(decision)
  }
  return due
}

/**
 * Begin a draft for each decision that these documents don’t say any more:
 * with its value and its day, as if it had been told now. Inside of what
 * puts them into force, so there is one for each, and none is lost. Where they
 * have nothing by that name any more, somebody writes what was decided. How
 * many there are: `carryBegun` puts them in front of people.
 */
export const begin = async (tx: Executor, tenant: string, after: Handbook): Promise<number> => {
  const due = await dueIn(tx, tenant, after)
  for (const { uid, revision, spec } of due) {
    const would = await withValue(after, spec.applies)
    const words = typeof would === 'string' ? undefined : would
    const title = titleOf(spec).slice(0, MOST.title)
    const { id, base } = await createDraft(tenant, BY, { title, groups: groupsFor(spec.body, after, words ?? after), effectiveOn: spec.effectiveOn }, tx)
    if (words) await editDraft(tenant, id, BY, (handbook) => become(handbook, words), undefined, tx)
    // As they decided it: what the draft comes to say is held to this.
    const decided = words && (await writeCommit(tx, tenant, { tree: await writeFiles(tx, tenant, filesOf(words)), parents: base === null ? [] : [base], author: BY, message: title, bundle: null }))
    await tx
      .update(decisions)
      .set({ draft: id, version: null, commit: decided?.id ?? null, updatedAt: new Date() })
      .where(and(eq(decisions.tenant, tenant), eq(decisions.uid, uid), eq(decisions.revision, revision)))
  }
  return due.length
}

/** What can have taken its place: since it was decided `later`; or before that, but it is from a later `day`. */
export type Since = Decision & { by: 'later' | 'day' }

/**
 * What was decided about the same thing since a draft was: the first of them
 * first. So is what was decided before it, where that is from a later day and
 * is in force by now: both are what the members decided, and which of the two
 * they meant to last, no program can tell.
 */
export const decidedSince = async ({ draft, current, merged, decisions: carried, vote }: Pick<Progress, 'draft' | 'current' | 'merged' | 'decisions' | 'vote'>): Promise<Since[]> => {
  const database = await db()
  const { tenant } = draft
  const notice = noticeOf(draft)
  // The last meeting that it was before, which can be the one that put it right; or, where none was asked, the day everybody was sent it.
  const [last] = carried.map(({ spec }): HeldOn => spec.corrected ?? spec).toSorted(latestFirst)
  const since = last ?? vote ?? (notice ? { heldOn: dayOf(current.organization, notice) } : undefined)
  if (since === undefined) return []
  // Minutes put right what was decided then, whatever has taken its place by now.
  const [first = since] = carried.map(({ spec }): HeldOn => spec).toSorted(latestFirst)
  const from = [first.heldOn, draft.effectiveOn ?? ''].toSorted().at(-1)!
  const others = await database
    .select()
    .from(decisions)
    .where(and(eq(decisions.tenant, tenant), isAdopted))
    .orderBy(desc(decisions.createdAt))
  const found: Since[] = []
  for (const decision of others.toSorted((one, other) => latestFirst(other.spec, one.spec))) {
    const { uid, spec, draft: id, commit } = decision
    const by = isLater(spec, first) ? 'later' : spec.effectiveOn !== undefined && spec.effectiveOn > from ? 'day' : undefined
    if (!by || carried.some((one) => one.uid === uid) || id === draft.id) continue
    // One that was given up counts for nothing any more, unless that was for having nothing left to do.
    const its = id === null ? undefined : await findDraft(tenant, id)
    const isGivenUp = its?.state === 'closed' && !(await nothingLeft(its))
    // Being put right, it is in force as it was before that; and so it is where what would have put it right was given up.
    const isDone = !isGivenUp && (its ? isOver(its) : isSettled(decision))
    const was = decision.was.at(-1)
    const had: Decision | undefined = isDone ? decision : was && { ...decision, ...was, was: decision.was.slice(0, -1) }
    const saying = had && (await sayingOf(database, had))
    if (had && saying && saying(current) !== 'none') {
      const { applies } = had.spec
      if (applies.kind === 'setting') {
        if (saying(merged) !== 'all') found.push({ ...had, by })
      } else if ((await madeBy(database, had)).some((change) => isOnTheSame({ before: current, after: merged }, change))) found.push({ ...had, by })
      continue
    }
    // What was still to come when the last meeting said this has its own turn after it.
    if (isGivenUp || by !== 'later' || !isLater(spec, since)) continue
    const { applies } = spec
    const [now, then] = applies.kind === 'setting' ? [current, merged].map((documents) => settingIn(documents, applies.setting)?.value) : []
    if (now !== undefined && then !== undefined) {
      if (now !== then) found.push({ ...decision, by })
      continue
    }
    const change = its?.state === 'adopted' ? await changeOf(its) : await decidedChange(database, tenant, commit)
    if (change && isOnTheSame({ before: current, after: merged }, change)) found.push({ ...decision, by })
  }
  return found
}

const isOver = ({ state }: Draft): boolean => state === 'adopted' || state === 'closed'
