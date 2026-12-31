import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, exists, gte, inArray, isNotNull, isNull, ne, or, sql, getTableColumns } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { keepBundle } from './bundles.ts'
import { isPreview } from './config.ts'
import { db, type Executor } from './db.ts'
import { isSameMeeting, isSameSetting, latestFirst, type DecisionSpec, type DecisionVote, type Meeting } from './decision-spec.ts'
import { blankUnder, draftId, findCommit, handbookAt, latestAdoption, readTree, writeCommit, writeFiles, writtenOn, type Adoption, type Commit } from './documents.ts'
import { goesAgainst, type DecidedOn } from './handbook/against.ts'
import { amendingBetween } from './handbook/amended.ts'
import { canChangeAtMeeting } from './handbook/amending.ts'
import { adoptedBy, correctedNeed, countsFromTelling, whatItTakes, type Adopted, type Need, type Takes, type Vote } from './handbook/approval.ts'
import { changesBetween, touchedBy, type Touched } from './handbook/changes.ts'
import { signedOnto } from './handbook/agreed.ts'
import { bindingsIn, signedAsIn } from './handbook/bindings.ts'
import { check, type Checked, type Report } from './handbook/checks.ts'
import { mergeAnswered } from './handbook/answered-together.ts'
import { beyond, heldTo, withDecided, type Changed, type Correcting, type Held } from './handbook/correcting.ts'
import { beginningOf, dayOf } from './handbook/dates.ts'
import { canonical, changedFiles, digestOf, filesOf, filesToldOf, handbookOf, sameTree, treeOf, type ChangeKind, type FileChange, type Files, type Tree } from './handbook/files.ts'
import { linesIn } from './handbook/line-ends.ts'
import { committeesNow, keepListed } from './handbook/committee-list.ts'
import { keepInStep, stepOf } from './handbook/in-step.ts'
import { retitled } from './handbook/checklist.ts'
import type { Conflict, Side } from './handbook/merge.ts'
import { emptyHandbook, type Handbook, type Organization } from './handbook/model.ts'
import { asInRepository, changedInRepository, goesToRepository } from './handbook/repository.ts'
import type { GroupRef } from './groups.ts'
import { dropNotice, isStuck, waitingNotice, writeNotice, type NoticeRow } from './notices.ts'
import { bodiesOn, rosterOf, serviceBehind, standingOf, worksOn, type Standing } from './people.ts'
import { adoptions, checkRuns, commits, decisions, drafts, pulls, reviews, votes, type Draft, type DraftKind, type DraftState, type CameAfter, type TakenBack, type Telling, type Verdict } from './schema.ts'
import { tellApprovers, tellOfficers, tellSigners, tellWriters } from './telling.ts'
import { askedAbout, asRow, besideTold, isTold, ofMeeting, replacedBy, takenBackOf, toldOn, toldThatDay, votesIn, withTold, withWritten, type RecordedVote } from './votes.ts'

/**
 * How the documents change, the way a team using git would have it, in words
 * that need no git:
 *
 * - A **draft** is a branch off the version in force. What is typed into it is
 *   kept as it goes (`working`), and changes nothing for anybody else.
 * - **Saving a version** is a commit. The policies in it are compiled and every
 *   example run first, and one that does not hold is not saved.
 * - The **checks** are the CI: the same, and more, on the draft as it would be
 *   on top of what is in force now, whatever has been adopted meanwhile.
 * - **Reviews** and **votes** are of one saved version. A later one starts over.
 * - **Adopting** is the merge: the next version in force, with the compiled
 *   policy the checks passed.
 */

export { inForce, versionOf, type Adoption, type Commit, type InForce } from './documents.ts'
export type { Draft } from './schema.ts'
export type CheckRun = typeof checkRuns.$inferSelect
export type Review = typeof reviews.$inferSelect
export { askedAbout, besideTold, isTold, takenBackOf, toldOn, type RecordedVote } from './votes.ts'
/** What a meeting decided, and which draft carries it out: see `meeting-decisions.ts`. */
export type Decision = typeof decisions.$inferSelect

/** Something that cannot be done as things stand, by a code the page has words for. */
export class DraftError extends Error {
  readonly code: DraftErrorCode
  /** What the checks said, when that is why. */
  readonly report?: Report

  constructor(code: DraftErrorCode, report?: Report) {
    super(`The draft cannot do that: ${code}`)
    this.name = 'DraftError'
    this.code = code
    this.report = report
  }
}

export type DraftErrorCode =
  | 'not_found'
  | 'not_allowed'
  | 'finished'
  | 'changed_meanwhile'
  | 'nothing_changed'
  | 'unsaved'
  | 'checks_failed'
  | 'conflicts'
  | 'not_in_review'
  | 'vote_told'
  | 'vote_that_day'
  | 'vote_taken_back'
  | 'another_vote'
  | 'as_sent'
  | 'in_review'
  | 'needs_not_met'
  | 'in_repository'
  | 'on_its_way'
  | 'unknown_key'
  | 'signs_there'
  | 'told_when'

/** The version a draft became, once it was adopted. */
export const adoptionOfDraft = async (tenant: string, draft: string): Promise<Adoption | undefined> => {
  const [found] = await (await db()).select().from(adoptions).where(and(eq(adoptions.tenant, tenant), eq(adoptions.draft, draft)))
  return found
}

/** How many versions there have been. */
export const adoptionCount = async (tenant: string): Promise<number> => (await latestAdoption(await db(), tenant))?.number ?? 0

/** The versions there have been, the latest first, each with its draft's title and how many things it changed from the one before. */
export const adoptionsOf = async (tenant: string, { limit, offset = 0 }: { limit: number; offset?: number }): Promise<(Adoption & { title: string; changed: Record<ChangeKind, number> })[]> => {
  const rows = await (await db())
    .select({ adoption: adoptions, title: drafts.title, tree: commits.tree })
    .from(adoptions)
    .innerJoin(drafts, and(eq(drafts.tenant, adoptions.tenant), eq(drafts.id, adoptions.draft)))
    .innerJoin(commits, and(eq(commits.tenant, adoptions.tenant), eq(commits.id, adoptions.commit)))
    .where(eq(adoptions.tenant, tenant))
    .orderBy(desc(adoptions.number))
    // And the one before the last of them, which is what that one changed.
    .limit(limit + 1)
    .offset(offset)
  return rows.slice(0, limit).map(({ adoption, title, tree }, index) => {
    const changed = { added: 0, changed: 0, removed: 0 }
    // By the digests of what is in each: nothing has to be read to know.
    for (const { change } of filesToldOf(rows[index + 1]?.tree ?? {}, tree)) changed[change] += 1
    return { ...adoption, title, changed }
  })
}

/*
 * Drafts.
 */

export const createDraft = async (
  tenant: string,
  author: string,
  { title, summary, groups = [], kind, via, from, effectiveOn = null }: { title: string; summary?: string | null; groups?: GroupRef[]; kind?: DraftKind; via?: Draft['via']; /** The version it starts from, where that is not the one in force now: what has been adopted since is brought into it. */ from?: string; effectiveOn?: string | null },
  executor?: Executor
): Promise<Draft> => {
  const database = executor ?? (await db())
  if (serviceBehind(author) === undefined && !(await standingOf(tenant, author, database)).drafts) throw new DraftError('not_allowed')
  const base = from ?? (await latestAdoption(database, tenant))?.commit ?? null
  const [draft] = await database
    .insert(drafts)
    .values({ tenant, id: draftId(), title, summary: summary ?? null, author, groups, head: base, base, effectiveOn, ...(kind ? { kind } : {}), ...(via ? { via } : {}) })
    .returning()
  return draft
}

export const UNDERWAY: DraftState[] = ['open', 'review', 'approved']
export const OVER: DraftState[] = ['adopted', 'closed']

// A version that came with a deployment is on the page of versions, and was never anybody's draft.
const somebodysDrafts = (tenant: string, states: DraftState[]) => and(eq(drafts.tenant, tenant), inArray(drafts.state, states), or(isNull(drafts.kind), ne(drafts.kind, 'repository')))

/** The day a draft in review was to take effect, where that has come: somebody has to put it into force, and it is over other things for whoever can. */
export const dayCame = ({ state, effectiveOn: on }: Pick<Draft, 'state' | 'effectiveOn'>, organization: Pick<Organization, 'timeZone'>, now = new Date()): { on: string; today: boolean } | undefined => {
  const today = dayOf(organization, now)
  return state === 'review' && on !== null && on <= today ? { on, today: on === today } : undefined
}

/** The last changed first; and, where it says which day it is, those in review whose day has come before all others: see `dayCame`. */
export const draftsOf = async (tenant: string, states: DraftState[] = UNDERWAY, { limit, offset = 0, today }: { limit?: number; offset?: number; today?: string } = {}): Promise<Draft[]> => {
  const itsDay = sql`case when ${drafts.state} = 'review' and ${drafts.effectiveOn} <= ${today ?? null}::date then ${drafts.effectiveOn} end`
  // By their ids too: two changed at once are never on both pages, or on neither.
  const found = (await db()).select().from(drafts).where(somebodysDrafts(tenant, states)).orderBy(asc(itsDay), desc(drafts.updatedAt), drafts.id)
  return limit === undefined ? found : found.limit(limit).offset(offset)
}

export const draftCount = async (tenant: string, states: DraftState[] = UNDERWAY): Promise<number> => (await db()).$count(drafts, somebodysDrafts(tenant, states))

export const findDraft = async (tenant: string, id: string, executor?: Executor): Promise<Draft | undefined> => {
  const [draft] = await (executor ?? (await db())).select().from(drafts).where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  return draft
}

/**
 * What the drafts underway change, by the file of the documents: what each
 * has there is not what it started from. Read from their lists of files
 * alone, and none of what is in them.
 */
export const changesUnderway = async (tenant: string): Promise<Map<string, Draft[]>> => {
  const database = await db()
  const [underway, latest] = [await draftsOf(tenant), (await latestAdoption(database, tenant))?.commit ?? null]
  const saved = [...new Set([latest, ...underway.flatMap(({ head, base, working }) => [working ? null : head, base])].filter((id) => id !== null))]
  const found = saved.length > 0 ? await database.select({ id: commits.id, tree: commits.tree }).from(commits).where(and(eq(commits.tenant, tenant), inArray(commits.id, saved))) : []
  const trees = new Map(found.map(({ id, tree }) => [id, tree]))
  const at = (id: string | null) => (id === null ? undefined : trees.get(id)) ?? {}
  const inForce = at(latest)
  const changing = new Map<string, Draft[]>()
  for (const draft of underway) {
    const [now, before] = [draft.working ?? at(draft.head), at(draft.base)]
    for (const path of new Set([...Object.keys(now), ...Object.keys(before)])) {
      // Not what it started from, and not what is in force either: a first draft that another overtook started from nothing, and has much that was adopted since word for word.
      if (now[path] !== before[path] && now[path] !== inForce[path]) changing.set(path, [...(changing.get(path) ?? []), draft])
    }
  }
  return changing
}

/** The drafts underway that change one file. */
export const draftsChanging = async (tenant: string, path: string): Promise<Draft[]> => (await changesUnderway(tenant)).get(path) ?? []

/**
 * A draft of somebody's own, called `title`, that nothing has been done to:
 * the one a button made the last time they pressed it, for the next press to
 * go on in. It may have been started before what is in force now was: see
 * `catchUp`, which costs one with nothing of its own nothing.
 */
export const untouchedDraft = async (tenant: string, author: string, title: string): Promise<Draft | undefined> => {
  const asStarted = or(eq(drafts.head, drafts.base), and(isNull(drafts.head), isNull(drafts.base)))
  const [draft] = await (await db())
    .select()
    .from(drafts)
    .where(and(somebodysDrafts(tenant, ['open']), eq(drafts.author, author), eq(drafts.title, title), isNull(drafts.working), asStarted))
    .orderBy(desc(drafts.updatedAt))
    .limit(1)
  return draft
}

/** Why nothing more is done to one: it is over, or agreed to and on its way through the repository. */
export const finishedAs = ({ state }: Pick<Draft, 'state'>) => new DraftError(state === 'approved' ? 'on_its_way' : 'finished')

/** Whether nobody works on it any more: it is in force, given up, or agreed to and on its way through the repository. */
export const isFinished = ({ state }: Pick<Draft, 'state'>) => state === 'adopted' || state === 'closed' || state === 'approved'

/** The draft's documents as they are being worked on. */
export const draftHandbook = async (draft: Draft, executor?: Executor): Promise<Handbook> => {
  const database = executor ?? (await db())
  return draft.working ? readTree(database, draft.tenant, draft.working) : handbookAt(database, draft.tenant, draft.head)
}

/** The documents in force that the draft started from, or last caught up with: what it changes. */
export const baseHandbook = async (draft: Draft, executor?: Executor): Promise<Handbook> =>
  draft.base === null ? blankUnder(await draftHandbook(draft, executor)) : handbookAt(executor ?? (await db()), draft.tenant, draft.base)

/** The draft's documents as last saved. */
export const savedHandbook = async (draft: Draft, executor?: Executor): Promise<Handbook> => handbookAt(executor ?? (await db()), draft.tenant, draft.head)

/** One version of a draft somebody saved: what is in it is read only when it is opened. */
export type Saved = Omit<Commit, 'tree' | 'bundle'>
const MOST_SAVED = 200

/** The versions saved in a draft, the latest first, as far back as the version in force it started from. */
export const historyOf = async ({ tenant, head }: Pick<Draft, 'tenant' | 'head'>, executor?: Executor): Promise<Saved[]> => {
  if (!head) return []
  const database = executor ?? (await db())
  // The first parent is always the draft's own; a second is what it caught up with.
  const mine = sql`(
    with recursive line as (
      select c.id, c.parents, 1 as step from ${commits} c where c.tenant = ${tenant} and c.id = ${head}
        and not exists (select 1 from ${adoptions} a where a.tenant = c.tenant and a.commit = c.id)
      union all
      select c.id, c.parents, line.step + 1 from line join ${commits} c on c.tenant = ${tenant} and c.id = line.parents ->> 0
        where line.step < ${MOST_SAVED} and not exists (select 1 from ${adoptions} a where a.tenant = c.tenant and a.commit = c.id)
    ) select id, step from line
  ) as line`
  const { tree: _tree, bundle: _bundle, ...columns } = getTableColumns(commits)
  return database
    .select(columns)
    .from(commits)
    .innerJoin(mine, sql`line.id = ${commits.id}`)
    .where(eq(commits.tenant, tenant))
    .orderBy(sql`line.step`)
}

/** Lock a draft, so two edits to it are one after the other, and refuse one that is over. */
export const lockedDraft = async (executor: Executor, tenant: string, id: string, { approved = false }: { /** One that is on its way through the repository will do as well. */ approved?: boolean } = {}): Promise<Draft> => {
  const [draft] = await executor
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    .for('update')
  if (!draft) throw new DraftError('not_found')
  if (isFinished(draft) && !(approved && draft.state === 'approved')) throw finishedAs(draft)
  return draft
}

/** The same of one in any state, for whoever tells something of it that is so whatever has become of it. */
const heldDraft = async (tx: Executor, tenant: string, id: string): Promise<Draft> => {
  const [draft] = await tx
    .select()
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    .for('update')
  if (!draft) throw new DraftError('not_found')
  return draft
}

/** Refuse whoever does not work on it: see `worksOn`. Asked inside the lock, so who is in which group is as of now. */
const mayWorkOn = async (executor: Executor, draft: Draft, sub: string): Promise<Standing> => {
  const standing = await standingOf(draft.tenant, sub, executor)
  if (!worksOn(standing, draft)) throw new DraftError('not_allowed')
  return standing
}

/**
 * A file that a form gave back with other ends of lines and nothing else is as
 * it was: before they were made alike, what was typed in a box was kept as the
 * browser sent it. Saved again, nobody has changed a word of it, and nobody is
 * asked to agree to it.
 */
const asItWas = (had: Readonly<Record<string, string>>, files: Files): Files =>
  Object.fromEntries(
    Object.entries(files).map(([path, content]) => {
      // As it is written in JSON, which is how a string that has any of them shows.
      const was = had[path]?.includes('\\r') ? (JSON.parse(had[path]) as unknown) : undefined
      return [path, was !== undefined && canonical(linesIn(was)) === canonical(linesIn(content)) ? was : content]
    })
  )

/**
 * Change the documents, and what has to be said twice with it: how the bylaws
 * change, of which whichever was changed, the other says the same; and the
 * lists of committees.
 */
export const changeIn = <T>(handbook: Handbook, change: (handbook: Handbook) => T): T => {
  const [before, committees] = [stepOf(handbook), committeesNow(handbook)]
  const result = change(handbook)
  keepInStep(handbook, before)
  keepListed(handbook, committees)
  return result
}

/** Changes `handbook` into the other, all of it. */
export const become = (handbook: Handbook, other: Handbook): void => {
  const files = handbook as unknown as Record<string, unknown>
  for (const key of Object.keys(files)) delete files[key]
  Object.assign(files, structuredClone(other))
}

/**
 * Change a draft's documents. `seen` says which file the change was made to
 * and how it was then: somebody else's change to the same one is not written
 * over. A form that is of more than one file, or of less, says what `of` them.
 */
export const editDraft = async <T>(
  tenant: string,
  id: string,
  by: string,
  change: (handbook: Handbook) => T,
  seen?: { path: string; digest: string } | { of: (handbook: Handbook) => unknown; digest: string },
  executor?: Executor
): Promise<T> => {
  return (executor ?? (await db())).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await mayWorkOn(tx, draft, by)
    const saved = (await findCommit(tx, tenant, draft.head))?.tree
    const handbook = draft.working ? await readTree(tx, tenant, draft.working) : await handbookAt(tx, tenant, draft.head)
    if (seen) {
      const now = 'of' in seen ? seen.of(handbook) : filesOf(handbook)[seen.path]
      if (now === undefined || digestOf(now) !== seen.digest) throw new DraftError('changed_meanwhile')
    }
    const had = Object.fromEntries(Object.entries(filesOf(handbook)).map(([path, content]) => [path, canonical(content)]))
    const result = changeIn(handbook, change)
    // Whatever asked for it: what the repository has is changed there.
    if (!handbook.repository?.changeable && changedInRepository(handbook).length > 0) throw new DraftError('in_repository')
    // Read back as it will be: what does not fit the model is refused here rather than kept.
    // Nor is anything signed in a draft, by whoever writes it or an agent: see `signatures.ts`.
    const kept = bindingsIn(handbook).some(({ binds }) => binds.signings) ? signedAsIn(handbook, await writtenOn(tx, tenant, draft.base, handbook)) : handbook
    const tree = await writeFiles(tx, tenant, asItWas(had, filesOf(handbookOf(filesOf(kept)))))
    const unchanged = sameTree(tree, saved ?? treeOf(filesOf(emptyHandbook())))
    // A title the checklist gave follows what the draft checks off of it.
    const title = draft.kind === 'checklist' ? retitled(draft.title, handbook, await writtenOn(tx, tenant, draft.base, handbook)) : draft.title
    await tx
      .update(drafts)
      .set({
        working: unchanged ? null : tree,
        editors: unchanged ? [] : [...new Set([...draft.editors, by])],
        ...(title !== draft.title ? { title } : {}),
        // Signatures and nothing else until now: what is written in it is not to be left behind with them. See `onto`.
        ...(draft.kind === 'signatures' && !unchanged ? { kind: null } : {}),
        updatedAt: sql`now()`,
      })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    return result
  })
}

/** From when it counts is a part of what is agreed to: with another day, whatever was said and voted of it starts over, and so does the notice of it. */
const startOver = async (tx: Executor, { tenant, id, head }: Draft): Promise<Partial<typeof drafts.$inferInsert>> => {
  if (head) {
    await tx.delete(votes).where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, head)))
    await tx.delete(reviews).where(and(eq(reviews.tenant, tenant), eq(reviews.draft, id), eq(reviews.commit, head)))
  }
  await dropNotice(tx, { tenant, id })
  return { announcedCommit: null, announcedAt: null, scopeBy: null, toldBy: null, unreached: null }
}

/**
 * Have it take effect on the day that a meeting decided. In review already, it
 * is taken out of that, for somebody to send it again with that day: nobody
 * agreed to it on another.
 */
export const setDay = async (tenant: string, id: string, by: string, on: string | null, executor: Executor): Promise<void> => {
  const draft = await lockedDraft(executor, tenant, id)
  await mayWorkOn(executor, draft, by)
  if (draft.effectiveOn === on) return
  await executor
    .update(drafts)
    .set({ effectiveOn: on, ...(await startOver(executor, draft)), ...(draft.state === 'review' ? { state: 'open', reviewAt: null } : {}), updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
}

/**
 * What it is about, who works on it, and from when it counts. That last stands
 * while the draft is in review: see `startOver`.
 */
export const describeDraft = async (
  tenant: string,
  id: string,
  by: string,
  { title, summary, groups, effectiveOn }: { title: string; summary: string | null; groups: GroupRef[]; effectiveOn?: string | null }
): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await mayWorkOn(tx, draft, by)
    const on = effectiveOn === undefined ? draft.effectiveOn : effectiveOn
    const moved = on !== draft.effectiveOn
    if (moved && draft.state === 'review') throw new DraftError('in_review')
    await tx
      .update(drafts)
      .set({
        title,
        summary,
        groups,
        effectiveOn: on,
        ...(moved ? await startOver(tx, draft) : {}),
        // Named by somebody now, and theirs from here on: it no longer follows the checklist.
        ...(draft.kind === 'checklist' && title !== draft.title ? { kind: null } : {}),
        updatedAt: sql`now()`,
      })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/**
 * Put a version in front of the members: their notice of it starts now, unless
 * they have had it since before; or, for one they vote on, once every one of
 * them was sent an email about it: see `notices.ts`. One they had yet to be
 * told of was never in front of them. But where some of them may have that by
 * now, this one waits as if it had been, or each time that somebody saves it
 * would be another email to everybody.
 */
const announced = async (tx: Executor, draft: Draft, commit: string, { bylaws, members }: Touched, { soon }: { soon: boolean }): Promise<Partial<typeof drafts.$inferInsert>> => {
  if (draft.announcedCommit === commit) return {}
  const dropped = await dropNotice(tx, draft)
  const { announcedCommit, announcedAt } = dropped ? { announcedCommit: draft.priorCommit, announcedAt: draft.priorAt } : draft
  const again = dropped !== undefined && (dropped.begun || dropped.again)
  if (bylaws || members) await writeNotice(tx, draft, commit, { soon: soon || (announcedAt === null && !again), again })
  return { priorCommit: announcedCommit, priorAt: announcedAt, announcedCommit: commit, announcedAt: new Date(), scopeBy: null, toldBy: null, unreached: null }
}

/** What there is no telling the members of any more, before they were: what they know of it is what they did. */
const unannounced = async (tx: Executor, draft: Draft): Promise<Partial<Pick<Draft, 'announcedCommit' | 'announcedAt' | 'priorCommit' | 'priorAt'>>> =>
  (await dropNotice(tx, draft)) ? { announcedCommit: draft.priorCommit, announcedAt: draft.priorAt, priorCommit: null, priorAt: null } : {}

/**
 * Say that what has changed since a draft was announced goes no further than
 * what was: the members could have seen it coming, so the notice they had
 * still counts. An officer says so, as whoever runs a meeting would, where any
 * two members can ask the meeting itself instead. Only where the bylaws in
 * force have it so: otherwise a change is voted on as it was sent, and its
 * notice has started over.
 */
export const ruleWithinNotice = async (tenant: string, id: string, by: string, seen: string): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (draft.head !== seen || draft.announcedCommit !== seen) throw new DraftError('changed_meanwhile')
    if (!draft.priorAt) throw new DraftError('nothing_changed')
    if (!canChangeAtMeeting(await handbookAt(tx, tenant, (await latestAdoption(tx, tenant))?.commit ?? null))) throw new DraftError('as_sent')
    // Nobody is told of it again: it is what they were told.
    await dropNotice(tx, draft)
    await tx
      .update(drafts)
      .set({ announcedAt: draft.priorAt, scopeBy: by, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/**
 * Say that everybody was told of a draft in another way, by a letter or at a
 * meeting, where the email to them could not be sent, or has not gone out in
 * all this time. An officer says so, and on which day: their notice begins
 * with that, or now, where it was today. Nobody was told of a version before it
 * was saved.
 */
export const toldOtherwise = async (tenant: string, id: string, by: string, seen: string, on?: string): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    const notice = await waitingNotice(tx, draft)
    // It was sent after all, or has been changed.
    if (draft.head !== seen || !notice) throw new DraftError('changed_meanwhile')
    if (!isStuck(notice)) throw new DraftError('not_allowed')
    const { organization } = await handbookAt(tx, tenant, (await latestAdoption(tx, tenant))?.commit ?? null)
    const [savedAt, now] = [(await findCommit(tx, tenant, seen))!.createdAt, new Date()]
    const [first, today] = [dayOf(organization, savedAt), dayOf(organization, now)]
    if (on !== undefined && (on < first || on > today)) throw new DraftError('told_when')
    const at = on === undefined || on === today ? now : on === first ? savedAt : beginningOf(organization, on)
    await dropNotice(tx, draft)
    await tx
      .update(drafts)
      .set({ announcedAt: at, toldBy: by, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** The draft's documents as they were last announced, before what has been changed since. */
export const announcedHandbook = async (draft: Draft): Promise<Handbook | undefined> =>
  draft.priorCommit ? handbookAt(await db(), draft.tenant, draft.priorCommit) : undefined

/** The draft's documents as somebody had them in front of them, who had a page of it open since: those of a version that was saved in it. */
export const seenHandbook = async (draft: Draft, commit: string): Promise<Handbook | undefined> =>
  (await historyOf(draft)).some(({ id }) => id === commit) ? handbookAt(await db(), draft.tenant, commit) : undefined

/** Undo everything since the last saved version. */
export const discardWorking = async (tenant: string, id: string, by: string): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    await mayWorkOn(tx, await lockedDraft(tx, tenant, id), by)
    await tx
      .update(drafts)
      .set({ working: null, editors: [], updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

export const keepCompiled = async (tenant: string, { compiled }: Checked): Promise<string | null> =>
  compiled ? keepBundle(tenant, compiled) : null

/**
 * Save what has been written as a version of the draft. The policies are
 * compiled and their examples run first: one that will not compile, that an
 * example disagrees with, or that shows too little of what it does, is not
 * saved. What was typed is still there to put right.
 */
export const saveVersion = async (
  tenant: string,
  id: string,
  by: string,
  { message, group }: { message: string; group?: GroupRef }
): Promise<Commit> => {
  const database = await db()
  const draft = await findDraft(tenant, id)
  if (!draft) throw new DraftError('not_found')
  if (isFinished(draft)) throw finishedAs(draft)
  const { groups } = await mayWorkOn(database, draft, by)
  // Only for a group they are in, and that works on this.
  if (group && !(groups.includes(group) && bodiesOn(draft).includes(group))) throw new DraftError('not_allowed')
  if (!draft.working) throw new DraftError('nothing_changed')

  // Outside the transaction: compiling takes a moment, and holds nothing up.
  const tree = draft.working
  const checked = await check(await readTree(database, tenant, tree))
  if (!checked.report.holds) throw new DraftError('checks_failed', checked.report)
  const bundle = await keepCompiled(tenant, checked)
  if (draft.state === 'review') await settleFirst(tenant)

  const commit = await database.transaction(async (tx) => {
    const now = await lockedDraft(tx, tenant, id)
    // Somebody typed something more: what was checked is not what would be saved.
    if (!now.working || !sameTree(now.working, tree) || now.head !== draft.head) throw new DraftError('changed_meanwhile')
    const saved = await writeCommit(tx, tenant, {
      tree,
      parents: now.head ? [now.head] : [],
      author: by,
      contributors: now.editors,
      group: group ?? null,
      message,
      bundle,
    })
    const next = { ...now, head: saved.id, working: null }
    // In review, it is in front of people as soon as it is saved.
    const [before, after] = now.state === 'review' ? [await progressIn(tx, now), await progressIn(tx, next)] : []
    await tx
      .update(drafts)
      .set({ head: saved.id, working: null, editors: [], ...(after ? await announced(tx, now, saved.id, after.touched, { soon: false }) : {}), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    if (before && after) await tellApprovers(tx, now, by, { needs: after.needs, words: after.reviews, before: { commit: now.head!, needs: before.needs } })
    return saved
  })
  await runChecks(tenant, id)
  return commit
}

/*
 * The checks: the draft, on top of what is in force now.
 */

interface Prospect {
  draft: Draft
  latest: Adoption | undefined
  current: Handbook
  merged: Handbook
  /** The same, with what is in force kept wherever both changed something. */
  instead: Handbook
  conflicts: Conflict[]
}

/**
 * A draft on what is in force now. What the repository has is as it is there,
 * on every side, where nobody here can change it: it changed there, and is not
 * for anybody here to settle. So is what has been signed meanwhile.
 */
export const mergeOnto = (current: Handbook, base: Handbook, mine: Handbook, settled?: Record<string, Side>) => {
  const [was, is] = [base, mine].map((side) => {
    const signed = signedAsIn(side, current)
    return current.repository?.changeable ? signed : asInRepository(signed, current)
  })
  return mergeAnswered(was, is, current, settled)
}

/** One that is only signatures is nothing else on it either. */
const onto = ({ kind }: Pick<Draft, 'kind'>, ...[current, base, mine, settled]: Parameters<typeof mergeOnto>): ReturnType<typeof mergeOnto> =>
  kind === 'signatures' ? { handbook: signedOnto(base, mine, current), conflicts: [] } : mergeOnto(current, base, mine, settled)

const prospectOf = async (executor: Executor, draft: Draft): Promise<Prospect> => {
  const { tenant } = draft
  const latest = await latestAdoption(executor, tenant)
  const mine = await handbookAt(executor, tenant, draft.head)
  const current = await writtenOn(executor, tenant, latest?.commit ?? null, mine)
  if ((latest?.commit ?? null) === draft.base) return { draft, latest, current, merged: mine, instead: mine, conflicts: [] }
  const base = await writtenOn(executor, tenant, draft.base, mine)
  const { handbook, conflicts } = onto(draft, current, base, mine)
  const instead = conflicts.length === 0 ? handbook : onto(draft, current, base, mine, Object.fromEntries(conflicts.map(({ at }) => [at, 'theirs' as const]))).handbook
  return { draft, latest, current, merged: handbook, instead, conflicts }
}

/** A draft as it is now, typed or saved, on what is in force now: what `pulls.ts` proposes to the repository. */
export const onWhatIsInForce = async (draft: Draft, executor?: Executor): Promise<{ current: Handbook; merged: Handbook; conflicts: Conflict[]; latest: Adoption | undefined }> => {
  const database = executor ?? (await db())
  const latest = await latestAdoption(database, draft.tenant)
  const mine = draft.state === 'open' ? await draftHandbook(draft, database) : await savedHandbook(draft, database)
  const current = await writtenOn(database, draft.tenant, latest?.commit ?? null, mine)
  if ((latest?.commit ?? null) === draft.base) return { current, merged: mine, conflicts: [], latest }
  const { handbook, conflicts } = onto(draft, current, await writtenOn(database, draft.tenant, draft.base, mine), mine)
  return { current, merged: handbook, conflicts, latest }
}

const runFor = (tenant: string, draft: string, head: string, base: string) =>
  and(eq(checkRuns.tenant, tenant), eq(checkRuns.draft, draft), eq(checkRuns.head, head), eq(checkRuns.base, base))

/**
 * Run the checks on a draft's last saved version, and keep what they say. `by`
 * is whoever asked; saving and catching up run them without being asked.
 */
export const runChecks = async (tenant: string, id: string, by?: string): Promise<CheckRun> => {
  const database = await db()
  const draft = await findDraft(tenant, id)
  if (!draft?.head) throw new DraftError('not_found')
  if (by && serviceBehind(by) === undefined && !(await standingOf(tenant, by)).drafts) throw new DraftError('not_allowed')
  const { latest, merged, conflicts } = await prospectOf(database, draft)
  const checked = await check(merged, { conflicts: conflicts.map(({ at }) => at) })
  if (checked.report.passed) await keepCompiled(tenant, checked)
  const [run] = await database
    .insert(checkRuns)
    .values({
      tenant,
      id: randomUUID(),
      draft: id,
      head: draft.head,
      base: latest?.commit ?? '',
      passed: checked.report.passed,
      report: checked.report,
    })
    .returning()
  await tellIfReady(tenant, id, by)
  return run
}

/** Tell the officers of a draft that has come to have all it needs, by something that somebody did just now, or because its day has come. */
const tellOfReady = async (tx: Executor, { tenant, id }: Pick<Draft, 'tenant' | 'id'>, by?: string): Promise<void> => {
  const [draft] = await tx.select().from(drafts).where(and(eq(drafts.tenant, tenant), eq(drafts.id, id), eq(drafts.state, 'review'))).for('update')
  if (draft) await tellOfficers(tx, draft, await progressIn(tx, draft), by)
}

/** The same by itself. */
const tellIfReady = async (tenant: string, id: string, by?: string): Promise<void> => {
  await (await db()).transaction((tx) => tellOfReady(tx, { tenant, id }, by))
}

/** For how many days after it a draft is still looked at for its day having come. Nothing may have called for some of them. */
const DAY_KEPT_FOR = 7

/**
 * The same of every draft that only waits for a day, which nobody has to do
 * anything for: the one it takes effect on, or of a meeting that was written
 * down before it was held. Of those whose day has just come: what else one
 * lacked by then, somebody does, and that tells them. Not by a preview, which
 * would have the site's officers told where they don't look.
 */
export const tellOfDays = async (): Promise<void> => {
  if (isPreview()) return
  const database = await db()
  const hasCome = (day: AnyPgColumn) => sql`${day} between current_date - ${DAY_KEPT_FOR}::int and current_date + 1`
  const ahead = database.select({ one: sql`1` }).from(votes).where(and(eq(votes.tenant, drafts.tenant), eq(votes.draft, drafts.id), eq(votes.commit, drafts.head), gte(votes.heldOn, sql`${votes.createdAt}::date`), hasCome(votes.heldOn)))
  const waiting = await database
    .select({ tenant: drafts.tenant, id: drafts.id })
    .from(drafts)
    .where(and(eq(drafts.state, 'review'), isNotNull(drafts.head), sql`${drafts.readyTold} is distinct from ${drafts.head}`, or(hasCome(drafts.effectiveOn), exists(ahead))))
  for (const { tenant, id } of waiting) await tellIfReady(tenant, id)
}

/** Everything about where a draft has got to: what it changes, what the checks said, what it still takes. */
export interface Progress {
  draft: Draft
  /** What is in force now; undefined until something has been. */
  inForce: Adoption | undefined
  current: Handbook
  /** The draft's last saved version, as it would be adopted. */
  merged: Handbook
  /** The same, with what is in force kept wherever both changed something. */
  instead: Handbook
  conflicts: Conflict[]
  touched: Touched
  changed: FileChange[]
  /** The checks of this version on what is in force now. Undefined when something was adopted since: run them again. */
  checks: CheckRun | undefined
  reviews: Review[]
  vote: RecordedVote | undefined
  /** What meetings decided that it carries out, the last of them first, and how much of that it says. */
  decisions: Carried[]
  needs: Need[]
  /** A vote of the members on it that adopts nothing, where it takes none: see `whatItTakes`. */
  voted: Takes['voted']
  /** What a vote of the members on it is held to, and from when. */
  held: Takes['held']
  /** Whose approval it takes without a vote of the members, whatever there is of one: what a committee has to have approved before it is on their agenda. */
  approvals: Approvals[]
  /** Every member is to be told of it, has yet to be, and what it takes waits for that: see `notices.ts`. */
  notice: NoticeRow | undefined
  /** Whether it can be adopted as it is. */
  ready: boolean
}

const progressIn = async (executor: Executor, draft: Draft, now = new Date()): Promise<Progress> => {
  const { tenant } = draft
  const { latest, current, merged, instead, conflicts } = await prospectOf(executor, draft)
  const head = await findCommit(executor, tenant, draft.head)
  const touched = touchedBy(current, merged)

  const [checks] = draft.head
    ? await executor
        .select()
        .from(checkRuns)
        .where(runFor(tenant, draft.id, draft.head, latest?.commit ?? ''))
        .orderBy(desc(checkRuns.createdAt))
        .limit(1)
    : []
  const all = await executor
    .select()
    .from(reviews)
    .where(and(eq(reviews.tenant, tenant), eq(reviews.draft, draft.id)))
    .orderBy(reviews.createdAt)
  const vote = await voteOn(executor, draft)
  const decided = await heldIn(executor, await decisionsOn(executor, draft), { before: current, after: merged, on: draft.effectiveOn })
  const corrections = await correctionsIn(executor, draft, { before: current, after: merged }, decided)

  // Notice is of the words that would be adopted: a version saved since starts it again, unless it stays within them.
  // And where it counts from when they were told, there is none for as long as nobody has been.
  const isTold = countsFromTelling(current, touched)
  const notice = draft.state === 'review' && head && draft.announcedCommit === head.id && isTold ? await waitingNotice(executor, draft) : undefined
  const noticeFrom = draft.state !== 'review' || !head || notice ? null : draft.announcedCommit === head.id ? draft.announcedAt : draft.reviewAt
  // Before the first bylaws only what they are about to adopt says where they are, and an evening meeting is on the day it was there.
  // A notice that is counted in days was dated by what is in force, and stays so.
  const { timeZone = isTold ? undefined : merged.organization.timeZone } = current.organization
  const asked = {
    inForce: timeZone === current.organization.timeZone ? current : { ...current, organization: { ...current.organization, timeZone } },
    touched,
    // Whoever started it, and whoever's words the last version is: neither is the other pair of eyes.
    authors: new Set([draft.author, ...(head && head.id !== draft.base ? [head.author] : [])]),
    roster: await rosterOf(tenant, executor),
    reviews: all.filter(({ commit }) => commit === draft.head).map(({ person, verdict, createdAt }) => ({ person, verdict, at: createdAt })),
    vote,
    unsettled: besideTold(vote) !== undefined,
    noticeFrom,
    onItsWay: notice !== undefined,
    couldNot: notice?.failed,
    letters: notice?.letters,
    referred: new Map(draft.referrals.map(({ from, to }) => [from, to])),
    effectiveOn: draft.effectiveOn,
    against: decided.flatMap((decision) => goesAgainst(current, merged, asDecided(decision.spec))),
    corrections,
    agreed: draft.state === 'approved',
    now,
  }
  const adopted = await adoptedIn(executor, draft, { before: current, after: merged }, decided, { noticeFrom, now })
  const { needs, voted, held } = whatItTakes({ ...asked, adopted })
  const changed = filesToldOf(treeOf(filesOf(current)), treeOf(filesOf(merged)))
  return {
    draft,
    inForce: latest,
    current,
    merged,
    instead,
    conflicts,
    touched,
    changed,
    checks,
    reviews: all,
    vote,
    decisions: decided,
    needs,
    voted,
    held,
    approvals: whatItTakes({ ...asked, vote: undefined, unsettled: false }).needs.filter((need) => need.kind === 'approvals'),
    notice,
    ready:
      draft.state === 'review' &&
      !draft.working &&
      changed.length > 0 &&
      conflicts.length === 0 &&
      checks?.passed === true &&
      // Whatever changed is somebody's to agree to: see `touchedBy`.
      needs.length > 0 &&
      needs.every(({ met }) => met),
  }
}

/** An approval, by whoever’s it is. */
export type Approvals = Extract<Need, { kind: 'approvals' }>

/**
 * What the members decided that a draft has all of, where somebody has changed
 * more with it, so that their vote is on no words that the draft says: that
 * much of it is theirs, and only the rest is anybody else’s to approve. Not of
 * the bylaws, which are voted on word for word, with everything in the draft.
 */
const adoptedIn = async (executor: Executor, { tenant }: Draft, { before, after }: Changed, decided: readonly Carried[], { noticeFrom, now }: { noticeFrom: Date | null; now: Date }): Promise<Adopted | undefined> => {
  let [so, first]: [Handbook, Pick<Adopted, 'vote' | 'again'> | undefined] = [before, undefined]
  for (const { commit, spec, was, held } of decided) {
    if (spec.body !== 'membership' || !spec.vote.adopted || was.length > 0 || !held?.is || !held.besides || held.day) continue
    const theirs = await decidedChange(executor, tenant, commit)
    if (!theirs) continue
    const { handbook, conflicts } = mergeAnswered(theirs.before, theirs.after, so)
    const { bylaws, members } = touchedBy(so, handbook)
    const its = { ...asVote(spec.vote), heldOn: spec.heldOn, noticedOn: spec.noticedOn }
    const again = members === 'change'
    if (conflicts.length > 0 || bylaws || !adoptedBy(before, its, { again, noticeFrom, now })) continue
    ;[so, first] = [handbook, first ?? { vote: its, again }]
  }
  return first && { ...first, beside: touchedBy(so, after) }
}

export const progressOf = async (draft: Draft): Promise<Progress> => progressIn(await db(), draft)

/*
 * Review.
 */

/** What was decided and is in force already is that before anything new is on its way: see `in-turn.ts`. */
const settleFirst = async (tenant: string): Promise<void> => (await import('./in-turn.ts')).settleNow(tenant)

/** Put the last saved version in front of whoever has to approve it. */
export const askForReview = async (tenant: string, id: string, by: string): Promise<void> => {
  await settleFirst(tenant)
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await mayWorkOn(tx, draft, by)
    if (draft.working) throw new DraftError('unsaved')
    if (!draft.head || draft.head === draft.base) throw new DraftError('nothing_changed')
    const { checks, touched, needs, reviews: words } = await progressIn(tx, draft)
    if (!checks?.passed) throw new DraftError('checks_failed', checks?.report)
    await tx
      .update(drafts)
      // Where a meeting has decided it, how it voted is written down next, and nobody has to be told of a vote to come.
      .set({ state: 'review', reviewAt: sql`now()`, ...(await announced(tx, draft, draft.head, touched, { soon: serviceBehind(by) === undefined })), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    await tellApprovers(tx, draft, by, { needs, words })
  })
  await tellIfReady(tenant, id, by)
}

/**
 * Put it in front of people as it is now: saved as a version, if something in
 * it is not, and checked. What somebody means by "it is ready" is all of that,
 * and nobody has to know that it is. In review already, the changes made since
 * go to them the same way.
 */
export const sendForReview = async (tenant: string, id: string, by: string, message: string): Promise<void> => {
  const draft = await findDraft(tenant, id)
  if (!draft) throw new DraftError('not_found')
  if (draft.working) await saveVersion(tenant, id, by, { message })
  else if (!draft.head || draft.head === draft.base) throw new DraftError('nothing_changed')
  else if (!(await progressOf(draft)).checks) await runChecks(tenant, id, by)
  if (draft.state !== 'review') await askForReview(tenant, id, by)
}

/** Take it back to work on, or give it up. */
export const setState = async (tenant: string, id: string, by: string, state: 'open' | 'closed', executor?: Executor): Promise<void> => {
  await (executor ?? (await db())).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id, { approved: true })
    const { officer } = await mayWorkOn(tx, draft, by)
    // Taking it back is the group's to do; giving it up, its author's. Once it is agreed to, either is an officer's.
    if ((state === 'closed' && draft.author !== by && !officer) || (draft.state === 'approved' && !officer)) throw new DraftError('not_allowed')
    if (draft.state === 'approved') await refuseMerged(tx, draft)
    await tx
      .update(drafts)
      .set({ state, reviewAt: null, approvedBy: null, readyTold: null, ...(await unannounced(tx, draft)), ...(state === 'closed' ? await caughtUp(tx, draft, by) : {}), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** Refuse for one that the repository has: the next site built is built with it. Nothing is merged while the draft is held. */
const refuseMerged = async (tx: Executor, { tenant, id }: Draft): Promise<void> => {
  const [pull] = await tx.select({ mergedAt: pulls.mergedAt }).from(pulls).where(and(eq(pulls.tenant, tenant), eq(pulls.draft, id)))
  if (pull?.mergedAt) throw new DraftError('on_its_way')
}

/** What a meeting decided that a draft carries out can still be to come, while the documents say it already: see `in-turn.ts`. */
const isStillToCome = async (tx: Executor, draft: Draft): Promise<boolean> => {
  const decided = await decisionsOn(tx, draft)
  // Loaded once it is asked for: it works with drafts itself.
  return decided.length > 0 && (await (await import('./in-turn.ts')).comingBefore(draft.tenant, decided, tx)) !== undefined
}

/** One that the documents say all of by now, caught up with them as it is given up: that is why, whatever they come to say later. Not one whose day is still to come, which is given up as any other. */
const caughtUp = async (tx: Executor, draft: Draft, by: string): Promise<Partial<typeof drafts.$inferInsert>> => {
  const { tenant, head, base, working } = draft
  const latest = !working && head && head !== base ? await latestAdoption(tx, tenant) : undefined
  if (!latest || !(await saidMeanwhile(tx, draft)) || (await isStillToCome(tx, draft))) return {}
  return { head: (await writeMerge(tx, draft, by, latest, await handbookAt(tx, tenant, latest.commit))).id, base: latest.commit }
}

/** One that has nothing left in it, brought up to date with the documents that say all of it: it changes nothing from then on, whatever they come to say later. */
export const bringUpToDate = async (tx: Executor, draft: Draft, by: string, latest: Adoption, state: 'open' | 'closed'): Promise<void> => {
  const { tenant, id } = draft
  const { id: head } = await writeMerge(tx, draft, by, latest, await handbookAt(tx, tenant, latest.commit))
  await tx
    .update(drafts)
    .set({ head, base: latest.commit, state, reviewAt: null, readyTold: null, ...(await unannounced(tx, draft)), updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
}

/**
 * Have a draft say this, on what is in force now, whatever it was begun from:
 * it has caught up with that, and then changes no more than what it is to say.
 * `seen` is all that was in it, as it was worked out from, and `saved` what
 * its last version comes to on that, where whoever wrote it is to keep it.
 */
export const writeOnto = async (tx: Executor, tenant: string, id: string, by: string, latest: Adoption, { seen, after, saved }: { seen: Handbook; after: Handbook; saved?: Handbook }): Promise<void> => {
  const draft = await lockedDraft(tx, tenant, id)
  if (digestOf(filesOf(await draftHandbook(draft, tx))) !== digestOf(filesOf(seen))) throw new DraftError('changed_meanwhile')
  const { id: head } = await writeMerge(tx, draft, by, latest, saved ?? (await handbookAt(tx, tenant, latest.commit)))
  await tx
    .update(drafts)
    .set({ head, base: latest.commit, working: null, updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  await editDraft(tenant, id, by, (handbook) => become(handbook, after), undefined, tx)
}

/** A version of a draft that has caught up with what is in force: after its own last, and after that. */
const writeMerge = async (tx: Executor, { tenant, head }: Draft, by: string, latest: Adoption, handbook: Handbook): Promise<Commit> =>
  writeCommit(tx, tenant, {
    tree: await writeFiles(tx, tenant, filesOf(handbook)),
    parents: [head!, latest.commit],
    author: by,
    message: `Caught up with version ${latest.number}`,
    bundle: null,
  })

/**
 * Have these go to the repository as well: adopted here, and what a draft
 * changes there does not hold without them. Whoever can read the repository
 * can read them from then on, so an officer says so, of those they were shown.
 */
export const sendAlso = async (tenant: string, id: string, by: string, keys: readonly string[]): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    await lockedDraft(tx, tenant, id, { approved: true })
    const its = and(eq(pulls.tenant, tenant), eq(pulls.draft, id))
    const [pull] = await tx.select().from(pulls).where(its).for('update')
    const said = (pull?.needs ?? []).flatMap(({ key }) => (keys.includes(key) ? [key] : []))
    if (!pull || said.length === 0) return
    const left = pull.needs!.filter(({ key }) => !said.includes(key))
    await tx.update(pulls).set({ also: [...new Set([...(pull.also ?? []), ...said])], needs: left.length > 0 ? left : null, updatedAt: sql`now()` }).where(its)
    // Something about it is new, and is to be looked at again.
    await tx.update(drafts).set({ updatedAt: sql`now()` }).where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** `seen` is the version they were looking at: one saved since is not what they approved. */
export const review = async (
  tenant: string,
  id: string,
  by: string,
  { verdict, body, seen }: { verdict: Verdict; body: string | null; seen: string }
): Promise<void> => {
  if (!(await standingOf(tenant, by)).drafts) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (draft.head !== seen) throw new DraftError('changed_meanwhile')
    await tx.insert(reviews).values({ tenant, id: randomUUID(), draft: id, commit: seen, person: by, verdict, body })
    const version = verdict === 'changes' ? await findCommit(tx, tenant, seen) : undefined
    if (version) await tellWriters(tx, draft, by, version)
    if (verdict !== 'comment') await tellOfReady(tx, draft, by)
  })
}

/** How the members voted, as whoever writes it down has it. */
export type Voted = Pick<RecordedVote, 'heldOn' | 'inFavor' | 'against' | 'abstained' | 'entitled' | 'minutes'> & Partial<Pick<RecordedVote, 'present' | 'consent' | 'noticedOn'>>

/** Every vote there is on a draft, on each version of it: see `votes.ts`. */
const votesOn = async (executor: Executor, { tenant, id }: Pick<Draft, 'tenant' | 'id'>): Promise<RecordedVote[]> =>
  (
    await executor
      .select()
      .from(votes)
      .where(and(eq(votes.tenant, tenant), eq(votes.draft, id)))
  ).flatMap(votesIn)

/** Those on one version, from here on. When another organization agreed to it is of the words, whoever voted on them. */
const keepVotes = async (tx: Executor, { tenant, id }: Draft, commit: string, all: readonly RecordedVote[], agreedOn: string | null): Promise<void> => {
  const row = asRow(all)
  if (!row) {
    await tx.delete(votes).where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, commit)))
    return
  }
  const values = { ...row, agreedOn, createdAt: new Date(row.createdAt) }
  await tx
    .insert(votes)
    .values({ tenant, draft: id, commit, ...values })
    .onConflictDoUpdate({ target: [votes.tenant, votes.draft, votes.commit], set: values })
}

/** When another organization agreed to what a version says: as it is beside the vote on that, or was beside the last there was. */
const agreedTo = ({ takenBack }: Pick<Draft, 'takenBack'>, commit: string | null, [last]: readonly RecordedVote[]): string | null =>
  last ? last.agreedOn : (takenBack.find(({ agreed }) => agreed?.commit === commit)?.agreed?.on ?? null)

/** The same of what a draft says now, for whoever writes down the next vote on it. */
export const agreedOnOf = (draft: Draft): string | null => agreedTo(draft, draft.head, [])

/** What meetings decided that a draft carries out, by the meeting, the last first: each as it was told when this was the draft for it, though it can have been put right in another since. */
export const decisionsOn = async (executor: Executor, { tenant, id }: Pick<Draft, 'tenant' | 'id'>): Promise<Decision[]> => {
  const found = await executor
    .select()
    .from(decisions)
    .where(and(eq(decisions.tenant, tenant), or(eq(decisions.draft, id), sql`${decisions.was} @> ${JSON.stringify([{ draft: id }])}::jsonb`)))
    .orderBy(desc(decisions.createdAt), decisions.uid)
  return found
    .map((decision) => {
      const at = decision.draft === id ? -1 : decision.was.findIndex(({ draft }) => draft === id)
      return at < 0 ? decision : { ...decision, ...decision.was[at], was: decision.was.slice(0, at) }
    })
    .toSorted((one, other) => latestFirst(one.spec, other.spec))
}

/** The same, for whoever reads what a draft came to once it is over. */
export const decidedIn = async (draft: Pick<Draft, 'tenant' | 'id'>): Promise<Decision[]> => decisionsOn(await db(), draft)

/** What a draft changes, or changed, with what there is besides to hold that to what was decided. */
export interface Changing extends Changed {
  trees?: readonly [Tree, Tree]
  /** The day it takes effect: null, as soon as it is adopted. Left out, that is not what is asked. */
  on?: string | null
  /** When it was adopted, once it was. */
  at?: Date
}

/** What a draft that is in force changed: the version it became, and the one before it. */
export const changeOf = async ({ tenant, id }: Pick<Draft, 'tenant' | 'id'>, executor?: Executor): Promise<(Changing & { number: number; commit: string; /** The version before it. */ from: string | null; at: Date; trees: [Tree, Tree] }) | undefined> => {
  const database = executor ?? (await db())
  const [adoption] = await database.select().from(adoptions).where(and(eq(adoptions.tenant, tenant), eq(adoptions.draft, id)))
  if (!adoption) return undefined
  const [draft] = await database.select({ effectiveOn: drafts.effectiveOn }).from(drafts).where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  const [before] = await database.select({ commit: adoptions.commit }).from(adoptions).where(and(eq(adoptions.tenant, tenant), eq(adoptions.number, adoption.number - 1)))
  const [was, is] = [await findCommit(database, tenant, before?.commit ?? null), await findCommit(database, tenant, adoption.commit)]
  const after = await handbookAt(database, tenant, adoption.commit)
  return {
    number: adoption.number,
    commit: adoption.commit,
    from: before?.commit ?? null,
    at: adoption.adoptedAt,
    on: draft?.effectiveOn ?? null,
    before: await writtenOn(database, tenant, before?.commit ?? null, after),
    after,
    trees: [was?.tree ?? {}, is?.tree ?? {}],
  }
}

/** A vote, as a meeting tells it: who was there and did not vote abstained, whether or not somebody counted them. */
export const asVote = ({ method, present, entitled, inFavor, against = 0, abstained = 0 }: DecisionVote): Pick<Vote, 'inFavor' | 'against' | 'abstained' | 'entitled'> & { present?: number; consent?: boolean } =>
  inFavor === undefined
    ? { inFavor: 0, against: 0, abstained: 0, present, ...(method === 'consent' ? { consent: true } : {}), entitled }
    : { inFavor, against, abstained: Math.max(abstained, present - inFavor - against), entitled }

/** What a meeting decided, as it is carried out in a draft. */
export type Carried = Decision & { /** How much of it that says. Nothing, where the words were left to somebody to write. */ held?: Held }

/** What was decided, as documents: what it was changed from, and what to. */
export const decidedChange = async (executor: Executor, tenant: string, id: string | null): Promise<(Changed & { trees: [Tree, Tree] }) | undefined> => {
  const kept = await findCommit(executor, tenant, id)
  if (!kept) return undefined
  const from = await findCommit(executor, tenant, kept.parents[0] ?? null)
  const after = await readTree(executor, tenant, kept.tree)
  return { before: await writtenOn(executor, tenant, from?.id ?? null, after), after, trees: [from?.tree ?? {}, kept.tree] }
}

/** Whether nobody had said yet what the words are: somebody was to write them. */
const isLeftToWrite = ({ applies }: DecisionSpec): boolean => applies.kind === 'draft' && applies.version === undefined

/**
 * The day it takes effect, where that is another than was decided. One that
 * was past by then is at once. Where the words were left to somebody to write,
 * so was the day that nobody said.
 */
const dayOtherwise = ({ spec }: Decision, { on, at, after }: Changing): Held['day'] => {
  if (on === undefined || (isLeftToWrite(spec) && !spec.effectiveOn)) return undefined
  const asOf = dayOf(after.organization, at ?? new Date())
  const [decided, says] = [spec.effectiveOn, on].map((day) => (day && day > asOf ? day : null))
  return decided === says ? undefined : { decided, says }
}

/**
 * Hold what a draft changes, or changed, to what a meeting decided. Nothing
 * where the words were left to somebody to write, as those were decided by
 * nobody yet; or where it was told before there was anything to hold it to.
 */
const heldOf = async (executor: Executor, decision: Decision, change: Changing): Promise<Held | undefined> => {
  const held = await wordsHeld(executor, decision, change)
  // Of other words than it ever had, nobody knows the day either.
  const day = held && !held.is && !held.decided ? undefined : dayOtherwise(decision, change)
  return day ? { besides: false, as: [], otherwise: [], ...held, is: false, day } : held
}

/** The same of its words alone. */
const wordsHeld = async (executor: Executor, { tenant, spec, version, commit, was }: Decision, change: Changing): Promise<Held | undefined> => {
  if (isLeftToWrite(spec)) return undefined
  const decided = await decidedChange(executor, tenant, commit)
  // Of other words than it ever had, that is all there is to say of it.
  if (!decided) return version === null || amendingBetween(change.before, change.after, change.on).version === version ? undefined : { is: false, besides: false, as: [], otherwise: [] }
  // The same documents on both sides, as most are: what is in them needs no reading.
  if (change.trees?.every((tree, index) => sameTree(tree, decided.trees[index]))) return { is: true, besides: false, as: changedFiles(...decided.trees).map(({ path }) => path), otherwise: [], decided: change.after }
  return heldTo(decided, change, { alone: was.length > 0 })
}

/** The same of each decision that it carries out. */
export const heldIn = (executor: Executor, decided: readonly Decision[], change: Changing): Promise<Carried[]> =>
  Promise.all(decided.map(async (decision) => ({ ...decision, held: await heldOf(executor, decision, change) })))

/**
 * What a draft changes as somebody has it in front of them, saved or not, held
 * to what was decided; or what one that is over did.
 */
export const heldNow = async (draft: Pick<Draft, 'tenant' | 'id'>, now?: Changing): Promise<Carried[]> => {
  const database = await db()
  const decided = await decisionsOn(database, draft)
  if (decided.length === 0) return []
  const change = now ?? (await changeOf(draft))
  return change ? heldIn(database, decided, change) : decided
}

/**
 * A draft that has caught up with what is in force by now, and has what was
 * decided put back into it on that. Undefined where it comes to the same on
 * what the draft is written from. It doesn't where that said what was decided
 * already, and what is in force says something else since: put back there, it
 * would be no change of the draft's.
 */
const putBackOnto = async (executor: Executor, draft: Draft, decided: Changed, how: { alone: boolean }): Promise<{ latest: Adoption; saved: Handbook; after: Handbook } | undefined> => {
  const latest = await latestAdoption(executor, draft.tenant)
  if (!latest || latest.commit === draft.base) return undefined
  const [current, before, mine] = [await handbookAt(executor, draft.tenant, latest.commit), await baseHandbook(draft, executor), await draftHandbook(draft, executor)]
  const { handbook: saved, conflicts } = onto(draft, current, before, mine)
  const there = onto(draft, current, before, withDecided(decided, { before, after: mine }, how))
  // What both changed is for somebody to settle first, as in any draft.
  if (conflicts.length > 0 || there.conflicts.length > 0) return undefined
  const after = withDecided(decided, { before: current, after: saved }, how)
  return changesBetween(there.handbook, after).length === 0 ? undefined : { latest, saved, after }
}

/** Put what was decided back into the draft that carries it out, and the day it is from, for whoever works on that to send. */
export const putBackDecided = async (tenant: string, id: string, by: string, uid: string): Promise<void> => {
  const database = await db()
  const draft = await findDraft(tenant, id)
  const decision = draft && (await decisionsOn(database, draft)).find((one) => one.uid === uid)
  const decided = decision && (await decidedChange(database, tenant, decision.commit))
  const day = decision && (!isLeftToWrite(decision.spec) || decision.spec.effectiveOn !== undefined) ? (decision.spec.effectiveOn ?? null) : undefined
  if (!draft || (!decided && day === undefined)) throw new DraftError('not_found')
  const before = await baseHandbook(draft)
  const how = { alone: decision!.was.length > 0 }
  const onTop = decided && (await putBackOnto(database, draft, decided, how))
  if (onTop && draft.working) throw new DraftError('unsaved')
  await database.transaction(async (tx) => {
    if (onTop) await writeOnto(tx, tenant, id, by, onTop.latest, { seen: await draftHandbook(draft, tx), after: onTop.after, saved: onTop.saved })
    else if (decided) await editDraft(tenant, id, by, (handbook) => become(handbook, withDecided(decided, { before, after: handbook }, how)), undefined, tx)
    if (day !== undefined) await setDay(tenant, id, by, day, tx)
  })
}

/** How nothing is left in a draft that had something in it. */
export interface NothingLeft {
  /** `said`: the documents came to say all of it by another way. `kept`: somebody chose what is in force, where both had changed something. */
  how: 'said' | 'kept'
  /** Who brought it there, and when. Nobody has, where the documents say it and the draft has not caught up with them. */
  settled?: { by: string; at: Date }
  /** The documents that it changes nothing in. */
  documents: Handbook
}

/**
 * Whether nothing is left in a draft to do, whoever wrote it, since it was
 * written: what is in force says it, or was chosen over it. Undefined for any
 * other, and for one that somebody changed back by hand, or goes on writing.
 */
export const nothingLeft = async (draft: Draft, executor?: Executor): Promise<NothingLeft | undefined> => {
  const { tenant, state, head, base, working } = draft
  if (!head || head === base || working || state === 'approved' || state === 'adopted') return undefined
  const database = executor ?? (await db())
  const [last, under] = [await findCommit(database, tenant, head), await findCommit(database, tenant, base)]
  if (last && last.parents.length > 1 && changedFiles(under?.tree ?? {}, last.tree).length === 0) {
    const [had, documents] = [await handbookAt(database, tenant, last.parents[0]), await handbookAt(database, tenant, base)]
    // As it was before that, on the version it had been written from.
    const before = await historyOf({ tenant, head: last.parents[0] }, database)
    const from = before.find(({ parents }) => parents.length > 1)?.parents[1] ?? before.at(-1)?.parents[0] ?? null
    const { conflicts } = onto(draft, documents, await writtenOn(database, tenant, from, had), had)
    return { how: conflicts.length > 0 ? 'kept' : 'said', settled: { by: last.author, at: last.createdAt }, documents }
  }
  return state === 'closed' ? undefined : saidMeanwhile(database, draft)
}

/** Whether what is in force says what was decided, where nothing is left in the draft that was to carry it out. */
export const saysDecided = ({ how }: NothingLeft, held: Held | undefined): boolean => (held ? held.otherwise.length === 0 && (held.is || held.decided !== undefined) : how === 'said')

/** The same of one that has not caught up with the documents that say all of it by now. */
const saidMeanwhile = async (executor: Executor, draft: Draft): Promise<NothingLeft | undefined> => {
  const { tenant, head, base } = draft
  const { latest, current, merged, conflicts } = await prospectOf(executor, draft)
  const isBehind = latest !== undefined && latest.commit !== base
  const [was, is] = isBehind ? [await findCommit(executor, tenant, base), await findCommit(executor, tenant, head)] : []
  const said = isBehind && conflicts.length === 0 && changedFiles(was?.tree ?? {}, is?.tree ?? {}).length > 0 && changesBetween(current, merged).length === 0
  return said ? { how: 'said', documents: current } : undefined
}

/** When what a draft says was put in front of everybody. */
export const noticeOf = ({ head, announcedCommit, announcedAt, reviewAt }: Draft): Date | null => (announcedCommit === head ? announcedAt : reviewAt)

/** What a draft puts right that a meeting decided, and what that is held to: see `correcting.ts`. */
const correctionsIn = async (executor: Executor, draft: Pick<Draft, 'tenant'>, change: Changed, decided: readonly Carried[]): Promise<Correcting[]> => {
  // One whose words are still to be written was approved by nobody, and takes what any change does.
  const putRight = decided.filter(({ spec: { corrected, applies }, was }) => corrected !== undefined && (was.length === 0 || applies.kind !== 'draft' || applies.version !== undefined))
  if (putRight.length === 0) return []
  const all = await Promise.all(
    putRight.map(async (decision) => {
      const [first] = decision.was
      const theirs = first?.draft ? await findDraft(draft.tenant, first.draft, executor) : undefined
      return { decision, first, theirs, /** The members have yet to be told of it. */ isWaiting: theirs !== undefined && (await waitingNotice(executor, theirs)) !== undefined, done: theirs && (await changeOf(theirs, executor)) }
    })
  )
  const changes = all.flatMap(({ done }) => done ?? [])
  return all.map(({ decision: { spec, held }, first, theirs, isWaiting, done }): Correcting => {
    const { body, corrected } = spec as DecisionSpec & { body: Correcting['body']; corrected: NonNullable<DecisionSpec['corrected']> }
    // What it took is said by the documents as they were before it. Not in force yet, it takes that still, and the vote on the minutes besides.
    const of = done ?? change
    const { noticedOn, heldOn } = first?.spec ?? spec
    const { members } = touchedBy(of.before, of.after)
    const notice = theirs && !isWaiting ? noticeOf(theirs) : null
    // What is not theirs to adopt is decided as anything is that comes up at a meeting.
    const told = members === undefined || (noticedOn !== undefined && noticedOn < heldOn) || (notice !== null && dayOf(of.before.organization, notice) < heldOn)
    return {
      body,
      heldOn: corrected.heldOn,
      vote: { heldOn: corrected.heldOn, ...asVote(corrected.vote) },
      adopted: corrected.vote.adopted,
      took: { documents: of.before, again: members === 'change', told },
      standing: first !== undefined,
      same: held === undefined || held.is,
      beyond: first === undefined || isSameSetting(first.spec, spec) ? [] : beyond(changes, change),
    }
  })
}

/** What minutes still take that put right only the day, or say what is in force already: there is no draft to have it. */
export const correctionOf = async (executor: Executor, decision: Decision): Promise<Extract<Need, { kind: 'corrected' }> | undefined> => {
  const { tenant } = decision
  const says = await handbookAt(executor, tenant, (await latestAdoption(executor, tenant))?.commit ?? null)
  const [correction] = await correctionsIn(executor, { tenant }, { before: says, after: says }, [decision])
  return correction && correctedNeed(correction, says, new Date())
}

/** A decision, as `against.ts` holds it to the documents. */
export const asDecided = ({ body, heldOn, applies }: Pick<DecisionSpec, 'body' | 'heldOn' | 'applies'>): DecidedOn => ({
  body: body as DecidedOn['body'],
  heldOn,
  ...(applies.kind === 'setting' ? { setting: applies.setting.split('/')[0] } : {}),
  ...(applies.kind === 'event' ? { event: true } : {}),
  ...('budget' in applies && applies.budget !== undefined ? { budget: applies.budget } : {}),
  ...('date' in applies && applies.date !== undefined ? { day: applies.date } : {}),
})

/** The one there is on what it says now. */
const voteOn = async (executor: Executor, { tenant, id, head }: Pick<Draft, 'tenant' | 'id' | 'head'>): Promise<RecordedVote | undefined> => {
  const [vote] = head
    ? await executor
        .select()
        .from(votes)
        .where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, head)))
    : []
  return vote
}

/**
 * Write down how the members voted. Officers only, the secretary most often;
 * put right by writing it down again. Where a service told of a vote on the
 * same words, one of an earlier day would decide nothing: only one of a later
 * day is written down by hand, or `another` one of the same day, which they
 * say came after it.
 *
 * Of a meeting whose vote was taken back since, it is refused in the same way
 * until they say so: they can know of one that the service does not.
 */
export const recordVote = async (tenant: string, id: string, by: string, { seen, another = false, agreedOn = null, ...vote }: Voted & Partial<Pick<RecordedVote, 'agreedOn'>> & { seen: string; another?: boolean }): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    const all = (await votesOn(tx, draft)).filter(({ commit }) => commit === draft.head)
    const { heldOn } = vote
    if (heldOn < (toldOn(all[0]) ?? '')) throw new DraftError('vote_told')
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (!seen || draft.head !== seen) throw new DraftError('changed_meanwhile')
    const written = (after: RecordedVote['after']) => withWritten(all, asWritten(draft, seen, by, { ...vote, after, revision: null }))
    const theirs = toldThatDay(all, heldOn)
    if (!another && theirs.length > 0 && besideTold(asIfOne(written([])))) throw new DraftError('vote_that_day')
    if (!another && replacedBy(all, heldOn)?.heldOn !== heldOn && askedAbout(draft.takenBack, all[0]).some((one) => one.heldOn === heldOn)) throw new DraftError('another_vote')
    await keepVotes(tx, draft, seen, written(another ? theirs : []), agreedOn)
    await tellOfReady(tx, draft, by)
  })
}

/**
 * Say which vote counts, where a service told one and somebody wrote another of
 * the same day down by hand. The one `by-hand`: it came after what was told. Or
 * the one that was `told`: they are of one vote, so what was written down goes.
 * `seen` is the version, and `beside` the vote that was told, as they had both
 * in front of them.
 */
export const settleVotes = async (tenant: string, id: string, by: string, { seen, beside, counts }: { seen: string; beside: CameAfter; counts: 'told' | 'by-hand' }): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    const all = (await votesOn(tx, draft)).filter(({ commit }) => commit === draft.head)
    const written = all.find((one) => !isTold(one) && one.heldOn === besideTold(all[0])?.heldOn)
    if (draft.head !== seen || !written || all[0].meeting?.id !== beside.meeting || all[0].revision !== beside.revision) throw new DraftError('changed_meanwhile')
    const { heldOn, minutes } = written
    const kept = all.filter((one) => one !== written)
    await keepVotes(tx, draft, seen, counts === 'told' ? kept : withWritten(kept, { ...written, after: toldThatDay(all, heldOn) }), all[0].agreedOn)
    if (counts === 'told') {
      const takenBack: TakenBack = { heldOn, minutes, revision: 0, by, commit: seen, at: new Date().toISOString() }
      await tx
        .update(drafts)
        .set({ takenBack: [...draft.takenBack, takenBack] })
        .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    }
    await tellOfReady(tx, draft, by)
  })
}

/** Write down when another organization agreed to it, beside a vote that a service told: that is no part of what the meeting says, and an officer's to know. */
export const recordAgreement = async (tenant: string, id: string, by: string, { seen, agreedOn }: Pick<RecordedVote, 'agreedOn'> & { seen: string }): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (draft.head !== seen || !(await voteOn(tx, draft))) throw new DraftError('changed_meanwhile')
    await tx
      .update(votes)
      .set({ agreedOn })
      .where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, seen)))
    await tellOfReady(tx, draft, by)
  })
}

/** A vote as it is written down, on a version of a draft. */
const asWritten = ({ tenant, id }: Draft, commit: string, by: string, vote: Voted & Pick<RecordedVote, 'revision'> & Partial<Pick<RecordedVote, 'version' | 'meeting' | 'after'>>): RecordedVote =>
  ({ tenant, draft: id, commit, meeting: null, after: [], present: null, consent: false, noticedOn: null, version: null, ...vote, agreedOn: null, was: null, recordedBy: by, createdAt: new Date() })

/** Votes that are not kept yet, as the one row they would be. */
const asIfOne = ([last, ...others]: readonly RecordedVote[]): RecordedVote | undefined => last && { ...last, was: asRow(others) ?? null }

/** What a draft comes to, once something was told of a vote on it. */
interface ComesTo {
  /** Whether that changed anything. */
  written: boolean
  draft: Draft
  /** Nothing more, of a draft that is over. */
  progress?: Progress
  /** The vote that counts on what it says, where that is another meeting’s. */
  instead?: RecordedVote
}

/**
 * What became of a vote that a service told: written down, or known already,
 * with how it stands. Or that it was none after all, by what was told of it
 * last. Or it is `refused` as a vote on what the draft says now: one that was
 * known of the words before is put right with those all the same.
 */
export type Told = (ComesTo & ({ /** As it is written down. */ vote: RecordedVote } | { takenBack: TakenBack })) | { refused: 'changed_meanwhile' | 'not_in_review' }

/** The last that was told of one thing. */
const lastOf = <One extends { revision: number | null }>(all: readonly One[]): One | undefined => all.toSorted((one, other) => (other.revision ?? 0) - (one.revision ?? 0))[0]

const comesTo = async (tx: Executor, draft: Draft, by: string, { meeting }: { meeting: Meeting }, written: boolean): Promise<ComesTo> => {
  const all = (await votesOn(tx, draft)).filter(({ commit }) => commit === draft.head)
  const its = ofMeeting(all.filter(({ recordedBy }) => recordedBy === by), meeting)
  if (written) await tellOfReady(tx, draft)
  return { written, draft, ...(all.length > 0 && !its.includes(all[0]) ? { instead: all[0] } : {}), ...(isFinished(draft) ? {} : { progress: await progressIn(tx, draft) }) }
}

/** One that everybody had agreed to, and has not by what is known now: it goes no further on its way to the repository, and is in review for what it lacks. */
const offItsWay = async (tx: Executor, draft: Draft): Promise<Draft> => {
  if (draft.state !== 'approved' || (await progressIn(tx, { ...draft, state: 'review' })).ready) return draft
  const [now] = await tx
    .update(drafts)
    .set({ state: 'review', approvedBy: null, updatedAt: sql`now()` })
    .where(and(eq(drafts.tenant, draft.tenant), eq(drafts.id, draft.id)))
    .returning()
  return now
}

/** Whether it says what is written down already: held on the same day, with as many each way. Where its minutes are is no part of how it went. */
const isSameVote = (known: RecordedVote, { heldOn, inFavor, against, abstained, entitled, present = null, consent = false, noticedOn = null }: Voted): boolean =>
  known.heldOn === heldOn && known.inFavor === inFavor && known.against === against && known.abstained === abstained && known.entitled === entitled && known.present === present && known.consent === consent && known.noticedOn === noticedOn

/**
 * The same as the service that the vote was held in tells it, on whatever
 * `hadThese` says is still what they voted on. A service asks again where it
 * had no answer, and what it sends can be held up on the way: so each telling
 * of a vote has a `revision`, and only a higher one takes the place of what is
 * there. It lies under one of a later meeting, which counts; and beside what
 * an officer wrote down by hand, which it never takes the place of.
 *
 * One that is known is put right where it is, whatever has become of the draft
 * since, unless that is in force or given up: taken out of review, it can be
 * sent again as it was, and that vote is on it still. Where the `version` that
 * is told is of other words than it was on, there was none on these after all.
 *
 * What a meeting `decided` has revisions of its own, so nothing is held to
 * what was told of the vote by itself.
 *
 * What everybody agreed to and is on its way stands by the vote it was agreed
 * to with. The very same told again, as where its minutes were put right in
 * something else, asks nothing new of it: only another one does.
 */
export const recordVoteTold = async (tenant: string, id: string, by: string, { revision, version = null, ...vote }: Voted & { meeting: Meeting; revision: number; version?: string | null }, hadThese: (progress: Progress) => boolean, { decided = false } = {}): Promise<Told> =>
  (await db()).transaction(async (tx) => {
    let draft = await heldDraft(tx, tenant, id)
    const { head, state } = draft
    const all = await votesOn(tx, draft)
    const its = ofMeeting(all.filter(({ recordedBy }) => recordedBy === by), vote.meeting)
    // Of these words, or of others that it had: the last that was told of it.
    const known = lastOf([...its.filter(({ commit }) => commit === head), ...its.filter(({ commit }) => commit !== head)])
    const last = known?.revision ?? 0
    const isHere = known !== undefined && known.commit === head
    const isOfThose = (one: RecordedVote) => decided || version === null || one.version === null || one.version === version
    // Told since then that it was none after all.
    const takenBack = decided ? undefined : lastOf(ofMeeting(draft.takenBack, vote.meeting))
    if (takenBack && takenBack.revision >= revision && takenBack.revision > last) return { takenBack, ...(await comesTo(tx, draft, by, vote, false)) }
    const isOver = state === 'adopted' || state === 'closed'
    // The same again, of words that are saved again since, is written down with those.
    if (known && (isOver || isHere ? last >= revision : last > revision)) return { vote: known, ...(await comesTo(tx, draft, by, vote, false)) }
    if (isOver) throw finishedAs(draft)

    const write = async (commit: string) => {
      const there = (await votesOn(tx, draft)).filter((one) => one.commit === commit)
      await keepVotes(tx, draft, commit, withTold(there, asWritten(draft, commit, by, { ...vote, revision, version })), agreedTo(draft, commit, there))
    }
    if (state === 'approved') await refuseMerged(tx, draft)
    const isTheSame = isHere && isOfThose(known) && isSameVote(known, vote)
    if (isHere && isOfThose(known)) await write(known.commit)
    else {
      // What was told of these words before stands on them no longer: they voted on others.
      if (isHere) draft = await offItsWay(tx, (await takeOff(tx, draft, by, { meeting: vote.meeting, heldOn: known.heldOn, minutes: known.minutes, revision: last })).now)
      // Out of review, it was in front of everybody all the same where they have voted on it before; and what they voted since is what counts once it is sent again.
      const refused = !hadThese(await progressIn(tx, draft)) ? 'changed_meanwhile' : state === 'open' && !all.some(({ commit }) => commit === head) ? 'not_in_review' : undefined
      if (refused) {
        const those = lastOf(its.filter((one) => one.commit !== head && isOfThose(one)))
        if (those && last < revision) await write(those.commit)
        // Without the vote that was taken off it, it may lack something that it had: once it has that again, the officers are told again.
        if (isHere) await tellOfReady(tx, draft)
        return { refused }
      }
      await write(head!)
    }
    const [written] = ofMeeting((await votesOn(tx, draft)).filter(({ commit, recordedBy }) => commit === head && recordedBy === by), vote.meeting)
    return { vote: written, ...(await comesTo(tx, isTheSame ? draft : await offItsWay(tx, draft), by, vote, true)) }
  })

/** Which meeting a service tells of, with what is said of it to people. */
type OfAMeeting = Pick<RecordedVote, 'heldOn' | 'minutes'> & { meeting: Meeting }

/** Take a vote that a service told off everything the draft has said, so that what lay under it counts, and remember that there was none. Which there were, and the draft with that. */
const takeOff = async (tx: Executor, draft: Draft, by: string, { meeting, heldOn, minutes, revision }: OfAMeeting & { revision: number }): Promise<{ its: RecordedVote[]; takenBack: TakenBack; now: Draft }> => {
  const { head } = draft
  const all = await votesOn(tx, draft)
  const its = ofMeeting(all.filter(({ recordedBy }) => recordedBy === by), meeting)
  for (const commit of new Set(its.map((one) => one.commit))) {
    const there = all.filter((one) => one.commit === commit)
    await keepVotes(tx, draft, commit, there.filter((one) => !its.includes(one)), there[0].agreedOn)
  }
  const before = ofMeeting(draft.takenBack, meeting)
  const known = lastOf(before)
  // The agreement of another organization goes with the last vote on these words, as it was then: whatever was kept of it before that is over.
  const here = all.filter(({ commit }) => commit === head)
  const isBare = here.length > 0 && here.every((one) => its.includes(one))
  const kept = isBare ? (here[0].agreedOn && head ? { commit: head, on: here[0].agreedOn } : undefined) : known?.agreed
  const others = draft.takenBack.filter((one) => !before.includes(one)).map(({ agreed, ...one }) => (agreed && !(isBare && agreed.commit === head) ? { ...one, agreed } : one))
  const stood = its.find(({ commit }) => commit === head) ?? its.toSorted((one, other) => other.createdAt.getTime() - one.createdAt.getTime())[0]
  const where = stood ? { commit: stood.commit, at: new Date().toISOString() } : known?.at && known.commit ? { commit: known.commit, at: known.at } : {}
  const takenBack: TakenBack = { meeting, heldOn, minutes, revision: Math.max(revision, known?.revision ?? 0), by, ...where, ...(kept ? { agreed: kept } : {}) }
  const [now] = await tx
    .update(drafts)
    .set({ takenBack: [...others, takenBack] })
    .where(and(eq(drafts.tenant, draft.tenant), eq(drafts.id, draft.id)))
    .returning()
  return { its, takenBack, now }
}

/**
 * Take back a vote that a service told: there was none after all, whatever the
 * draft says by now, and whether or not anybody has it in front of them. It is
 * where it was before that, so the vote of the meeting before counts again. On
 * its way to the repository, it goes no further where that leaves it without
 * what it takes. Nothing is taken back once the repository has it, or it is in
 * force.
 */
export const takeBackVote = async (tenant: string, id: string, by: string, { revision, ...vote }: OfAMeeting & { revision: number }): Promise<Told> =>
  (await db()).transaction(async (tx) => {
    const draft = await heldDraft(tx, tenant, id)
    const known = lastOf(ofMeeting((await votesOn(tx, draft)).filter(({ recordedBy }) => recordedBy === by), vote.meeting))
    const before = lastOf(ofMeeting(draft.takenBack, vote.meeting))
    const last = Math.max(known?.revision ?? 0, before?.revision ?? 0)
    // The same once more, or something that was held up: what was told last stands.
    if (last >= revision) return { ...(known && known.revision === last ? { vote: known } : { takenBack: before! }), ...(await comesTo(tx, draft, by, vote, false)) }
    if (draft.state === 'adopted') throw finishedAs(draft)
    if (draft.state === 'approved') await refuseMerged(tx, draft)
    const { takenBack, now } = await takeOff(tx, draft, by, { ...vote, revision })
    return { takenBack, ...(await comesTo(tx, await offItsWay(tx, now), by, vote, true)) }
  })

/**
 * Take back the vote that a service told of a draft: what they decided was
 * something else after all, or was not adopted. Where another decision of the
 * same meeting that stands is of the same words, what is left is the vote on
 * that.
 */
export const withdrawTold = async (tx: Executor, { tenant, id }: Draft, by: string, { uid, version, spec: { heldOn, meeting, minutes } }: Decision): Promise<void> => {
  const draft = await heldDraft(tx, tenant, id)
  const theirs = async () => (await votesOn(tx, draft)).filter(({ recordedBy }) => recordedBy === by)
  if (ofMeeting(await theirs(), meeting).length === 0) return
  const { its, now } = await takeOff(tx, draft, by, { meeting, heldOn, minutes, revision: 0 })
  const other = version === null ? undefined : (await decisionsOn(tx, draft)).find((one) => one.uid !== uid && one.version === version && one.was.length === 0 && one.spec.vote.adopted && one.spec.body === 'membership' && isSameMeeting(one.spec.meeting, meeting))
  if (!other) return tellOfReady(tx, draft)
  const { vote, noticedOn = null } = other.spec
  for (const commit of new Set(its.map((one) => one.commit))) {
    const there = (await votesOn(tx, draft)).filter((one) => one.commit === commit)
    const told = asWritten(draft, commit, by, { ...asVote(vote), meeting: other.spec.meeting, heldOn: other.spec.heldOn, minutes: other.spec.minutes, noticedOn, revision: other.revision, version: other.version })
    await keepVotes(tx, draft, commit, withTold(there, told), agreedTo(now, commit, there))
  }
  await tellOfReady(tx, draft)
}

/*
 * Catching up, and adopting.
 */

/**
 * Bring what has been adopted since into the draft. Where both changed the
 * same thing, `settled` says whose to keep; with any left unsaid, nothing is
 * done.
 *
 * It is a version of its own, saved whether or not the checks pass: until it
 * is, the draft does not have what it caught up with, and adopting it would
 * undo that. What they find is then put right like anything else.
 *
 * One that a service wrote to carry out a decision, and that has nothing left
 * in it by then, is over: what is in force says it already, or an officer
 * chose to keep all of that, which gives it up. Somebody's own is theirs to
 * give up, and says that nothing is left in it: see `nothingLeft`. Where what
 * was decided is still to come, it is left as it is until then.
 */
export const catchUp = async (tenant: string, id: string, by: string, settled: Record<string, Side>): Promise<void> => {
  const moved = await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    const { officer } = await mayWorkOn(tx, draft, by)
    const latest = await latestAdoption(tx, tenant)
    if (!latest || latest.commit === draft.base) return false
    if (draft.working) throw new DraftError('unsaved')
    let head = latest.commit
    let isOver = false
    // With nothing of its own yet, it simply starts from here instead.
    if (draft.head && draft.head !== draft.base) {
      const [mine, theirs] = [await handbookAt(tx, tenant, draft.head), await handbookAt(tx, tenant, latest.commit)]
      const base = await writtenOn(tx, tenant, draft.base, mine)
      const { handbook, conflicts } = onto(draft, theirs, base, mine, settled)
      if (conflicts.length > 0) throw new DraftError('conflicts')
      const isLeft = changesBetween(theirs, handbook).length > 0
      const isKept = Object.keys(settled).length > 0 && onto(draft, theirs, base, mine).conflicts.length > 0
      // It says something again once the documents say something else, and would be lost by then.
      if (!isLeft && !isKept && (await isStillToCome(tx, draft))) return false
      isOver = !isLeft && serviceBehind(draft.author) !== undefined && (officer || !isKept) && (await decisionsOn(tx, draft)).length > 0
      head = (await writeMerge(tx, draft, by, latest, handbook)).id
    }
    await tx
      .update(drafts)
      .set({ head, base: latest.commit, state: isOver ? 'closed' : 'open', reviewAt: null, readyTold: null, ...(await unannounced(tx, draft)), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    return !isOver
  })
  if (moved) await runChecks(tenant, id)
}

/**
 * Adopt a draft: it is what is in force from now on. Everything it takes is
 * worked out again here, under a lock on the documents, so nothing that
 * changed since the page was drawn slips through.
 *
 * Undefined for one that changes what the repository has. Everybody has agreed
 * to it, and nobody changes it any more; it is in force once the repository has
 * it and the site has been built again, which `pulls.ts` sees to.
 */
export const adopt = async (tenant: string, id: string, by: string): Promise<Adoption | undefined> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  // It can be what they voted on only since the day that they said.
  await (await import('./meeting-decisions.ts')).tellVotesOn(tenant, id)
  return putInForce(tenant, id, by, { decided: false })
}

/** Whether drafts can be promoted: only ever while developing, and never in a build, however it is configured. */
export const canPromote = (): boolean => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'

/**
 * Put a draft into force as if everybody had agreed to it, for trying things
 * out locally: what has not been saved is saved, and nobody is asked. The
 * checks still have to pass, since what is in force is what they compiled.
 *
 * What decides for real is for another service one day, where the members
 * meet: it would come in here, having counted the votes itself.
 */
export const promote = async (tenant: string, id: string, by: string): Promise<Adoption | undefined> => {
  if (!canPromote() || !(await standingOf(tenant, by)).drafts) throw new DraftError('not_allowed')
  const draft = await findDraft(tenant, id)
  if (!draft) throw new DraftError('not_found')
  if (draft.working) await saveVersion(tenant, id, by, { message: draft.title })
  else if (!draft.head || draft.head === draft.base) throw new DraftError('nothing_changed')
  await runChecks(tenant, id)
  return putInForce(tenant, id, by, { decided: true })
}

/** `decided` when whoever asks says it has been: otherwise it takes what it takes. */
const putInForce = async (tenant: string, id: string, by: string, { decided }: { decided: boolean }): Promise<Adoption | undefined> => {
  // Loaded once it is asked for: it works with drafts itself.
  const { begin, oneAtATime, settle } = await import('./in-turn.ts')
  let begun = 0
  const adopted = await (await db()).transaction(async (tx) => {
    // One adoption at a time on each site: the next waits, and then finds what is in force has moved.
    await oneAtATime(tx, tenant)
    const draft = await lockedDraft(tx, tenant, id)
    const progress = await progressIn(tx, draft)
    if (draft.state !== 'review' && !decided) throw new DraftError('not_in_review')
    if (draft.working) throw new DraftError('unsaved')
    if (progress.changed.length === 0) throw new DraftError('nothing_changed')
    if (progress.conflicts.length > 0) throw new DraftError('conflicts')
    if (!progress.checks?.passed) throw new DraftError('checks_failed', progress.checks?.report)
    if (!progress.ready && !decided) {
      const isUnvoted = progress.needs.some((need) => (need.kind === 'vote' || need.kind === 'members') && !need.met)
      throw new DraftError(isUnvoted && takenBackOf(draft.takenBack, draft.head, progress.vote).length > 0 ? 'vote_taken_back' : 'needs_not_met')
    }
    if (goesToRepository(progress.merged)) {
      await tx
        .update(drafts)
        .set({ state: 'approved', approvedBy: by, updatedAt: sql`now()` })
        .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
      return undefined
    }

    // Whatever has had its turn stays as it is, and what waited for this has its own from here.
    await settle(tx, tenant)
    const latest = await latestAdoption(tx, tenant)
    const commit = await writeCommit(tx, tenant, {
      tree: await writeFiles(tx, tenant, filesOf(progress.merged)),
      parents: [latest?.commit, draft.head].filter((parent): parent is string => Boolean(parent)),
      author: by,
      message: draft.title,
      // What the checks compiled, and no other.
      bundle: progress.checks.report.bundle,
    })
    const [adoption] = await tx
      .insert(adoptions)
      .values({
        tenant,
        number: (latest?.number ?? 0) + 1,
        commit: commit.id,
        draft: id,
        bundle: commit.bundle,
        adoptedBy: by,
      })
      .returning()
    await tx
      .update(drafts)
      .set({ state: 'adopted', updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    await dropNotice(tx, draft)
    await tellSigners(tx, tenant, progress.current, progress.merged, by)
    begun = await begin(tx, tenant, progress.merged)
    return adoption
  })
  if (begun > 0) await (await import('./meeting-decisions.ts')).carryBegun(tenant)
  return adopted
}
