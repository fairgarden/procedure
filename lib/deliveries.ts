import { and, eq, isNull, lte, or } from 'drizzle-orm'
import { rebuild } from '@fairgarden/policy/build'
import { announcePolicy, answerBundleRequest, atMost, DELIVERIES_PATH, DELIVERY_TOKEN_TYPE, DELIVERY_VERSION, DOCUMENTS_TOKEN_TYPE, readBundleRequest, type PolicyDelivery } from '@fairgarden/policy/delivery'
import { builtDocuments } from './built.ts'
import { publishedKeys, signingKey } from './client-keys.ts'
import { env } from './config.ts'
import { db } from './db.ts'
import { inForce, latestAdoption, type Adoption } from './documents.ts'
import { opaPath } from './handbook/opa.ts'
import { awaitsMoment, bringMoments, broughtHere, noteLeaving, takeFromParent } from './parents.ts'
import { speaksForSite } from './propose.ts'
import { bringRepository } from './repository.ts'
import { policyDeliveries } from './schema.ts'
import { manifestWithDocuments, withDocuments, type Building } from './service-policy.ts'
import { keyOf, reaching, servicesOf, type Service } from './services.ts'
import { resolveSite, type Site } from './site.ts'

/**
 * Seeing that every service runs the policy as it is in force, whether it was
 * adopted here, came with the site, or is of an organization that this one
 * follows and changed there.
 *
 * Each version is told to each service (`services.ts`), in a request signed
 * with this site's own key. The service sends back the policy it was deployed
 * with; the documents in force are put into that, and it is compiled and
 * given back; and once the service has kept it, it says so. An organization
 * that follows this one is told in the same way, and fetches the documents
 * themselves, to put into a policy of its own: see `parents.ts`. What it said is
 * kept here, and until it has the version in force it is told again, less and
 * less often. The contract is `@fairgarden/policy`'s: see its `delivery.ts`.
 *
 * So nothing here is asked when a service decides something, and a service
 * that was down, or was deployed again, is given what it lacks: by the next
 * thing that anybody opens here, or when it asks for itself.
 */

/** Which deployment of this service this is: a new one tells everybody once, in case they are new too. */
const deployment = async (): Promise<string> => env('VERCEL_DEPLOYMENT_ID') ?? (await builtDocuments())?.builtAt ?? ''

/** While somebody is being told, nobody else tells them: a policy may be compiled meanwhile. */
const LEASE_MS = 90_000
/** Tried again at once, twice, in case it was only a moment; then after this, and twice as long each time. */
const AT_ONCE_MS = [2_000, 8_000]
const FIRST_WAIT_MS = 30_000
const LONGEST_WAIT_MS = 60 * 60 * 1000
/** Anybody can ask to be told again, and is not more often than this. */
const ASKED_AGAIN_MS = 10_000

type Row = typeof policyDeliveries.$inferSelect

const same = (one: Date | null, other: Date) => one?.getTime() === other.getTime()

/** A version of what is in force, as services are told of it. */
export interface InEffect {
  /** Of the documents here; none, where only an organization followed has any. */
  number: number
  /** Since when: since it was adopted, or since this site went by others of an organization it follows after that. */
  adoptedAt: Date
}

/** What is in force on a site now, for one of those told of it. Undefined where nothing is. */
const inEffect = async (site: Site, { follows }: Pick<Service, 'follows'>): Promise<InEffect | undefined> => {
  if (follows) {
    // Who follows this organization is told of its own documents, and goes to whoever else it follows by itself.
    const adoption = await latestAdoption(await db(), site.tenant)
    return adoption && { number: adoption.number, adoptedAt: adoption.adoptedAt }
  }
  return effectOf(await latestAdoption(await db(), site.tenant), (await broughtHere(site))?.takenAt)
}

/** The version that documents adopted here are, with those of whoever this site goes by since `theirs`. */
const effectOf = (adoption: Pick<Adoption, 'number' | 'adoptedAt'> | undefined, theirs: Date | undefined): InEffect | undefined => {
  if (!adoption && !theirs) return undefined
  return { number: adoption?.number ?? 0, adoptedAt: adoption && !(theirs && theirs > adoption.adoptedAt) ? adoption.adoptedAt : theirs! }
}

/** Whether a service has yet to say that it has this version, wherever it is now. */
const isBehind = (row: Row | undefined, { url }: Service, { number, adoptedAt }: InEffect, by: string): boolean =>
  !row || row.url !== url || row.version !== number || !same(row.adoptedAt, adoptedAt) || row.deliveredBy !== by

/** Take it on to tell a service, if nobody has, and it is time to. */
const claim = async (tenant: string, { key, url }: { key: string; url: string }, { again, moved }: { again: boolean; moved: boolean }): Promise<boolean> => {
  const now = new Date()
  const until = { triedAt: now, nextAt: new Date(now.getTime() + LEASE_MS), url }
  const claimed = await (
    await db()
  )
    .insert(policyDeliveries)
    .values({ tenant, service: key, ...until })
    .onConflictDoUpdate({
      target: [policyDeliveries.tenant, policyDeliveries.service],
      set: until,
      setWhere: again
        ? // It asks for itself, so it is there: whatever went wrong before is no reason to wait.
          or(isNull(policyDeliveries.triedAt), lte(policyDeliveries.triedAt, new Date(now.getTime() - ASKED_AGAIN_MS)))
        : moved
          ? // Told somewhere else until now, or of what was in force before: how that went says nothing of this.
            or(isNull(policyDeliveries.nextAt), lte(policyDeliveries.nextAt, now), lte(policyDeliveries.triedAt, new Date(now.getTime() - LEASE_MS)))
          : or(isNull(policyDeliveries.nextAt), lte(policyDeliveries.nextAt, now)),
    })
    .returning({ service: policyDeliveries.service })
  return claimed.length > 0
}

const rowNow = async (tenant: string, service: string): Promise<Row | undefined> => {
  const [row] = await (
    await db()
  )
    .select()
    .from(policyDeliveries)
    .where(and(eq(policyDeliveries.tenant, tenant), eq(policyDeliveries.service, service)))
  return row
}

const say = async (tenant: string, service: string, what: Partial<Row>) =>
  (await db())
    .update(policyDeliveries)
    .set(what)
    .where(and(eq(policyDeliveries.tenant, tenant), eq(policyDeliveries.service, service)))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Have one service say that it has what is in force: until it does, or it is no use trying more now. */
const tell = async (site: Site, service: Service, asked: boolean): Promise<void> => {
  const { tenant } = site
  const key = keyOf(service)
  const by = await deployment()
  let tried = 0
  for (;;) {
    const now = await inEffect(site, service)
    if (!now) return
    const row = await rowNow(tenant, key)
    // It asks because it has not got it, whatever it said before: its database may be another one now.
    if (!asked && !isBehind(row, service, now, by)) return
    if (tried === 0 && !(await claim(tenant, { key, url: service.url }, { again: asked, moved: row !== undefined && (row.url !== service.url || !row.triedAt || now.adoptedAt > row.triedAt) }))) return
    try {
      const said = await announcePolicy({
        issuer: site.url,
        key: await signingKey(tenant),
        to: service.url,
        version: now.number,
        adoptedAt: now.adoptedAt,
        // An organization is given the documents, as they concern it. The policy has everybody's, and is for this one's own services.
        typ: service.follows ? DOCUMENTS_TOKEN_TYPE : DELIVERY_TOKEN_TYPE,
        fetch: reaching(site, service),
      })
      await say(tenant, key, {
        // What it was told of, which it now has, or something newer; or what it will not have, which it is not told of again.
        version: now.number,
        adoptedAt: now.adoptedAt,
        revision: said.revision ?? null,
        deployed: said.deployed ?? null,
        goesBy: said.goesBy ?? null,
        waitingSince: said.waitingSince ? new Date(said.waitingSince) : null,
        deliveredAt: new Date(),
        deliveredBy: by,
        declined: !said.accepted,
        problem: said.accepted ? null : (said.reason ?? '').slice(0, 1_000),
        attempts: 0,
        nextAt: null,
      })
      // Round again: something may have been adopted meanwhile, by somebody who left it to this.
      asked = false
      tried = 0
    } catch (error) {
      const attempts = (row?.attempts ?? 0) + 1
      const problem = (error instanceof Error ? error.message : String(error)).slice(0, 1_000)
      const last = tried >= AT_ONCE_MS.length
      await say(tenant, key, {
        problem,
        declined: false,
        attempts,
        nextAt: new Date(Date.now() + (last ? Math.min(FIRST_WAIT_MS * 2 ** Math.max(0, attempts - AT_ONCE_MS.length - 1), LONGEST_WAIT_MS) : LEASE_MS)),
      })
      if (last) {
        console.warn(`[procedure] ${key} has not got version ${now.number} of the policy of ${tenant} yet: ${problem}`)
        return
      }
      await wait(AT_ONCE_MS[tried])
      tried += 1
    }
  }
}

/** Each comes right back for what it is told of, so an organization with hundreds of affiliates tells no more of them than this together. */
const MOST_AT_ONCE = 50

/** What every service was last told, and what is in force for it now. */
const standingOf = async (site: Site) => {
  const rows = new Map((await (await db()).select().from(policyDeliveries).where(eq(policyDeliveries.tenant, site.tenant))).map((row) => [row.service, row]))
  const [forServices, forAffiliates] = [await inEffect(site, { follows: false }), await inEffect(site, { follows: true })]
  return { rowOf: (service: Service) => rows.get(keyOf(service)), nowFor: ({ follows }: Service) => (follows ? forAffiliates : forServices) }
}

/** Tell every service that has not got what is in force. One that cannot be told keeps hardly anybody else waiting. */
export const deliver = async (site: Site, askedBy?: string): Promise<void> => {
  // A preview shares its database with the site, and is not it: see `repository.ts`.
  if (!speaksForSite()) return
  await noteLeaving(site)
  const services = await servicesOf(site)
  if (services.length === 0) return
  const by = await deployment()
  // Nearly always every one of them has it: they are read at once, and only those that have not are gone to.
  const { rowOf, nowFor } = await standingOf(site)
  const behind = services.filter((service) => {
    const now = nowFor(service)
    return askedBy === service.url || (now !== undefined && isBehind(rowOf(service), service, now, by))
  })
  // Whoever asked is there, and waiting; this site's own services wait for nobody else's; and an affiliate that did not answer is gone to after any that might.
  const first = ({ url, follows }: Service) => (url === askedBy ? 0 : follows ? 2 : 1)
  const tried = (service: Service) => rowOf(service)?.triedAt?.getTime() ?? 0
  behind.sort((one, other) => first(one) - first(other) || tried(one) - tried(other))
  const next = behind.values()
  await Promise.all(
    Array.from({ length: Math.min(MOST_AT_ONCE, behind.length) }, async () => {
      for (const service of next) {
        await tell(site, service, askedBy === service.url).catch((error: unknown) => console.error(`[procedure] telling ${service.name} of the policy failed`, error))
      }
    })
  )
}

const failure = (code: number, reason: string, message: string) =>
  Response.json({ apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message }, { status: code, headers: { 'Cache-Control': 'no-store' } })

/**
 * `POST /api/v1alpha1/policybundles`: a service fetching the policy, with the
 * token it was just told of it with, sending what it was deployed with.
 */
export const serveBundle = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  const { tenant } = site
  let asked
  try {
    asked = await readBundleRequest(request, { issuer: site.url, keys: await publishedKeys(tenant) })
  } catch (error) {
    return failure(422, 'Invalid', error instanceof Error ? error.message : String(error))
  }
  if (!asked) return failure(401, 'Unauthorized', 'Send the token that this service sent with the delivery, within a few minutes.')
  const { service: asking } = asked
  if (!(await servicesOf(site)).some(({ follows, url }) => !follows && url === asking)) return failure(403, 'Forbidden', 'Only the services that run this organization’s policy are given it. An affiliated organization is given the documents, as they concern it.')
  const [{ adoption, handbook }, brought] = await Promise.all([inForce(tenant), broughtHere(site)])
  const parents = brought?.handbooks ?? []
  // Of these very documents: another version may be adopted while this one is built.
  const now = effectOf(adoption, brought?.takenAt)
  if (!now) return failure(404, 'NotFound', 'Nothing has been adopted here yet.')
  const { number: version, adoptedAt } = now
  try {
    const built = await rebuild({
      from: asked.from,
      // The furthest first, as a build has them: each parent's, and then this organization's own.
      change: (sources, layers) => {
        const theirs = parents.toReversed().reduce<Building>((building, parent) => withDocuments(building, parent, { parent: true }), { sources, layers })
        return adoption ? withDocuments(theirs, handbook) : theirs
      },
      manifest: (manifest) => {
        const theirs = parents.reduce((said, parent) => manifestWithDocuments(said, parent), manifest)
        return adoption ? manifestWithDocuments(theirs, handbook, tenant) : theirs
      },
      opa: await opaPath(),
    })
    try {
      const { from: base, revision } = built
      const [minified, whole] = revision === base ? [null, null] : await Promise.all([built.minified(asked.only), built.whole()])
      return answerBundleRequest({ base, version, adoptedAt, revision, minified, whole })
    } finally {
      built.close()
    }
  } catch (error) {
    console.error(`[procedure] the policy of ${tenant} could not be built for ${asked.service}`, error)
    return failure(500, 'InternalError', `Version ${version} could not be built into it: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Which service it is that asks. */
const MOST_ASKED = 64 * 1024

/**
 * `POST /api/v1alpha1/policydeliveries`. With a token, it is an organization
 * that this one follows, saying what is in force there: see `parents.ts`.
 *
 * Without, it is anybody asking that what is in force here be told to the
 * services there are, as one does that was just deployed. They learn nothing
 * by it, so nobody has to say who they are; and nobody is told more often for
 * it than they can take.
 */
export const askedToDeliver = async (request: Request, segment: unknown, later: (work: () => Promise<void>) => void): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  // What it changes here goes on to the services this site tells.
  if (request.headers.has('authorization')) return takeFromParent(request, site, () => later(() => deliver(site)))
  const body = (await atMost(request, MOST_ASKED).json().catch(() => undefined)) as { request?: { service?: unknown } } | undefined
  const service = body?.request?.service
  later(async () => {
    await bringRepository(site.tenant)
    await bringMoments(site)
    await deliver(site, typeof service === 'string' ? service : undefined)
  })
  return Response.json({ apiVersion: DELIVERY_VERSION, kind: 'PolicyDelivery' } satisfies PolicyDelivery, { status: 202, headers: { 'Cache-Control': 'no-store' } })
}

/** Whether there is something for `askOurselves` that a page came upon. */
export const needsCompiling = async (site: Site, brought: boolean): Promise<boolean> => speaksForSite() && (!brought || (await awaitsMoment(site)))

/** Have another part of this service do it, which has what it takes to compile: a page has not. */
export const askOurselves = async (site: Site): Promise<void> => {
  const response = await fetch(`${site.url}${DELIVERIES_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`it answered ${response.status}`)
}

export interface Delivered extends Service {
  /** `has` it; it was `told` of none yet, or not of this one; or it takes `none`. */
  state: 'has' | 'behind' | 'none'
  version: number | null
  problem: string | null
  /** An organization's that follows this one: the version it goes by; and since when it has had another to look over. */
  goesBy: number | null
  waitingSince: Date | null
}

/** Which services have what is in force, for whoever wonders. */
export const deliveredTo = async (site: Site): Promise<Delivered[]> => {
  const services = await servicesOf(site)
  if (services.length === 0) return []
  const { rowOf, nowFor } = await standingOf(site)
  return services.flatMap((service): Delivered[] => {
    const now = nowFor(service)
    if (!now) return []
    const row = rowOf(service)
    const has = row?.version === now.number && same(row.adoptedAt, now.adoptedAt)
    return [
      {
        ...service,
        state: has ? (row.declined ? 'none' : 'has') : 'behind',
        version: row?.declined ? null : (row?.version ?? null),
        problem: row?.problem ?? null,
        goesBy: row?.goesBy ?? null,
        waitingSince: row?.waitingSince ?? null,
      },
    ]
  })
}
