import { randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, lt } from 'drizzle-orm'
import { builtDocuments, organizationOf } from './built.ts'
import { db, type Executor } from './db.ts'
import { canonical, digestOf, handbookOf, REPOSITORY, treeOf, type Files, type Tree } from './handbook/files.ts'
import { emptyHandbook, FIRST_ADOPTION, Repository, type Handbook } from './handbook/model.ts'
import { asKept } from './handbook/repository.ts'
import { canPropose } from './propose.ts'
import { adoptions, commits, objects } from './schema.ts'

/** Reading the documents: at any version, and as they are in force; and keeping them. Changing them is `drafts.ts`'s, and `repository.ts`'s. */

export type Commit = typeof commits.$inferSelect
export type Adoption = typeof adoptions.$inferSelect

/**
 * The documents as they were last read, as JSON, by what is in them: every
 * page needs the ones in force, and the same digests are always the same
 * documents. Kept as text, so each reader has a copy of their own to change.
 */
const read = new Map<string, string>()
const MOST_READ = 40

export const readTree = async (executor: Executor, tenant: string, tree: Tree): Promise<Handbook> => {
  const key = `${tenant} ${digestOf(tree)}`
  const known = read.get(key)
  const handbook = known === undefined ? await fetchTree(executor, tenant, tree) : (JSON.parse(known) as Handbook)
  // The one read last goes last: what goes first is what nobody has asked for the longest.
  read.delete(key)
  read.set(key, known ?? JSON.stringify(handbook))
  if (read.size > MOST_READ) read.delete(read.keys().next().value!)
  return asReadHere(tenant, handbook)
}

/** What the documents don’t say themselves of the repository: whether a draft here can change what is kept there, and whether anybody can read it. */
export const asReadHere = async (tenant: string, handbook: Handbook): Promise<Handbook> => {
  if (handbook.repository) {
    if (canPropose()) handbook.repository.changeable = true
    const built = await builtDocuments()
    if (built && organizationOf(built, tenant)?.public) handbook.repository.public = true
  }
  return handbook
}

const fetchTree = async (executor: Executor, tenant: string, tree: Tree): Promise<Handbook> => {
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

/**
 * The blank slate that these documents were written on. It said once that a
 * change to the bylaws takes what the first adoption does. Documents that say
 * so still never chose it, and keep it: that is no change of theirs.
 */
export const blankUnder = ({ bylaws }: Handbook): Handbook => {
  const blank = emptyHandbook()
  if (canonical(bylaws.changes) === canonical(FIRST_ADOPTION)) blank.bylaws.changes = bylaws.changes
  return blank
}

/** What these documents were written on: those at a commit, or a blank slate before the first. */
export const writtenOn = async (executor: Executor, tenant: string, id: string | null, these: Handbook): Promise<Handbook> => (id === null ? blankUnder(these) : handbookAt(executor, tenant, id))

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

/** The version that was in force at a moment, which is the same one whenever it is asked. The database tells times more finely than anybody who is told one: a version's own moment is one it was in force at. */
export const versionAt = async (tenant: string, moment: Date): Promise<InForce | undefined> => {
  const database = await db()
  const [adoption] = await database
    .select()
    .from(adoptions)
    .where(and(eq(adoptions.tenant, tenant), lt(adoptions.adoptedAt, new Date(moment.getTime() + 1))))
    .orderBy(desc(adoptions.number))
    .limit(1)
  return adoption && { adoption, handbook: await handbookAt(database, tenant, adoption.commit) }
}

/*
 * Keeping files and commits.
 */

/** Keep these files, and say where each is. */
export const writeFiles = async (executor: Executor, tenant: string, given: Files): Promise<Tree> => {
  // Never whether it can be changed here: that is as the site is set up when it is read.
  const files = given[REPOSITORY] ? { ...given, [REPOSITORY]: asKept({ repository: Repository.parse(given[REPOSITORY]) }).repository } : given
  const tree = treeOf(files)
  const rows = Object.entries(files).map(([path, content]) => ({ tenant, hash: tree[path], content }))
  // Two files can hold the same thing, and one insert cannot name a row twice.
  const distinct = [...new Map(rows.map((row) => [row.hash, row])).values()]
  if (distinct.length > 0) await executor.insert(objects).values(distinct).onConflictDoNothing()
  return tree
}

export const writeCommit = async (
  executor: Executor,
  tenant: string,
  {
    contributors = [],
    group = null,
    ...said
  }: Pick<Commit, 'tree' | 'parents' | 'author' | 'message' | 'bundle'> & Partial<Pick<Commit, 'contributors' | 'group'>>
): Promise<Commit> => {
  const createdAt = new Date()
  const { tree, parents, author, message } = said
  const id = digestOf({ tree, parents, author, contributors, group, message, at: createdAt.toISOString() })
  const [commit] = await executor
    .insert(commits)
    .values({ tenant, id, ...said, contributors, group, createdAt })
    // The same words from the same version, by the same author at the same moment: that is one version, whoever keeps it twice.
    .onConflictDoUpdate({ target: [commits.tenant, commits.id], set: { id } })
    .returning()
  return commit
}

/** A draft's: short enough to say over the phone, and nothing to guess from. */
export const draftId = () => randomBytes(5).toString('hex')
