import { and, desc, eq, gte, inArray, like, sql } from 'drizzle-orm'
import { capped } from './capped.ts'
import { db } from './db.ts'
import { pathOf } from './handbook/files.ts'
import type { Handbook, Id } from './handbook/model.ts'
import { dueIn, type KeptKind, type Upkeep } from './handbook/upkeep.ts'
import { adoptions, commits, drafts, keptUpdates } from './schema.ts'

/**
 * When each policy and procedure in force was last changed, and last looked
 * over. The first is in the versions there have been, which keep each file by
 * its digest; the second is a note kept for the site, of the very words that
 * were looked over: one that changes since has to be looked over anew.
 */

const LOOKED = 'looked:'
const keyOf = (path: string, digest: string) => `${LOOKED}${path}@${digest}`

/** A version that changed something, or brought it in. */
export interface Changed {
  number: number
  /** What it was drafted as. None, for one that came with an update of the site. */
  title: string | null
  adoptedAt: Date
  /** The draft it was. */
  draft: string
}

export interface LookedOver {
  by: string
  at: Date
}

/** What a version was drafted as: nothing, for one that came with an update of the site. */
const titleOf = sql<string | null>`case when ${drafts.kind} = 'repository' then null else ${drafts.title} end`

/** A version that changed a file, brought it in, or took it out: then it has no digest. */
interface Turn {
  number: number
  adoptedAt: Date
  digest: string | null
}

/** Every turn of each file there ever was, the latest last, by its path, up to a version. */
interface Turns {
  number: number
  commit: string
  of: ReadonlyMap<string, readonly Turn[]>
}
const known = new Map<string, Turns>()

/**
 * Each version lists every file it has, so going through them all takes longer
 * with each one that is adopted. A process does it once, and from then on goes
 * through only what was adopted since.
 */
const turnsIn = async (tenant: string): Promise<Turns> => {
  const before = known.get(tenant)
  const from = async (number: number) =>
    (await db())
      .select({ number: adoptions.number, commit: adoptions.commit, adoptedAt: adoptions.adoptedAt, tree: commits.tree })
      .from(adoptions)
      .innerJoin(commits, and(eq(commits.tenant, adoptions.tenant), eq(commits.id, adoptions.commit)))
      .where(and(eq(adoptions.tenant, tenant), gte(adoptions.number, number)))
      .orderBy(adoptions.number)
  let versions = await from(before?.number ?? 0)
  // Not the ones it went through: they were wiped, and started anew.
  const goesOn = before !== undefined && versions[0]?.commit === before.commit
  if (goesOn && versions.length === 1) return before
  if (before && !goesOn) versions = await from(0)
  const of = new Map(goesOn ? before.of : [])
  for (const { number, adoptedAt, tree } of versions.slice(goesOn ? 1 : 0)) {
    for (const path of new Set([...of.keys(), ...Object.keys(tree)])) {
      const turns = of.get(path) ?? []
      const digest = tree[path] ?? null
      if (digest !== (turns.at(-1)?.digest ?? null)) of.set(path, [...turns, { number, adoptedAt, digest }])
    }
  }
  const last = versions.at(-1)
  const now = { number: last?.number ?? 0, commit: last?.commit ?? '', of }
  known.set(tenant, now)
  capped(known, 200)
  return now
}

const turnsOf = async (tenant: string, path: string): Promise<readonly Turn[]> => (await turnsIn(tenant)).of.get(path) ?? []

/** Those versions, with what each was drafted as, the latest first. */
const versionsAt = async (tenant: string, numbers: readonly number[]): Promise<Changed[]> =>
  numbers.length === 0
    ? []
    : (await db())
        .select({ number: adoptions.number, title: titleOf, adoptedAt: adoptions.adoptedAt, draft: adoptions.draft })
        .from(adoptions)
        .innerJoin(drafts, and(eq(drafts.tenant, adoptions.tenant), eq(drafts.id, adoptions.draft)))
        .where(and(eq(adoptions.tenant, tenant), inArray(adoptions.number, [...numbers])))
        .orderBy(desc(adoptions.number))

const notesOf = async (tenant: string): Promise<Map<string, LookedOver>> =>
  new Map(
    (await (await db()).select().from(keptUpdates).where(and(eq(keptUpdates.tenant, tenant), like(keptUpdates.key, `${LOOKED}%`)))).map(({ key, keptBy, createdAt }) => [key, { by: keptBy, at: createdAt }])
  )

/** One policy's, or procedure's: each version that changed it, and who last said it is right as it is. */
export const upkeepOf = async (tenant: string, kind: KeptKind, id: Id): Promise<{ changes: Changed[]; looked?: LookedOver }> => {
  const path = pathOf(kind, id)
  const [turns, notes] = await Promise.all([turnsOf(tenant, path), notesOf(tenant)])
  const digest = turns.at(-1)?.digest
  return {
    changes: await versionsAt(tenant, turns.flatMap((turn) => (turn.digest === null ? [] : [turn.number]))),
    looked: digest ? notes.get(keyOf(path, digest)) : undefined,
  }
}

/** The last version one that is not in force any more was in, and the one it was taken out in. Nothing, for one there never was, or that is there still. */
export const goneFrom = async (tenant: string, kind: KeptKind, id: Id): Promise<{ last: Changed; out: Changed } | undefined> => {
  const turn = (await turnsOf(tenant, pathOf(kind, id))).at(-1)
  if (!turn || turn.digest !== null) return undefined
  // Each version is the one after the last.
  const [out, last] = await versionsAt(tenant, [turn.number, turn.number - 1])
  return out && last && { last, out }
}

/** What is worth looking over now. */
export const worthLookingOver = async (tenant: string, handbook: Handbook, now = new Date()): Promise<Upkeep[]> => {
  const [turns, notes] = await Promise.all([turnsIn(tenant), notesOf(tenant)])
  return dueIn(
    handbook,
    (path) => {
      const changed = turns.of.get(path)?.at(-1)
      if (!changed?.digest) return undefined
      const looked = notes.get(keyOf(path, changed.digest))
      return looked && looked.at > changed.adoptedAt ? looked.at : changed.adoptedAt
    },
    now
  )
}

/** Say that it is right as it is, today, as it was `seen`: false where that is not how it is. Nothing in it changes, so nobody has to agree to it. */
export const lookOver = async (tenant: string, by: string, kind: KeptKind, id: Id, seen: string): Promise<boolean> => {
  const path = pathOf(kind, id)
  const digest = (await turnsOf(tenant, path)).at(-1)?.digest
  if (!digest || digest !== seen) return false
  const createdAt = new Date()
  await (await db())
    .insert(keptUpdates)
    .values({ tenant, key: keyOf(path, digest), keptBy: by, createdAt })
    .onConflictDoUpdate({ target: [keptUpdates.tenant, keptUpdates.key], set: { keptBy: by, createdAt } })
  return true
}
