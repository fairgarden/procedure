import { and, desc, eq, inArray } from 'drizzle-orm'
import { db, type Executor } from './db.ts'
import { handbookOf, type Tree } from './handbook/files.ts'
import { emptyHandbook, type Handbook } from './handbook/model.ts'
import { adoptions, commits, objects } from './schema.ts'

/** Reading the documents: at any version, and as they are in force. Changing them is `drafts.ts`'s. */

export type Commit = typeof commits.$inferSelect
export type Adoption = typeof adoptions.$inferSelect

export const readTree = async (executor: Executor, tenant: string, tree: Tree): Promise<Handbook> => {
  const hashes = [...new Set(Object.values(tree))]
  const rows = await executor
    .select()
    .from(objects)
    .where(and(eq(objects.tenant, tenant), inArray(objects.hash, hashes)))
  const contents = new Map(rows.map(({ hash, content }) => [hash, content]))
  return handbookOf(
    Object.fromEntries(
      Object.entries(tree).map(([path, hash]) => {
        if (!contents.has(hash)) throw new Error(`${path} (${hash}) is missing from ${tenant}'s documents`)
        return [path, contents.get(hash)]
      })
    )
  )
}

export const findCommit = async (executor: Executor, tenant: string, id: string | null): Promise<Commit | undefined> => {
  if (id === null) return undefined
  const [commit] = await executor.select().from(commits).where(and(eq(commits.tenant, tenant), eq(commits.id, id)))
  return commit
}

/** The documents at a commit; a blank slate before the first. */
export const handbookAt = async (executor: Executor, tenant: string, id: string | null): Promise<Handbook> => {
  const commit = await findCommit(executor, tenant, id)
  return commit ? readTree(executor, tenant, commit.tree) : emptyHandbook()
}

export interface InForce {
  /** Undefined until something has been adopted. */
  adoption: Adoption | undefined
  handbook: Handbook
}

export const latestAdoption = async (executor: Executor, tenant: string): Promise<Adoption | undefined> => {
  const [latest] = await executor
    .select()
    .from(adoptions)
    .where(eq(adoptions.tenant, tenant))
    .orderBy(desc(adoptions.number))
    .limit(1)
  return latest
}

export const inForce = async (tenant: string): Promise<InForce> => {
  const database = await db()
  const adoption = await latestAdoption(database, tenant)
  return { adoption, handbook: await handbookAt(database, tenant, adoption?.commit ?? null) }
}

/** A version that was in force, by its number. */
export const versionOf = async (tenant: string, number: number): Promise<InForce | undefined> => {
  const database = await db()
  const [adoption] = await database
    .select()
    .from(adoptions)
    .where(and(eq(adoptions.tenant, tenant), eq(adoptions.number, number)))
  return adoption && { adoption, handbook: await handbookAt(database, tenant, adoption.commit) }
}
