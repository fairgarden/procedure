import { and, desc, eq, like, sql } from 'drizzle-orm'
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
}

export interface LookedOver {
  by: string
  at: Date
}

const versionsOf = async (tenant: string) =>
  (await db())
    .select({ number: adoptions.number, adoptedAt: adoptions.adoptedAt, title: sql<string | null>`case when ${drafts.kind} = 'repository' then null else ${drafts.title} end`, tree: commits.tree })
    .from(adoptions)
    .innerJoin(drafts, and(eq(drafts.tenant, adoptions.tenant), eq(drafts.id, adoptions.draft)))
    .innerJoin(commits, and(eq(commits.tenant, adoptions.tenant), eq(commits.id, adoptions.commit)))
    .where(eq(adoptions.tenant, tenant))
    .orderBy(desc(adoptions.number))

type Versions = Awaited<ReturnType<typeof versionsOf>>

/** The versions that changed it, the latest first, up to the one that brought it in. */
const changesTo = (versions: Versions, path: string): Changed[] =>
  versions.flatMap(({ number, title, adoptedAt, tree }, index) => (tree[path] !== undefined && tree[path] !== versions[index + 1]?.tree[path] ? [{ number, title, adoptedAt }] : []))

const notesOf = async (tenant: string): Promise<Map<string, LookedOver>> =>
  new Map(
    (await (await db()).select().from(keptUpdates).where(and(eq(keptUpdates.tenant, tenant), like(keptUpdates.key, `${LOOKED}%`)))).map(({ key, keptBy, createdAt }) => [key, { by: keptBy, at: createdAt }])
  )

/** One policy's, or procedure's: each version that changed it, and who last said it is right as it is. */
export const upkeepOf = async (tenant: string, kind: KeptKind, id: Id): Promise<{ changes: Changed[]; looked?: LookedOver }> => {
  const [versions, notes] = await Promise.all([versionsOf(tenant), notesOf(tenant)])
  const path = pathOf(kind, id)
  const digest = versions[0]?.tree[path]
  return { changes: changesTo(versions, path), looked: digest === undefined ? undefined : notes.get(keyOf(path, digest)) }
}

/** The last version one that is not in force any more was in, and the one it was taken out in. Nothing, for one there never was, or that is there still. */
export const goneFrom = async (tenant: string, kind: KeptKind, id: Id): Promise<{ last: Changed; out: Changed } | undefined> => {
  const versions = await versionsOf(tenant)
  const at = versions.findIndex(({ tree }) => tree[pathOf(kind, id)] !== undefined)
  if (at < 1) return undefined
  const [last, out] = [versions[at], versions[at - 1]].map(({ number, title, adoptedAt }) => ({ number, title, adoptedAt }))
  return { last, out }
}

/** What is worth looking over now. */
export const worthLookingOver = async (tenant: string, handbook: Handbook, now = new Date()): Promise<Upkeep[]> => {
  const [versions, notes] = await Promise.all([versionsOf(tenant), notesOf(tenant)])
  if (versions.length === 0) return []
  return dueIn(
    handbook,
    (path) => {
      const digest = versions[0].tree[path]
      const [changed] = changesTo(versions, path)
      if (digest === undefined || !changed) return undefined
      const looked = notes.get(keyOf(path, digest))
      return looked && looked.at > changed.adoptedAt ? looked.at : changed.adoptedAt
    },
    now
  )
}

/** Say that it is right as it is, today, as it was `seen`: false where that is not how it is. Nothing in it changes, so nobody has to agree to it. */
export const lookOver = async (tenant: string, by: string, kind: KeptKind, id: Id, seen: string): Promise<boolean> => {
  const [latest] = await versionsOf(tenant)
  const path = pathOf(kind, id)
  const digest = latest?.tree[path]
  if (digest === undefined || digest !== seen) return false
  const createdAt = new Date()
  await (await db())
    .insert(keptUpdates)
    .values({ tenant, key: keyOf(path, digest), keptBy: by, createdAt })
    .onConflictDoUpdate({ target: [keptUpdates.tenant, keptUpdates.key], set: { keptBy: by, createdAt } })
  return true
}
