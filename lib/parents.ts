import { capped } from './capped.ts'
import { and, eq, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { askForPolicy, askingToken, atMost, claimedIssuer, DOCUMENTS_TOKEN_TYPE, takeDelivery, TooLargeError } from '@fairgarden/policy/delivery'
import { builtDocuments, organizationOf, type BuiltBundle, type FollowedDocuments, type OrganizationDocuments } from './built.ts'
import { keepBundle } from './bundles.ts'
import { signingKey } from './client-keys.ts'
import { trimSlash } from './config.ts'
import { db, type Executor } from './db.ts'
import { inForce } from './documents.ts'
import { asToldTo } from './handbook/affiliates.ts'
import { askingIn, type Asking } from './handbook/asks.ts'
import { unsigned } from './handbook/bindings.ts'
import { compileHandbook } from './handbook/compile.ts'
import { readSent } from './handbook/inherit.ts'
import { namespaceOf, type Handbook } from './handbook/model.ts'
import { repositoryDigest } from './handbook/repository.ts'
import { BY_REPOSITORY } from './propose.ts'
import { parentDocuments } from './schema.ts'
import type { Site } from './site.ts'
import { tellBound } from './telling.ts'

/**
 * The documents of the organizations this one follows: a garden's land
 * trust's, say, which bind the garden too, and are the trust's to change.
 *
 * They are gone by here as they were in force there at one moment, so that
 * nothing changes under anybody, and what this site runs can always be made
 * again. That moment is settled in one of two places:
 *
 * - In the repository: the copy of theirs it has, as a submodule; or, where
 *   `parents.json` says a moment (`asOf`), the ones in force then, whichever
 *   way they came to be. It moves with a commit, like anything else there.
 * - Here, for an organization that only the deployment names, by
 *   `FG_PROCEDURE_PARENT_<NAME>_URL`. It moves once somebody has looked over
 *   what changed, against what their own documents say.
 *
 * Either way its service tells this one whenever it adopts something, and what
 * is new waits. Its own documents may say how long they who follow it have
 * (`affiliatesWithin`); once that has passed both sides are told so, and still
 * nothing moves by itself.
 *
 * Services know each other by address alone. The parent's documents name those
 * affiliated with it (see `handbook/affiliates.ts`) and they name it, and each
 * signs with the keys it signs in to its id service with, which it publishes
 * for that already: nobody keeps a secret for anybody else, and a key that is
 * replaced is replaced for this too.
 */

export interface Parent {
  /** What this site calls it: `mlt`. */
  name: string
  /** Its procedure service, which is who signs what it says. */
  url: string
  /** Whether the repository settles what is gone by, and at which moment where it says. */
  byRepository: boolean
  asOf?: Date
  /** The copy the repository has, where it has one. */
  copy?: FollowedDocuments
}

const NAMED = /^FG_PROCEDURE_PARENT_([A-Z0-9_]+)_URL$/

/** Whose documents these are, whatever anybody else calls them. */
const whose = (handbook: Pick<Handbook, 'organization'>) => namespaceOf(handbook.organization)

/** The copies the repository has, each as this site would be told of it, so that the two can be told apart by what they say. */
const copiesIn = ({ url }: Site, given: OrganizationDocuments | undefined): FollowedDocuments[] => (given?.follows ?? []).map((copy) => ({ ...copy, handbook: asToldTo(copy.handbook, url) }))

const parentsIn = (site: Site, given: OrganizationDocuments | undefined, source: Record<string, string | undefined>): Parent[] => {
  const { tenant, url: own } = site
  const copies = copiesIn(site, given)
  const copyOf = (name: string) => copies.find(({ id, handbook }) => id === name || whose(handbook) === name)
  const found = new Map<string, Parent>()
  const add = (name: string, address: string, from: string, rest: Pick<Parent, 'byRepository' | 'asOf'>) => {
    const url = trimSlash(address.trim().replaceAll('{tenant}', tenant))
    if (!URL.canParse(url)) return console.warn(`[procedure] ${from} is not a whole URL: ${name} cannot tell this site what it changes.`)
    // Where one deployment has several sites, one of them may be the parent itself.
    if (url === own || found.has(name)) return
    const copy = copyOf(name)
    found.set(name, { name, url, ...rest, ...(copy ? { copy } : {}) })
  }
  for (const [name, { url, asOf }] of Object.entries(given?.parents ?? {})) add(name, url, 'parents.json', { byRepository: true, ...(asOf ? { asOf: new Date(asOf) } : {}) })
  for (const [variable, value] of Object.entries(source)) {
    const name = NAMED.exec(variable)?.[1]?.toLowerCase().replaceAll('_', '-')
    if (name && value?.trim()) add(name, value, variable, { byRepository: copyOf(name) !== undefined })
  }
  return [...found.values()]
}

/** Every parent that has a service of its own to be told by. */
export const parentsOf = async (site: Site, source: Record<string, string | undefined> = process.env): Promise<Parent[]> => {
  const built = await builtDocuments()
  return parentsIn(site, built && organizationOf(built, site.tenant), source)
}

/*
 * What is kept of each.
 */

type Row = typeof parentDocuments.$inferSelect

const rowOf = async ({ tenant }: Site, { name, url }: Parent): Promise<Row | undefined> => {
  const [row] = await (await db()).select().from(parentDocuments).where(and(eq(parentDocuments.tenant, tenant), eq(parentDocuments.parent, name)))
  // From where it is now: another service that has its name is another organization's.
  return row?.url === url ? row : undefined
}

/** With `latest`, only where nothing newer of theirs has come meanwhile. False where it has. */
const keep = async ({ tenant }: Site, { name, url }: Parent, what: Partial<Omit<Row, 'tenant' | 'parent' | 'url'>>, latest?: Date, executor?: Executor): Promise<boolean> => {
  const nothing: Omit<Row, 'tenant' | 'parent' | 'url'> = {
    ...{ version: null, adoptedAt: null, documents: null, bundle: null, digest: null, asOf: null, takenAt: null, takenBy: null },
    ...{ latestVersion: null, latestAdoptedAt: null, latestDocuments: null, latestBundle: null, latestDigest: null, waitingSince: null },
    ...{ leftAt: null, triedAt: null },
  }
  const database = executor ?? (await db())
  const [row] = await database.select({ url: parentDocuments.url }).from(parentDocuments).where(and(eq(parentDocuments.tenant, tenant), eq(parentDocuments.parent, name)))
  // Gone by from now on, whether or not it had been left.
  const set = { ...(row && row.url !== url ? nothing : {}), url, ...what, ...(what.takenAt ? { leftAt: null } : {}) }
  const kept = await database
    .insert(parentDocuments)
    .values({ tenant, parent: name, ...set })
    .onConflictDoUpdate({
      target: [parentDocuments.tenant, parentDocuments.parent],
      set,
      ...(latest ? { setWhere: or(ne(parentDocuments.url, url), isNull(parentDocuments.latestAdoptedAt), lte(parentDocuments.latestAdoptedAt, latest)) } : {}),
    })
    .returning({ parent: parentDocuments.parent })
  return kept.length > 0
}

/** Whether what was kept to go by is what this site goes by, rather than the copy the repository has. Of an earlier moment, it is until the next has come. */
const isGoneBy = (row: Row | undefined, { byRepository, asOf }: Parent): row is Row & { documents: Handbook; digest: string; version: number; takenAt: Date } =>
  Boolean(row?.documents && row.digest && row.version !== null && row.takenAt) && (byRepository ? asOf !== undefined && row!.asOf !== null : row!.asOf === null)

const isAtMoment = (row: Row | undefined, { asOf }: Parent) => row?.documents != null && row.asOf?.getTime() === asOf?.getTime()

/** What this site goes by of a parent's now, told apart by what it says. */
const digestNow = (row: Row | undefined, parent: Parent): string | undefined => (isGoneBy(row, parent) ? row.digest : parent.copy && repositoryDigest(parent.copy.handbook))

/*
 * Fetching them.
 */

/** Far more than any documents. */
const MAX_LENGTH = 32 * 1024 * 1024

/**
 * A parent's documents, as they are now or were at a moment, asked for as this
 * site. They come as data only, read as strictly as a file somebody brings;
 * the rules are written of it and compiled here.
 */
const readDocuments = async (site: Site, { url }: Pick<Parent, 'url'>, asOf?: Date) => {
  const token = await askingToken({ issuer: site.url, key: await signingKey(site.tenant), audience: url })
  const response = await fetch(`${url}/api/v1alpha1/handbooks/current${asOf ? `?asOf=${encodeURIComponent(asOf.toISOString())}` : ''}`, {
    redirect: 'error',
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  })
  const text = await atMost(response, MAX_LENGTH).text().catch((error: unknown) => {
    throw error instanceof TooLargeError ? new Error('its documents are larger than any should be') : error
  })
  if (!response.ok) {
    const { message } = (() => {
      try {
        return JSON.parse(text) as { message?: string }
      } catch {
        return {}
      }
    })()
    throw new Error(`its documents could not be had from ${new URL(url).host}, which answered ${response.status}${message ? `: ${message}` : ''}`)
  }
  const { handbook, version } = readSent(text)
  const { creationTimestamp } = (JSON.parse(text) as { metadata?: { creationTimestamp?: unknown } }).metadata ?? {}
  const adoptedAt = new Date(String(creationTimestamp))
  if (version === undefined || Number.isNaN(adoptedAt.getTime())) throw new Error('its documents came without saying which version they are')
  return { version, adoptedAt, handbook }
}

/** The same, with the rules of them compiled, to go by. */
const fetchDocuments = async (site: Site, parent: Parent, asOf?: Date) => {
  const { version, adoptedAt, handbook } = await readDocuments(site, parent, asOf)
  const { archive, digest, revision } = await compileHandbook(handbook)
  const bundle: BuiltBundle | null = archive && digest ? { digest: await keepBundle(site.tenant, { archive, digest, revision }), revision } : null
  return { version, adoptedAt, documents: handbook, bundle, digest: repositoryDigest(handbook) }
}

/** The last few that were asked for as they were: they are the same whenever that is. */
const past = new Map<string, Promise<Handbook>>()
const MOST_PAST = 8

/** A parent's documents as they were at a moment, to read: what both sides signed then. */
export const documentsAt = (site: Site, parent: Pick<Parent, 'url'>, asOf: string): Promise<Handbook> => {
  const key = `${site.tenant} ${parent.url} ${asOf}`
  const known = past.get(key)
  if (known) return known
  const asked = readDocuments(site, parent, new Date(asOf)).then(({ handbook }) => handbook)
  past.set(key, asked)
  asked.catch(() => past.delete(key))
  capped(past, MOST_PAST)
  return asked
}

const failure = (code: number, reason: string, message: string) =>
  Response.json({ apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message }, { status: code, headers: { 'Cache-Control': 'no-store' } })

/**
 * `POST /api/v1alpha1/policydeliveries`, with a token: a parent saying which
 * version of its documents is in force. They are fetched and kept, to look
 * over. Where there are none yet to go by, and it is settled here, they are
 * gone by at once, and `changed` is done.
 */
export const takeFromParent = async (request: Request, site: Site, changed: () => void): Promise<Response> => {
  const issuer = claimedIssuer(request)
  const parent = (await parentsOf(site)).find(({ url }) => url === issuer)
  if (!parent) return failure(401, 'Unauthorized', 'This site has not been told that it follows whoever sent that. FG_PROCEDURE_PARENT_<NAME>_URL says so, or parents.json beside its documents.')
  return takeDelivery(request, { issuer: parent.url, audience: site.url, typ: DOCUMENTS_TOKEN_TYPE }, async (told) => {
    let row = await rowOf(site, parent)
    if (!row?.latestAdoptedAt || row.latestAdoptedAt < told.adoptedAt) {
      if (await takeLatest(site, parent)) changed()
      row = await rowOf(site, parent)
    }
    return { accepted: true, version: row?.latestVersion ?? told.version, ...standingIn(row, parent) }
  })
}

/**
 * Fetch what a parent has in force now, to look over. Where there is nothing
 * yet to go by, and it is settled here, it is gone by at once; and so is a
 * version that only has another signature in it, which changes nothing that was
 * looked over. True where what this site goes by is another now.
 */
export const takeLatest = async (site: Site, parent: Parent): Promise<boolean> => {
  const came = await fetchDocuments(site, parent)
  // As it is by now: that takes a while, and a newer one may have come, or somebody gone by what there was.
  const row = await rowOf(site, parent)
  const now = digestNow(row, parent)
  const waiting = row?.waitingSince && row.latestDigest !== now ? row.waitingSince : came.adoptedAt
  const latest = { latestVersion: came.version, latestAdoptedAt: came.adoptedAt, latestDocuments: came.documents, latestBundle: came.bundle, latestDigest: came.digest }
  const onlySigned = !parent.byRepository && came.digest !== now && isGoneBy(row, parent) && repositoryDigest(unsigned(row.documents)) === repositoryDigest(unsigned(came.documents))
  const goneBy = (now === undefined && !parent.byRepository) || onlySigned
  const what = goneBy ? { ...latest, ...came, asOf: null, takenAt: new Date(), takenBy: onlySigned ? row!.takenBy : null, waitingSince: null } : { ...latest, waitingSince: came.digest === now ? null : waiting }
  const { handbook: own } = await inForce(site.tenant)
  const kept = await (await db()).transaction(async (tx) => {
    // One at a time, so that nobody is told twice of the same.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:parent:${site.tenant}:${parent.name}`}, 0))`)
    const [had] = await tx.select().from(parentDocuments).where(and(eq(parentDocuments.tenant, site.tenant), eq(parentDocuments.parent, parent.name), eq(parentDocuments.url, parent.url)))
    if (!(await keep(site, parent, what, came.adoptedAt, tx))) return false
    // What it says of who is bound to what is so already, looked over or not.
    await tellBound(tx, site.tenant, parent.name, had?.latestDocuments ?? had?.documents ?? parent.copy?.handbook, came.documents, own)
    return true
  })
  return goneBy && kept
}

/** What a parent is told of how far this site has come. */
const standingIn = (row: Row | undefined, parent: Parent): { goesBy?: number; waitingSince?: string } => {
  const now = digestNow(row, parent)
  if (row?.latestDigest && row.latestDigest === now) return { goesBy: row.latestVersion! }
  return { ...(isGoneBy(row, parent) ? { goesBy: row.version } : {}), ...(row?.waitingSince ? { waitingSince: row.waitingSince.toISOString() } : {}) }
}

/** Whether the repository says to go by a moment whose documents are not here yet. */
export const awaitsMoment = async (site: Site): Promise<boolean> => {
  for (const parent of await parentsOf(site)) if (parent.asOf && !isAtMoment(await rowOf(site, parent), parent)) return true
  return false
}

/** Anybody at all can have a site see to this, so a parent that does not answer, or not yet, is asked by one at a time and no more often than this. */
const ASKED_AT_MOST_MS = 60_000

const mayAsk = async ({ tenant }: Site, { name, url }: Parent): Promise<boolean> => {
  const triedAt = new Date()
  const claimed = await (await db())
    .insert(parentDocuments)
    .values({ tenant, parent: name, url, triedAt })
    .onConflictDoUpdate({
      target: [parentDocuments.tenant, parentDocuments.parent],
      set: { triedAt },
      setWhere: or(isNull(parentDocuments.triedAt), lte(parentDocuments.triedAt, new Date(triedAt.getTime() - ASKED_AT_MOST_MS))),
    })
    .returning({ parent: parentDocuments.parent })
  return claimed.length > 0
}

/**
 * Fetch what the repository says to go by, where it is not here yet: the
 * documents as they were at the moment it says. Until they have come, the copy
 * it has is what is gone by, or whatever was before.
 */
export const bringMoments = async (site: Site): Promise<void> => {
  for (const parent of await parentsOf(site)) {
    const { asOf } = parent
    if (!asOf) continue
    const row = await rowOf(site, parent)
    if (isAtMoment(row, parent) || !(await mayAsk(site, parent))) continue
    try {
      const came = await fetchDocuments(site, parent, asOf)
      await keep(site, parent, { ...came, asOf, takenAt: new Date(), takenBy: BY_REPOSITORY, triedAt: null, ...(row?.latestDigest === came.digest ? { waitingSince: null } : {}) })
      await tellParent(site, parent)
    } catch (error) {
      console.error(`[procedure] the documents of ${parent.name} as of ${asOf.toISOString()} could not be had for ${site.tenant}`, error)
    }
  }
}

/** Have a parent ask this site again, and so hear how far it has come. */
const tellParent = (site: Site, { name, url }: Parent) =>
  askForPolicy({ issuer: url, audience: site.url }).catch((error: unknown) => console.warn(`[procedure] ${name} could not be told what this site goes by:`, error instanceof Error ? error.message : error))

/** Go by the newest there is from now on: somebody has looked it over. False where that is another version by now, or is not settled here. */
export const goByLatest = async (site: Site, name: string, version: number, by: string): Promise<boolean> => {
  const parent = (await parentsOf(site)).find((one) => one.name === name && !one.byRepository)
  const row = parent && (await rowOf(site, parent))
  if (!parent || !row?.latestDocuments || row.latestVersion !== version) return false
  const { latestVersion, latestAdoptedAt, latestDocuments, latestBundle, latestDigest } = row
  await keep(site, parent, { version: latestVersion, adoptedAt: latestAdoptedAt, documents: latestDocuments, bundle: latestBundle, digest: latestDigest, asOf: null, takenAt: new Date(), takenBy: by, waitingSince: null })
  await tellParent(site, parent)
  return true
}

/*
 * Reading them.
 */

/** A newer version of a parent's than this site goes by. */
export interface Waiting {
  version: number
  adoptedAt: Date
  handbook: Handbook
  /** When it first adopted something that is not gone by here, and when it says that has to be. */
  since: Date
  due?: Date
  /** It moves in the repository, and not here. */
  byRepository: boolean
}

/** An organization that a site's own follows, as it is gone by here. */
export interface FollowedOrganization extends FollowedDocuments {
  /** What this site calls it, for `goByLatest`. */
  parent?: string
  /** When its service adopted these, and as which version; or when this site was built with them. */
  asOf: Date
  version?: number
  waiting?: Waiting
}

/** The newest there is of its documents, looked over or not: what it says of who is bound, and has signed, is so already. */
export const newestOf = ({ handbook, waiting }: Pick<FollowedOrganization, 'handbook' | 'waiting'>): Handbook => waiting?.handbook ?? handbook

export interface Followed {
  /** The nearest first. */
  organizations: FollowedOrganization[]
}

const DAY = 24 * 60 * 60 * 1000

const waitingIn = (row: Row | undefined, parent: Parent): Waiting | undefined => {
  if (!row?.latestDocuments || row.latestDigest === digestNow(row, parent)) return undefined
  const since = row.waitingSince ?? row.latestAdoptedAt!
  // As the newest says: how long they have is the parent's to change too.
  const within = row.latestDocuments.pnp.changes.affiliatesWithin
  return {
    version: row.latestVersion!,
    adoptedAt: row.latestAdoptedAt!,
    handbook: row.latestDocuments,
    since,
    ...(within ? { due: new Date(since.getTime() + within * DAY) } : {}),
    byRepository: parent.byRepository,
  }
}

/** Every organization a site's own follows, as it is gone by here, and whether there is anything newer. */
export const followedBy = async (site: Site): Promise<Followed> => {
  const built = await builtDocuments()
  const given = built && organizationOf(built, site.tenant)
  const parents = parentsIn(site, given, process.env)
  const rows = await Promise.all(parents.map((parent) => rowOf(site, parent)))

  const organizations: FollowedOrganization[] = copiesIn(site, given).map((copy) => ({ ...copy, asOf: new Date(built!.builtAt) }))
  for (const [index, parent] of parents.entries()) {
    const row = rows[index]
    const waiting = waitingIn(row, parent)
    const at = organizations.findIndex(({ id }) => id === parent.copy?.id)
    const known = organizations[at] as FollowedOrganization | undefined
    if (isGoneBy(row, parent)) {
      const { documents: handbook, bundle, adoptedAt, version } = row
      const now: FollowedOrganization = { id: known?.id ?? parent.name, name: known?.name ?? handbook.organization.name, ...(known?.url ? { url: known.url } : {}), handbook, bundle, parent: parent.name, asOf: adoptedAt!, version, ...(waiting ? { waiting } : {}) }
      if (known) organizations[at] = now
      else organizations.push(now)
    } else if (known) organizations[at] = { ...known, parent: parent.name, ...(waiting ? { waiting } : {}) }
  }
  return { organizations }
}

/** What a site's parents ask of the groups that follow them, when they meet, when they want a report, and the fiscal year they bind them to: its own parents, and not theirs, who ask it of them. One whose documents ask for nothing is among them too. */
export const askingOf = async (site: Site): Promise<Asking[]> => {
  const { organizations } = await followedBy(site)
  const further = new Set(organizations.flatMap(({ handbook }) => Object.keys(handbook.origins)))
  return organizations.filter(({ id }) => !further.has(id)).map(askingIn)
}

/** Every one there has been of a site's parents' documents, each with the parent it is of where that is followed still, and these are what is gone by. */
const allOf = async (site: Site): Promise<{ row: Row; goneBy: boolean }[]> => {
  const parents = await parentsOf(site)
  const rows = await (await db()).select().from(parentDocuments).where(eq(parentDocuments.tenant, site.tenant))
  return rows.map((row) => {
    const parent = parents.find(({ name, url }) => name === row.parent && url === row.url)
    return { row, goneBy: parent !== undefined && isGoneBy(row, parent) }
  })
}

/**
 * Those that are not simply the repository's copy, so that no service was
 * deployed with them; and since when they are all of them, which is also when
 * one was last left.
 */
export const broughtHere = async (site: Site): Promise<{ handbooks: Handbook[]; takenAt: Date } | undefined> => {
  const all = await allOf(site)
  const moments = all.flatMap(({ row, goneBy }) => (goneBy ? row.takenAt : row.leftAt) ?? [])
  if (moments.length === 0) return undefined
  // In the order they are followed, the nearest first.
  const order = (await parentsOf(site)).map(({ name }) => name)
  const goneBy = all.filter((one) => one.goneBy).sort((one, other) => order.indexOf(one.row.parent) - order.indexOf(other.row.parent))
  return { handbooks: goneBy.map(({ row }) => row.documents!), takenAt: new Date(Math.max(...moments.map((moment) => moment.getTime()))) }
}

/**
 * Note since when a parent has not been gone by, once it is not followed any
 * more: what is in effect is then newer than when it was, and a service that
 * has its rules still lets go of them. And that one is again.
 */
export const noteLeaving = async (site: Site): Promise<void> => {
  for (const { row, goneBy } of await allOf(site)) {
    if (!row.takenAt || goneBy === (row.leftAt === null)) continue
    const now = new Date()
    await (await db())
      .update(parentDocuments)
      .set(goneBy ? { leftAt: null, takenAt: now } : { leftAt: now })
      .where(and(eq(parentDocuments.tenant, site.tenant), eq(parentDocuments.parent, row.parent), eq(parentDocuments.url, row.url), goneBy ? isNotNull(parentDocuments.leftAt) : isNull(parentDocuments.leftAt)))
  }
}

/** How often a process asks each parent, in case it could not say so itself. */
const ASK_AGAIN_MS = 60 * 60 * 1000
const asked = new Map<string, number>()

/** Ask every parent to say what it has in force, where none has yet, and now and then. Nobody waits for them. */
export const askParents = async (site: Site): Promise<void> => {
  await Promise.all(
    (await parentsOf(site)).map(async (parent) => {
      const key = `${site.tenant} ${parent.url}`
      const last = asked.get(key)
      if (last !== undefined && Date.now() - last < ASK_AGAIN_MS) return
      asked.set(key, Date.now())
      capped(asked, 1000)
      // It has come already, so an hour from now, for a process that lasts so long.
      if (last === undefined && (await rowOf(site, parent))?.latestDocuments) return
      await askForPolicy({ issuer: parent.url, audience: site.url }).catch((error: unknown) => console.warn(`[procedure] ${parent.name} could not be asked for its documents:`, error instanceof Error ? error.message : error))
    })
  )
}
