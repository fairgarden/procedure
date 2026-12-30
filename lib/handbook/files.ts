import { createHash } from 'node:crypto'
import { Handbook } from './model.ts'

/**
 * The documents as files, the way git would keep them: a policy or a procedure
 * in each, so a change is to the one it is about and two drafts changing
 * different ones never meet.
 */

/** Each file's digest, by its path. */
export type Tree = Record<string, string>
export type Files = Record<string, unknown>

/** JSON with its keys in order, so the same content always has the same digest. */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : inner
  )

/** All of a digest, for what is signed. */
export const sha256Of = (value: unknown): string => createHash('sha256').update(canonical(value)).digest('hex')
export const digestOf = (value: unknown): string => sha256Of(value).slice(0, 40)

const MANY = { procedures: 'procedures', policies: 'policies', committees: 'committees', positions: 'positions', affiliations: 'affiliations', affiliates: 'affiliates', origins: 'origins' } as const

export const pathOf = (kind: keyof typeof MANY, id: string): string => `${MANY[kind]}/${id}.json`

/** Where the documents disagree with themselves: see `inconsistencies.ts`. */
export const INCONSISTENCIES = 'inconsistencies.json'

/** What was answered, which what it wrote already says: no change of its own. */
export const ANSWERS = 'answers.json'

/** What each basic and example wrote, for telling when one has been improved: no change of its own either. */
export const WRITTEN = 'written.json'

/** What of the documents is kept in the organization's repository: where a thing is kept, which changes nothing it says. */
export const REPOSITORY = 'repository.json'

/** What is kept with the documents and says nothing of its own, so is never a change to them. */
const BESIDE = new Set([ANSWERS, WRITTEN, REPOSITORY])
export const isBeside = (path: string): boolean => BESIDE.has(path) || [...BESIDE].some((file) => path.startsWith(`${file}/`))

export const filesOf = (handbook: Handbook): Files => ({
  'organization.json': handbook.organization,
  ...(handbook.bylaws.title !== undefined ? { 'bylaws/title.json': handbook.bylaws.title } : {}),
  'bylaws/articles.json': handbook.bylaws.articles,
  'bylaws/changes.json': handbook.bylaws.changes,
  ...(handbook.checklist ? { 'checklist.json': handbook.checklist } : {}),
  ...(handbook.inconsistencies ? { [INCONSISTENCIES]: handbook.inconsistencies } : {}),
  ...(handbook.answers ? { [ANSWERS]: handbook.answers } : {}),
  ...(handbook.written ? { [WRITTEN]: handbook.written } : {}),
  ...(handbook.repository ? { [REPOSITORY]: handbook.repository } : {}),
  'pnp/chapters.json': handbook.pnp.chapters,
  'pnp/changes.json': handbook.pnp.changes,
  ...Object.fromEntries(
    (Object.keys(MANY) as Array<keyof typeof MANY>).flatMap((kind) =>
      Object.entries(handbook[kind]).map(([id, value]) => [pathOf(kind, id), value])
    )
  ),
})

/** What one of the files has in it. Nothing, where there is no such file. */
export const fileIn = (handbook: Handbook, path: string): unknown => {
  const files = filesOf(handbook)
  return Object.hasOwn(files, path) ? files[path] : undefined
}

/** The documents with something else in one of the files they have, taken as it is: for working out what a part of a change says. */
export const withFile = (handbook: Handbook, path: string, content: unknown): Handbook => {
  const [folder, file] = path.replace(/\.json$/, '').split('/')
  if (file === undefined) return { ...handbook, [folder]: content }
  return { ...handbook, [folder]: { ...handbook[folder as 'bylaws' | 'pnp' | keyof typeof MANY], [file]: content } }
}

/** The documents again. Throws when what is kept is not something this release can read. */
export const handbookOf = (files: Files): Handbook => {
  const many = (kind: keyof typeof MANY) =>
    Object.fromEntries(
      Object.entries(files).flatMap(([path, value]) =>
        path.startsWith(`${MANY[kind]}/`) ? [[path.slice(MANY[kind].length + 1, -'.json'.length), value]] : []
      )
    )
  return Handbook.parse({
    organization: files['organization.json'],
    bylaws: {
      ...(files['bylaws/title.json'] !== undefined ? { title: files['bylaws/title.json'] } : {}),
      articles: files['bylaws/articles.json'],
      changes: files['bylaws/changes.json'],
    },
    pnp: { chapters: files['pnp/chapters.json'], changes: files['pnp/changes.json'] },
    procedures: many('procedures'),
    policies: many('policies'),
    committees: many('committees'),
    positions: many('positions'),
    affiliations: many('affiliations'),
    affiliates: many('affiliates'),
    origins: many('origins'),
    ...(files['checklist.json'] ? { checklist: files['checklist.json'] } : {}),
    ...(files[INCONSISTENCIES] ? { inconsistencies: files[INCONSISTENCIES] } : {}),
    ...(files[ANSWERS] ? { answers: files[ANSWERS] } : {}),
    ...(files[WRITTEN] ? { written: files[WRITTEN] } : {}),
    ...(files[REPOSITORY] ? { repository: files[REPOSITORY] } : {}),
  })
}

/**
 * Which files say something else. Not those that say nothing of their own: what
 * was answered can be written down another way, and mean the same. Most are the
 * very same, down to the order of what is in them, and need no closer look.
 */
export const differingIn = (before: Files, after: Files): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => !isBeside(path) && JSON.stringify(before[path]) !== JSON.stringify(after[path]) && canonical(before[path] ?? null) !== canonical(after[path] ?? null))

/** Whether both say the same, whatever either was written from. */
export const saysTheSame = (one: Handbook, other: Handbook): boolean => differingIn(filesOf(one), filesOf(other)).length === 0

export const treeOf = (files: Files): Tree =>
  Object.fromEntries(Object.entries(files).map(([path, content]) => [path, digestOf(content)]))

export const sameTree = (a: Tree, b: Tree): boolean => canonical(a) === canonical(b)

export type ChangeKind = 'added' | 'changed' | 'removed'
export type FileChange = { path: string; change: ChangeKind }

/** Which files differ from one version to the next, as somebody reading them would say it: what was answered, and what wrote what, are not. */
export const changedFiles = (before: Tree, after: Tree): FileChange[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap((path) => {
    if (before[path] === after[path] || isBeside(path)) return []
    return [{ path, change: before[path] === undefined ? 'added' : after[path] === undefined ? 'removed' : 'changed' } as const]
  })

const ARTICLES = 'bylaws/articles.json'
/** What it takes to change the bylaws: as numbers, which there are from the start. */
export const HOW_THEY_CHANGE = 'bylaws/changes.json'
const NO_ARTICLES = digestOf([])
const hasArticles = (tree: Tree): boolean => (tree[ARTICLES] ?? NO_ARTICLES) !== NO_ARTICLES

/**
 * The same, as somebody is told of it who decides it. With the first article
 * comes how the bylaws change from then on, which is new with it: blank
 * documents have numbers for that already, and nobody has decided them. And
 * with the last article it goes.
 */
export const filesToldOf = (before: Tree, after: Tree): FileChange[] => {
  const changes = changedFiles(before, after)
  const [had, has] = [hasArticles(before), hasArticles(after)]
  if (had === has) return changes
  const rule: FileChange = { path: HOW_THEY_CHANGE, change: has ? 'added' : 'removed' }
  return [...changes.filter(({ path }) => path !== HOW_THEY_CHANGE), rule].sort((a, b) => (a.path < b.path ? -1 : 1))
}
