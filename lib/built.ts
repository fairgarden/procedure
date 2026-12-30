import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import type { Handbook } from './handbook/model.ts'

/**
 * What a site was built with, here in the project the service runs from:
 *
 * - `documents.json`: the documents an organization keeps in its repository,
 *   each organization's there are, with those of each organization it follows.
 *   `repository.ts` puts them in force.
 * - Their policies, compiled, each under its digest, so that one a site
 *   adopted is run straight from the build rather than fetched from storage.
 *   The same documents always compile to the same bytes, so a digest names
 *   the same bundle either way, and each is checked against it first.
 * - `consistent.wasm`: procedure's own checks of whether policies agree with
 *   one another, compiled. See `handbook/consistent.ts`.
 * - `deployed.json`: when this deployment was made, and from which commit, which
 *   a build cannot say, since a cached one may be from long before. `fg-dist
 *   migrate --build` writes it, on every deployment.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Where they are, inside the project: written at build, ignored by git. */
export const BUILT = '.handbook'
const DOCUMENTS = 'documents.json'
const BUILT_RULES = 'consistent.wasm'
/** Named in package.json as well, for `fg-dist` to find. */
const DEPLOYED = 'deployed.json'

const DIGEST = /^[a-f0-9]{64}$/

/** The bundle with that digest, if the site was built with it. */
export const builtBundle = (digest: string): Uint8Array | undefined => {
  if (!DIGEST.test(digest)) return undefined
  try {
    // A literal path from the project's root, so the bundler keeps the folder with the server.
    return new Uint8Array(readFileSync(path.join(process.cwd(), '.handbook', `${digest}.tar.gz`)))
  } catch {
    return undefined
  }
}

/** A compiled policy among those a site was built with. */
export interface BuiltBundle {
  digest: string
  revision: string
}

/** Another organization's documents, which one here follows: a land trust's, for each of its gardens. */
export interface FollowedDocuments {
  /** What the documents that follow it call it: its namespace, `mlt`. */
  id: string
  name: string
  /** Where they are kept. */
  url?: string
  handbook: Handbook
  bundle: BuiltBundle | null
}

/** One organization's documents, as its repository has them. */
export interface OrganizationDocuments {
  /** The tenants they are for, where a repository has several organizations'; every tenant's, where it does not say. */
  tenants: string[] | null
  url?: string
  /** Whether anybody can read them there: a repository that is public. */
  public?: true
  digest: string
  handbook: Handbook
  /** Null where nothing in them decides anything. */
  bundle: BuiltBundle | null
  /** Those of each organization it follows, the nearest first. */
  follows: FollowedDocuments[]
  /** The files these were read from, for proposing a change to them: see `pulls.ts`. */
  kept?: KeptAt
  /** Where each of those has its own service, by what these documents call it: its `parents.json`. */
  parents?: Record<string, ParentAddress>
}

/** Where in its repository an organization's documents are, and as of which commit a site was built with them. */
export interface KeptAt {
  commit: string
  /** `policies`, or `policies/serenity`, from the repository's root. */
  folder: string
  /** Its `.manifest`, which one organization of several shares with the others. */
  manifest: string
}

/** Where an organization's documents come from, as they are adopted there: see `parents.ts`. */
export interface ParentAddress {
  /** Its procedure service. */
  url: string
  /**
   * The moment to go by its documents as of, RFC 3339: the ones in force
   * there then, whatever it adopts later. Without one, they are the copy this
   * repository has.
   */
  asOf?: string
}

export interface BuiltDocuments {
  /** When the site was deployed with them, or where nothing says, when they were built: of two deployments, the later one's are the ones in force. */
  builtAt: string
  organizations: OrganizationDocuments[]
}

/**
 * Where an organization keeps its documents in a distribution: its
 * `policies/`, with the rest of its policy, built into the one bundle every
 * service runs.
 */
export const FOLDER = 'policies'
export const ORGANIZATION = 'organization.rego'

/**
 * Each organization's documents in a distribution's `policies/`: the folder
 * itself, or, where one distribution serves several organizations, a folder of
 * it for each. Either has an `organization.rego`.
 */
export const organizationFolders = (folder: string): string[] => {
  if (existsSync(path.join(folder, ORGANIZATION))) return [folder]
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .map((entry) => path.join(folder, entry.name))
    .filter((dir) => existsSync(path.join(dir, ORGANIZATION)))
    .sort()
}

/** The `policies/` with documents in it nearest above `from`, found on disk: a build host may have no git. */
export const findFolder = (from: string): string | undefined => {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const folder = path.join(dir, FOLDER)
    if (organizationFolders(folder).length > 0) return folder
    if (path.dirname(dir) === dir) return undefined
  }
}

/** Where the documents in a folder say they are kept: the `source` its `.manifest` names. */
const sourceIn = (files: ReadonlyMap<string, string>): string | undefined => {
  try {
    const { source } = (JSON.parse(files.get('.manifest') ?? '{}') as { metadata?: { source?: unknown } }).metadata ?? {}
    return typeof source === 'string' && /^https?:\/\//.test(source) ? source : undefined
  } catch {
    return undefined
  }
}

const PARENTS = 'parents.json'

const isAddress = (url: unknown): url is string => typeof url === 'string' && /^https?:\/\//.test(url) && URL.canParse(url)

/** What a folder's `parents.json` says, where it has one. Throws for one that cannot be used: a build should say so. */
const parentsIn = (files: ReadonlyMap<string, string>, dir: string): Record<string, ParentAddress> | undefined => {
  const text = files.get(PARENTS)
  if (text === undefined) return undefined
  const file = path.join(dir, PARENTS)
  const wrong = (what: string) => new Error(`${file}: ${what} It is written {"mlt": {"url": "https://trust.example/procedure", "asOf": "2026-12-21T00:00:00Z"}}.`)
  let given: unknown
  try {
    given = JSON.parse(text)
  } catch {
    throw wrong('it is not JSON.')
  }
  if (typeof given !== 'object' || given === null || Array.isArray(given)) throw wrong('it names no organizations.')
  return Object.fromEntries(
    Object.entries(given as Record<string, Record<string, unknown> | null>).map(([id, said]) => {
      const { url, asOf } = said ?? {}
      if (!isAddress(url)) throw wrong(`${id} has no "url".`)
      if (asOf !== undefined && (typeof asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(asOf) || Number.isNaN(Date.parse(asOf)))) throw wrong(`${id} has an "asOf" that is no moment.`)
      return [id, { url: url.replace(/\/+$/, ''), ...(asOf ? { asOf: new Date(asOf).toISOString() } : {}) }]
    })
  )
}

/** What git says of a folder; undefined where there is no git, or it is nobody's repository. */
const git = (dir: string, ...args: string[]): string | undefined => {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined
  } catch {
    return undefined
  }
}

/** Where a folder of documents is in its repository. Vercel says which commit it builds; anywhere else, git does. */
const keptAt = (dir: string, folder: string): KeptAt | undefined => {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.trim() || git(dir, 'rev-parse', 'HEAD')
  if (!commit || !/^[a-f0-9]{40}$/.test(commit)) return undefined
  // Where a host builds without git, `policies/` is at the root, as a distribution has it.
  const root = git(dir, 'rev-parse', '--show-toplevel') ?? path.dirname(folder)
  const from = (at: string) => path.relative(root, at).split(path.sep).join('/')
  return { commit, folder: from(realpathSync(dir)), manifest: from(path.join(realpathSync(existsSync(path.join(dir, '.manifest')) ? dir : folder), '.manifest')) }
}

/** Every folder of documents one follows, and those they follow, the nearest first; each once. */
const readFollowed = async (dir: string, handbook: Handbook, seen: Set<string>): Promise<Omit<FollowedDocuments, 'bundle'>[]> => {
  const [{ readFolder }, { handbookFromFolder }] = await Promise.all([import('./export.ts'), import('./handbook/folder.ts')])
  const found: Omit<FollowedDocuments, 'bundle'>[] = []
  const further: Omit<FollowedDocuments, 'bundle'>[] = []
  for (const origin of Object.values(handbook.origins)) {
    if (origin.kind !== 'parent' || !origin.folder) continue
    const at = path.resolve(dir, origin.folder)
    if (seen.has(at)) continue
    seen.add(at)
    if (!existsSync(path.join(at, ORGANIZATION))) {
      throw new Error(
        `${path.join(dir, ORGANIZATION)} follows ${origin.name}, whose documents are not at ${at}: is its submodule checked out? (git submodule update --init --recursive)`
      )
    }
    const files = readFolder(at)
    const theirs = handbookFromFolder(files)
    const url = sourceIn(files)
    found.push({ id: origin.id, name: origin.name, ...(url ? { url } : {}), handbook: theirs })
    further.push(...(await readFollowed(at, theirs, seen)))
  }
  return [...found, ...further]
}

/** Every organization's documents in a `policies/`, compiled into `into`. Throws where any cannot be read or compiled. */
const buildDocuments = async (folder: string, into: string): Promise<OrganizationDocuments[]> => {
  const [{ isPublic }, { readFolder }, { handbookFromFolder }, { compileHandbook }, { repositoryDigest }] = await Promise.all([
    import('@fairgarden/policy/build'),
    import('./export.ts'),
    import('./handbook/folder.ts'),
    import('./handbook/compile.ts'),
    import('./handbook/repository.ts'),
  ])
  mkdirSync(into, { recursive: true })
  // One that several follow is compiled once.
  const compiled = new Map<string, Promise<BuiltBundle | null>>()
  const bundleOf = (handbook: Handbook): Promise<BuiltBundle | null> => {
    const key = repositoryDigest(handbook)
    const compiling =
      compiled.get(key) ??
      compileHandbook(handbook).then(({ archive, digest, revision }) => {
        if (!archive) return null
        writeFileSync(path.join(into, `${digest}.tar.gz`), archive)
        return { digest, revision }
      })
    compiled.set(key, compiling)
    return compiling
  }

  const organizations: OrganizationDocuments[] = []
  for (const dir of organizationFolders(folder)) {
    const files = readFolder(dir)
    const handbook = handbookFromFolder(files)
    const url = sourceIn(files)
    const parents = parentsIn(files, dir)
    const kept = keptAt(dir, folder)
    const follows: FollowedDocuments[] = []
    for (const followed of await readFollowed(dir, handbook, new Set([dir]))) follows.push({ ...followed, bundle: await bundleOf(followed.handbook) })
    organizations.push({
      tenants: handbook.organization.tenants ?? null,
      ...(url ? { url } : {}),
      ...((await isPublic(dir, url)) ? { public: true as const } : {}),
      digest: repositoryDigest(handbook),
      handbook,
      bundle: await bundleOf(handbook),
      follows,
      ...(kept ? { kept } : {}),
      ...(parents ? { parents } : {}),
    })
  }
  return organizations
}

/** Whole or not at all: a service reading it meanwhile never gets half. */
const writeWhole = (project: string, name: string, content: string | Uint8Array) => {
  const file = path.join(project, BUILT, name)
  const partial = `${file}.${process.pid}.partial`
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(partial, content)
  renameSync(partial, file)
}

/** Compile procedure's own checks of whether policies agree into `project`'s `.handbook/`, for the service there to run, and to develop with. */
export const buildRules = async (project: string): Promise<void> => {
  const { compileRules } = await import('./handbook/consistent-rules.ts')
  writeWhole(project, BUILT_RULES, await compileRules())
}

/**
 * Read the documents in the `policies/` above `project` into its
 * `.handbook/`, compiled, for the service built there to run. Throws,
 * failing the build, where they cannot be read or compiled: their checks would
 * fail too. Where there are none, it says so, which is not the same as a
 * build that never looked. Returns what was found.
 */
export const buildFolder = async (project: string): Promise<BuiltDocuments & { folder?: string }> => {
  const folder = findFolder(project)
  const into = path.join(project, BUILT)
  // Procedure's own checks are of no organization's documents, and are written by themselves.
  if (existsSync(into)) for (const file of readdirSync(into)) if (file !== BUILT_RULES) rmSync(path.join(into, file), { recursive: true, force: true })
  const documents: BuiltDocuments = { builtAt: new Date().toISOString(), organizations: folder ? await buildDocuments(folder, into) : [] }
  writeWhole(project, DOCUMENTS, JSON.stringify(documents))
  // There to be filled in, since only what the build leaves goes with a deployment.
  writeFileSync(path.join(into, DEPLOYED), '{}')
  return { ...documents, ...(folder ? { folder } : {}) }
}

/** The organization a tenant is, of those a site was built with: the one that names it, or the one that names nobody. */
export const organizationOf = ({ organizations }: BuiltDocuments, tenant: string): OrganizationDocuments | undefined =>
  organizations.find(({ tenants }) => tenants?.includes(tenant)) ?? organizations.find(({ tenants }) => tenants === null)

/** When anything in a folder, or in one its documents follow, last changed; and how many files there are, since taking one away changes no other. */
const stampOf = (folder: string): string => {
  let [latest, count] = [0, 0]
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || (entry.name.startsWith('.') && entry.name !== '.manifest')) continue
      const at = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(at)
      else if (entry.isFile()) {
        count += 1
        latest = Math.max(latest, statSync(at).mtimeMs)
      }
    }
  }
  walk(folder)
  return `${count} ${latest}`
}

/**
 * As they were deployed, rather than built: a build that a cache gave back is
 * as old as the documents in it, and one that takes a change back would look
 * like the deployment from before it.
 */
const asDeployed = (documents: BuiltDocuments, text: string | undefined): BuiltDocuments => {
  const { at, commit } = JSON.parse(text ?? '{}') as { at?: string; commit?: string }
  return {
    builtAt: at ?? documents.builtAt,
    organizations: commit ? documents.organizations.map((one) => (one.kept ? { ...one, kept: { ...one.kept, commit } } : one)) : documents.organizations,
  }
}

const ifThere = (text: () => string): string | undefined => {
  try {
    return text()
  } catch {
    // Not built with it: a release from before there was one.
    return undefined
  }
}

let read: { documents: BuiltDocuments | undefined } | undefined
/** While developing: as the files are now, looked at again no sooner than this. */
const LOOK_AGAIN_MS = 2_000
let live: { at: number; stamp: string; documents: Promise<BuiltDocuments> } | undefined

/**
 * The documents the site was built with; undefined where its build never
 * looked for any. While developing nothing is built, so they are read from
 * the files themselves, and again when those change.
 */
export const builtDocuments = async (): Promise<BuiltDocuments | undefined> => {
  if (process.env.NODE_ENV === 'development') {
    if (live && Date.now() - live.at < LOOK_AGAIN_MS) return live.documents
    const project = process.cwd()
    const folder = findFolder(project)
    const stamp = folder ? `${folder} ${stampOf(folder)}` : ''
    if (live?.stamp === stamp) live.at = Date.now()
    else {
      const documents = buildFolder(project)
      live = { at: Date.now(), stamp, documents }
      // Being written, perhaps: read again next time.
      documents.catch(() => (live = undefined))
    }
    return live.documents
  }
  if (!read) {
    // Read by literal paths, as a bundle is.
    const text = ifThere(() => readFileSync(path.join(process.cwd(), '.handbook', 'documents.json'), 'utf8'))
    const deployed = ifThere(() => readFileSync(path.join(process.cwd(), '.handbook', 'deployed.json'), 'utf8'))
    read = { documents: text === undefined ? undefined : asDeployed(JSON.parse(text) as BuiltDocuments, deployed) }
  }
  return read.documents
}
