import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, isNull, ne, or, sql, getTableColumns } from 'drizzle-orm'
import { keepBundle } from './bundles.ts'
import { db, type Executor } from './db.ts'
import { draftId, findCommit, handbookAt, latestAdoption, readTree, writeCommit, writeFiles, type Adoption, type Commit } from './documents.ts'
import { needsOf, type Need } from './handbook/approval.ts'
import { touchedBy, type Touched } from './handbook/changes.ts'
import { signedOnto } from './handbook/agreed.ts'
import { bindingsIn, signedAsIn } from './handbook/bindings.ts'
import { check, type Checked, type Report } from './handbook/checks.ts'
import { canonical, changedFiles, digestOf, filesOf, handbookOf, sameTree, treeOf, type ChangeKind, type Files } from './handbook/files.ts'
import { linesIn } from './handbook/line-ends.ts'
import { committeesNow, keepListed } from './handbook/committee-list.ts'
import { keepInStep, stepOf } from './handbook/in-step.ts'
import { retitled } from './handbook/checklist.ts'
import { mergeHandbooks, type Conflict, type Side } from './handbook/merge.ts'
import { emptyHandbook, type Handbook } from './handbook/model.ts'
import { asInRepository, changedInRepository, goesToRepository } from './handbook/repository.ts'
import type { GroupRef } from './groups.ts'
import { bodiesOn, rosterOf, standingOf, worksOn, type Standing } from './people.ts'
import { adoptions, checkRuns, commits, drafts, pulls, reviews, votes, type Draft, type DraftKind, type DraftState, type Verdict } from './schema.ts'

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
export type RecordedVote = typeof votes.$inferSelect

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
  | 'in_review'
  | 'needs_not_met'
  | 'in_repository'
  | 'on_its_way'
  | 'unknown_key'
  | 'signs_there'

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
    for (const { change } of changedFiles(rows[index + 1]?.tree ?? {}, tree)) changed[change] += 1
    return { ...adoption, title, changed }
  })
}

/*
 * Drafts.
 */

export const createDraft = async (
  tenant: string,
  author: string,
  { title, summary, groups = [], kind, via }: { title: string; summary?: string | null; groups?: GroupRef[]; kind?: DraftKind; via?: Draft['via'] },
  executor?: Executor
): Promise<Draft> => {
  const database = executor ?? (await db())
  if (!(await standingOf(tenant, author, database)).drafts) throw new DraftError('not_allowed')
  const base = (await latestAdoption(database, tenant))?.commit ?? null
  const [draft] = await database
    .insert(drafts)
    .values({ tenant, id: draftId(), title, summary: summary ?? null, author, groups, head: base, base, ...(kind ? { kind } : {}), ...(via ? { via } : {}) })
    .returning()
  return draft
}

export const UNDERWAY: DraftState[] = ['open', 'review', 'approved']
export const OVER: DraftState[] = ['adopted', 'closed']

// A version that came with a deployment is on the page of versions, and was never anybody's draft.
const somebodysDrafts = (tenant: string, states: DraftState[]) => and(eq(drafts.tenant, tenant), inArray(drafts.state, states), or(isNull(drafts.kind), ne(drafts.kind, 'repository')))

export const draftsOf = async (tenant: string, states: DraftState[] = UNDERWAY, { limit, offset = 0 }: { limit?: number; offset?: number } = {}): Promise<Draft[]> => {
  // By their ids too: two changed at once are never on both pages, or on neither.
  const found = (await db()).select().from(drafts).where(somebodysDrafts(tenant, states)).orderBy(desc(drafts.updatedAt), drafts.id)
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
export const draftHandbook = async (draft: Draft): Promise<Handbook> => {
  const database = await db()
  return draft.working ? readTree(database, draft.tenant, draft.working) : handbookAt(database, draft.tenant, draft.head)
}

/** The documents in force that the draft started from, or last caught up with: what it changes. */
export const baseHandbook = async (draft: Pick<Draft, 'tenant' | 'base'>): Promise<Handbook> => handbookAt(await db(), draft.tenant, draft.base)

/** The draft's documents as last saved. */
export const savedHandbook = async (draft: Draft): Promise<Handbook> => handbookAt(await db(), draft.tenant, draft.head)

/** One version of a draft somebody saved: what is in it is read only when it is opened. */
export type Saved = Omit<Commit, 'tree' | 'bundle'>
const MOST_SAVED = 200

/** The versions saved in a draft, the latest first, as far back as the version in force it started from. */
export const historyOf = async ({ tenant, head }: Pick<Draft, 'tenant' | 'head'>): Promise<Saved[]> => {
  if (!head) return []
  const database = await db()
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
    const [before, committees] = [stepOf(handbook), committeesNow(handbook)]
    const had = Object.fromEntries(Object.entries(filesOf(handbook)).map(([path, content]) => [path, canonical(content)]))
    const result = change(handbook)
    // How the bylaws change is said twice: whichever was changed, the other says the same.
    keepInStep(handbook, before)
    keepListed(handbook, committees)
    // Whatever asked for it: what the repository has is changed there.
    if (!handbook.repository?.changeable && changedInRepository(handbook).length > 0) throw new DraftError('in_repository')
    // Read back as it will be: what does not fit the model is refused here rather than kept.
    // Nor is anything signed in a draft, by whoever writes it or an agent: see `signatures.ts`.
    const kept = bindingsIn(handbook).some(({ binds }) => binds.signings) ? signedAsIn(handbook, await handbookAt(tx, tenant, draft.base)) : handbook
    const tree = await writeFiles(tx, tenant, asItWas(had, filesOf(handbookOf(filesOf(kept)))))
    const unchanged = sameTree(tree, saved ?? treeOf(filesOf(emptyHandbook())))
    // A title the checklist gave follows what the draft checks off of it.
    const title = draft.kind === 'checklist' ? retitled(draft.title, handbook, await handbookAt(tx, tenant, draft.base)) : draft.title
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

/**
 * What it is about, who works on it, and from when it counts. That last is a
 * part of what is agreed to: it stands while the draft is in review, and
 * changing it starts over whatever was said and voted of it.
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
    if (moved && draft.head) {
      await tx.delete(votes).where(and(eq(votes.tenant, tenant), eq(votes.draft, id), eq(votes.commit, draft.head)))
      await tx.delete(reviews).where(and(eq(reviews.tenant, tenant), eq(reviews.draft, id), eq(reviews.commit, draft.head)))
    }
    await tx
      .update(drafts)
      .set({
        title,
        summary,
        groups,
        effectiveOn: on,
        ...(moved ? { announcedCommit: null, announcedAt: null, scopeBy: null } : {}),
        // Named by somebody now, and theirs from here on: it no longer follows the checklist.
        ...(draft.kind === 'checklist' && title !== draft.title ? { kind: null } : {}),
        updatedAt: sql`now()`,
      })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** Put a version in front of the members: their notice of it starts now, unless they have had it since before. */
const announced = (draft: Draft, commit: string): Partial<typeof drafts.$inferInsert> =>
  draft.announcedCommit === commit
    ? {}
    : { priorCommit: draft.announcedCommit, priorAt: draft.announcedAt, announcedCommit: commit, announcedAt: new Date(), scopeBy: null }

/**
 * Say that what has changed since a draft was announced goes no further than
 * what was: the members could have seen it coming, so the notice they had
 * still counts. An officer says so, as whoever runs a meeting would, where any
 * two members can ask the meeting itself instead.
 */
export const ruleWithinNotice = async (tenant: string, id: string, by: string, seen: string): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (draft.head !== seen || draft.announcedCommit !== seen) throw new DraftError('changed_meanwhile')
    if (!draft.priorAt) throw new DraftError('nothing_changed')
    await tx
      .update(drafts)
      .set({ announcedAt: draft.priorAt, scopeBy: by, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** The draft's documents as they were last announced, before what has been changed since. */
export const announcedHandbook = async (draft: Draft): Promise<Handbook | undefined> =>
  draft.priorCommit ? handbookAt(await db(), draft.tenant, draft.priorCommit) : undefined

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
    await tx
      .update(drafts)
      .set({ head: saved.id, working: null, editors: [], ...(now.state === 'review' ? announced(now, saved.id) : {}), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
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
  conflicts: Conflict[]
}

/**
 * A draft on what is in force now. What the repository has is as it is there,
 * on every side, where nobody here can change it: it changed there, and is not
 * for anybody here to settle. So is what has been signed meanwhile.
 */
const mergeOnto = (current: Handbook, base: Handbook, mine: Handbook, settled?: Record<string, Side>) => {
  const [was, is] = [signedAsIn(base, current), signedAsIn(mine, current)]
  return current.repository?.changeable ? mergeHandbooks(was, is, current, settled) : mergeHandbooks(asInRepository(was, current), asInRepository(is, current), current, settled)
}

/** One that is only signatures is nothing else on it either. */
const onto = ({ kind }: Pick<Draft, 'kind'>, ...[current, base, mine, settled]: Parameters<typeof mergeOnto>): ReturnType<typeof mergeOnto> =>
  kind === 'signatures' ? { handbook: signedOnto(base, mine, current), conflicts: [] } : mergeOnto(current, base, mine, settled)

const prospectOf = async (executor: Executor, draft: Draft): Promise<Prospect> => {
  const { tenant } = draft
  const latest = await latestAdoption(executor, tenant)
  const current = await handbookAt(executor, tenant, latest?.commit ?? null)
  const mine = await handbookAt(executor, tenant, draft.head)
  if ((latest?.commit ?? null) === draft.base) return { draft, latest, current, merged: mine, conflicts: [] }
  const base = await handbookAt(executor, tenant, draft.base)
  const { handbook, conflicts } = onto(draft, current, base, mine)
  return { draft, latest, current, merged: handbook, conflicts }
}

/** A draft as it is now, typed or saved, on what is in force now: what `pulls.ts` proposes to the repository. */
export const onWhatIsInForce = async (draft: Draft): Promise<{ current: Handbook; merged: Handbook; conflicts: Conflict[]; latest: Adoption | undefined }> => {
  const database = await db()
  const latest = await latestAdoption(database, draft.tenant)
  const current = await handbookAt(database, draft.tenant, latest?.commit ?? null)
  const mine = draft.state === 'open' ? await draftHandbook(draft) : await savedHandbook(draft)
  if ((latest?.commit ?? null) === draft.base) return { current, merged: mine, conflicts: [], latest }
  const { handbook, conflicts } = onto(draft, current, await baseHandbook(draft), mine)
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
  if (by && !(await standingOf(tenant, by)).drafts) throw new DraftError('not_allowed')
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
  return run
}

/** Everything about where a draft has got to: what it changes, what the checks said, what it still takes. */
export interface Progress {
  draft: Draft
  /** What is in force now; undefined until something has been. */
  inForce: Adoption | undefined
  current: Handbook
  /** The draft's last saved version, as it would be adopted. */
  merged: Handbook
  conflicts: Conflict[]
  touched: Touched
  changed: ReturnType<typeof changedFiles>
  /** The checks of this version on what is in force now. Undefined when something was adopted since: run them again. */
  checks: CheckRun | undefined
  reviews: Review[]
  vote: RecordedVote | undefined
  needs: Need[]
  /** Whether it can be adopted as it is. */
  ready: boolean
}

const progressIn = async (executor: Executor, draft: Draft, now = new Date()): Promise<Progress> => {
  const { tenant } = draft
  const { latest, current, merged, conflicts } = await prospectOf(executor, draft)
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
  const [vote] = draft.head
    ? await executor
        .select()
        .from(votes)
        .where(and(eq(votes.tenant, tenant), eq(votes.draft, draft.id), eq(votes.commit, draft.head)))
    : []

  // Notice is of the words that would be adopted: a version saved since starts it again, unless it stays within them.
  const noticeFrom = draft.state !== 'review' || !head ? null : draft.announcedCommit === head.id ? draft.announcedAt : draft.reviewAt
  const needs = needsOf({
    inForce: current,
    touched,
    // Whoever started it, and whoever's words the last version is: neither is the other pair of eyes.
    authors: new Set([draft.author, ...(head && head.id !== draft.base ? [head.author] : [])]),
    roster: await rosterOf(tenant, executor),
    reviews: all.filter(({ commit }) => commit === draft.head).map(({ person, verdict, createdAt }) => ({ person, verdict, at: createdAt })),
    vote,
    noticeFrom,
    referred: new Map(draft.referrals.map(({ from, to }) => [from, to])),
    effectiveOn: draft.effectiveOn,
    now,
  })
  const changed = changedFiles(treeOf(filesOf(current)), treeOf(filesOf(merged)))
  return {
    draft,
    inForce: latest,
    current,
    merged,
    conflicts,
    touched,
    changed,
    checks,
    reviews: all,
    vote,
    needs,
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

export const progressOf = async (draft: Draft): Promise<Progress> => progressIn(await db(), draft)

/*
 * Review.
 */

/** Put the last saved version in front of whoever has to approve it. */
export const askForReview = async (tenant: string, id: string, by: string): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await mayWorkOn(tx, draft, by)
    if (draft.working) throw new DraftError('unsaved')
    if (!draft.head || draft.head === draft.base) throw new DraftError('nothing_changed')
    const { checks } = await progressIn(tx, draft)
    if (!checks?.passed) throw new DraftError('checks_failed', checks?.report)
    await tx
      .update(drafts)
      .set({ state: 'review', reviewAt: sql`now()`, ...announced(draft, draft.head), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** Take it back to work on, or give it up. */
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

export const setState = async (tenant: string, id: string, by: string, state: 'open' | 'closed'): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id, { approved: true })
    const { officer } = await mayWorkOn(tx, draft, by)
    // Taking it back is the group's to do; giving it up, its author's. Once it is agreed to, either is an officer's.
    if ((state === 'closed' && draft.author !== by && !officer) || (draft.state === 'approved' && !officer)) throw new DraftError('not_allowed')
    if (draft.state === 'approved') {
      const [pull] = await tx.select({ mergedAt: pulls.mergedAt }).from(pulls).where(and(eq(pulls.tenant, tenant), eq(pulls.draft, id)))
      // The repository has it: the next site built is built with it.
      if (pull?.mergedAt) throw new DraftError('on_its_way')
    }
    await tx
      .update(drafts)
      .set({ state, reviewAt: null, approvedBy: null, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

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
  })
}

/** Write down how the members voted. Officers only, the secretary most often; put right by writing it down again. */
export const recordVote = async (
  tenant: string,
  id: string,
  by: string,
  { seen, ...vote }: Pick<RecordedVote, 'heldOn' | 'inFavor' | 'against' | 'abstained' | 'entitled' | 'minutes'> & Partial<Pick<RecordedVote, 'agreedOn'>> & { seen: string }
): Promise<void> => {
  if (!(await standingOf(tenant, by)).officer) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (draft.state !== 'review') throw new DraftError('not_in_review')
    if (draft.head !== seen) throw new DraftError('changed_meanwhile')
    const values = { ...vote, recordedBy: by, createdAt: new Date() }
    await tx
      .insert(votes)
      .values({ tenant, draft: id, commit: seen, ...values })
      .onConflictDoUpdate({ target: [votes.tenant, votes.draft, votes.commit], set: values })
  })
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
 */
export const catchUp = async (tenant: string, id: string, by: string, settled: Record<string, Side>): Promise<void> => {
  const moved = await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await mayWorkOn(tx, draft, by)
    const latest = await latestAdoption(tx, tenant)
    if (!latest || latest.commit === draft.base) return false
    if (draft.working) throw new DraftError('unsaved')
    let head = latest.commit
    // With nothing of its own yet, it simply starts from here instead.
    if (draft.head && draft.head !== draft.base) {
      const [base, mine, theirs] = [
        await handbookAt(tx, tenant, draft.base),
        await handbookAt(tx, tenant, draft.head),
        await handbookAt(tx, tenant, latest.commit),
      ]
      const { handbook, conflicts } = onto(draft, theirs, base, mine, settled)
      if (conflicts.length > 0) throw new DraftError('conflicts')
      const merge = await writeCommit(tx, tenant, {
        tree: await writeFiles(tx, tenant, filesOf(handbook)),
        parents: [draft.head, latest.commit],
        author: by,
        message: `Caught up with version ${latest.number}`,
        bundle: null,
      })
      head = merge.id
    }
    await tx
      .update(drafts)
      .set({ head, base: latest.commit, state: 'open', reviewAt: null, updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
    return true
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
  return (await db()).transaction(async (tx) => {
    // One adoption at a time on each site: the next waits, and then finds what is in force has moved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:adopt:${tenant}`}, 0))`)
    const draft = await lockedDraft(tx, tenant, id)
    const progress = await progressIn(tx, draft)
    if (draft.state !== 'review' && !decided) throw new DraftError('not_in_review')
    if (draft.working) throw new DraftError('unsaved')
    if (progress.changed.length === 0) throw new DraftError('nothing_changed')
    if (progress.conflicts.length > 0) throw new DraftError('conflicts')
    if (!progress.checks?.passed) throw new DraftError('checks_failed', progress.checks?.report)
    if (!progress.ready && !decided) throw new DraftError('needs_not_met')
    if (goesToRepository(progress.merged)) {
      await tx
        .update(drafts)
        .set({ state: 'approved', approvedBy: by, updatedAt: sql`now()` })
        .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
      return undefined
    }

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
    return adoption
  })
}
