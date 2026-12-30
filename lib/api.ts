import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { atMost, claimedIssuer, TooLargeError, whoAsks } from '@fairgarden/policy/delivery'
import { BundleUnavailableError, fetchBundle, adoptedBundles, type AdoptedBundle } from './bundles.ts'
import { getConfig } from './config.ts'
import { ask, bundleFor, UnknownPolicyError } from './decisions.ts'
import { inForce, versionAt, versionOf, type InForce } from './documents.ts'
import { affiliateAt, asToldTo } from './handbook/affiliates.ts'
import { policyText } from './handbook/english.ts'
import { EvaluationError, STANDARD_NAME } from './handbook/evaluate.ts'
import { isWorkedOut, policiesOf } from './handbook/authority.ts'
import { committeeKind } from './handbook/committee-names.ts'
import { linksIn, needsFor } from './handbook/links.ts'
import { Id, idFrom, namespaceOf, termValue, type Answer, type Committee, type Policy, type Position, type Procedure } from './handbook/model.ts'
import { homesOf, usesOf } from './handbook/placement.ts'
import { positionsOn } from './handbook/positions.ts'
import { entrypointFor, policyToRego, regoOptions } from './handbook/rego.ts'
import { asKept } from './handbook/repository.ts'
import { withoutValues } from './log.ts'
import { bringRepository } from './repository.ts'
import { reaching, servicesOf } from './services.ts'
import { currentSession } from './session.ts'
import { resolveSite, type Site } from './site.ts'

/**
 * This service's API, as the other services' are: Kubernetes-style resources
 * at `/api/v1alpha1`. It reads what is in force, and answers a
 * `PolicyReview` by fetching the compiled policy and running it. Drafts are
 * not in it: nothing should act on a rule nobody has adopted.
 */

export const API_VERSION = 'procedure.fairgarden.org/v1alpha1'

export const NO_STORE = { 'Cache-Control': 'no-store' }

export const failure = (code: number, reason: string, message: string): Response =>
  Response.json({ apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message }, { status: code, headers: NO_STORE })

const digest = (value: string) => createHash('sha256').update(value).digest()

/** A service with `FG_PROCEDURE_API_TOKEN`, or a member who is signed in, whose session is the site's own. */
const isAllowed = async (request: Request, site: Site): Promise<boolean> => {
  const authorization = request.headers.get('authorization')
  // Whoever sends one is asking by it alone: a token that is wrong, or is none, is never let in by a session beside it.
  if (authorization !== null) {
    const sent = /^Bearer (\S+)$/i.exec(authorization)?.[1]
    const { apiToken } = getConfig()
    // Digests, so how long it takes says nothing of how much of it was right.
    return sent !== undefined && apiToken !== undefined && timingSafeEqual(digest(sent), digest(apiToken))
  }
  return (await currentSession(site)) !== undefined
}

/** Answer for a site, to someone who may ask, or to the affiliate that `orAllowed` says it is; and say what went wrong as a `Status`. */
export const answering = async (request: Request, tenant: unknown, answer: (site: Site, affiliate?: string) => Promise<Response>, orAllowed?: (request: Request, site: Site) => Promise<string | undefined>): Promise<Response> => {
  const site = resolveSite(tenant, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  let affiliate: string | null | undefined
  try {
    affiliate = (await isAllowed(request, site)) ? undefined : ((await orAllowed?.(request, site)) ?? null)
  } catch (error) {
    console.error('[procedure] who asks could not be looked up', withoutValues(error))
    return failure(503, 'ServiceUnavailable', 'Who is asking could not be looked up just now. Ask again.')
  }
  if (affiliate === null) {
    return failure(401, 'Unauthorized', 'Sign in as a member, or send FG_PROCEDURE_API_TOKEN as a bearer token.')
  }
  try {
    await bringRepository(site.tenant)
    return await answer(site, affiliate)
  } catch (error) {
    if (error instanceof UnknownPolicyError) return failure(404, 'NotFound', `${error.message}.`)
    if (error instanceof BundleUnavailableError || error instanceof EvaluationError) {
      console.error('[procedure] a policy could not be run', error)
      // Never an answer: whoever asked has to take it as no.
      return failure(503, 'ServiceUnavailable', 'The policy could not be run. Take it as no, and ask again.')
    }
    throw error
  }
}

const json = (body: unknown) => Response.json(body, { headers: NO_STORE })

/*
 * Policies and procedures, as they are in force.
 */

const versionMeta = ({ adoption }: InForce) => (adoption ? { resourceVersion: String(adoption.number) } : {})

/** Every policy as it was compiled, the ones that were worked out with them, and which go by which. */
const compiledIn = ({ handbook }: InForce) => {
  const policies = policiesOf(handbook)
  return { policies, links: linksIn(policies) }
}

const policyObject = (current: InForce, { links }: Pick<ReturnType<typeof compiledIn>, 'links'>, policy: Policy) => {
  const { handbook } = current
  const { currency } = handbook.organization
  return {
    apiVersion: API_VERSION,
    kind: 'Policy',
    metadata: { name: policy.id, ...versionMeta(current) },
    spec: policy,
    status: {
      /** What it says, in the words people adopted. */
      text: policyText(policy, { currency }),
      rego: policyToRego(policy, regoOptions(handbook)),
      decision: entrypointFor(namespaceOf(handbook.organization), policy.id),
      /** Everything that has to be known for an answer, for it and for every policy it goes by. */
      ...needsFor(links, policy.id),
      /** What it settles, by name. */
      ...(policy.terms?.length ? { terms: Object.fromEntries(policy.terms.map((term) => [term.id, termValue(term)])) } : {}),
      /** Put together from the rest of the documents, rather than written in them. */
      ...(isWorkedOut(handbook, policy.id) ? { workedOut: true } : {}),
      place: homesOf(handbook).get(policy.id)?.place ?? null,
      procedures: [...new Set(usesOf(handbook, policy.id).map(({ procedure }) => procedure))],
    },
  }
}

const procedureObject = (current: InForce, procedure: Procedure) => ({
  apiVersion: API_VERSION,
  kind: 'Procedure',
  metadata: { name: procedure.id, ...versionMeta(current) },
  spec: procedure,
})

export const listPolicies = async (site: Site) => {
  const current = await inForce(site.tenant)
  const compiled = compiledIn(current)
  return json({
    apiVersion: API_VERSION,
    kind: 'PolicyList',
    metadata: versionMeta(current),
    items: Object.values(compiled.policies).map((policy) => policyObject(current, compiled, policy)),
  })
}

export const getPolicy = async (site: Site, name: string) => {
  const current = await inForce(site.tenant)
  const compiled = compiledIn(current)
  const { policies } = compiled
  return Object.hasOwn(policies, name) ? json(policyObject(current, compiled, policies[name])) : failure(404, 'NotFound', `There is no policy ${name}.`)
}

export const listProcedures = async (site: Site) => {
  const current = await inForce(site.tenant)
  return json({
    apiVersion: API_VERSION,
    kind: 'ProcedureList',
    metadata: versionMeta(current),
    items: Object.values(current.handbook.procedures).map((procedure) => procedureObject(current, procedure)),
  })
}

export const getProcedure = async (site: Site, name: string) => {
  const current = await inForce(site.tenant)
  const { procedures } = current.handbook
  return Object.hasOwn(procedures, name)
    ? json(procedureObject(current, procedures[name]))
    : failure(404, 'NotFound', `There is no procedure ${name}.`)
}

/*
 * What there is to assign people to, for the service that does: a role it
 * gives somebody under one of these names is that position, or that body, here.
 */

const positionObject = (current: InForce, position: Position) => ({
  apiVersion: API_VERSION,
  kind: 'Position',
  metadata: { name: position.id, ...versionMeta(current) },
  spec: { title: position.title, duties: position.duties, chosen: position.chosen, on: position.on },
})

const committeeObject = (current: InForce, committee: Committee) => ({
  apiVersion: API_VERSION,
  kind: 'Committee',
  metadata: { name: committee.id, ...versionMeta(current) },
  spec: { title: committee.name, of: committeeKind(current.handbook.organization, committee), taskForce: committee.taskForce ?? false, reportsBy: committee.reportsBy, purpose: committee.purpose, handles: committee.handles, joining: committee.joining, meets: committee.meets },
  status: {
    positions: positionsOn(current.handbook, `committee:${committee.id}`).map(({ id }) => id),
    chapters: current.handbook.pnp.chapters.filter(({ owner }) => owner === committee.id).map(({ title }) => title),
  },
})

export const listPositions = async (site: Site) => {
  const current = await inForce(site.tenant)
  const items = Object.values(current.handbook.positions).map((position) => positionObject(current, position))
  return json({ apiVersion: API_VERSION, kind: 'PositionList', metadata: versionMeta(current), items })
}

export const getPosition = async (site: Site, name: string) => {
  const current = await inForce(site.tenant)
  const { positions } = current.handbook
  return Object.hasOwn(positions, name) ? json(positionObject(current, positions[name])) : failure(404, 'NotFound', `There is no position ${name}.`)
}

export const listCommittees = async (site: Site) => {
  const current = await inForce(site.tenant)
  const items = Object.values(current.handbook.committees).map((committee) => committeeObject(current, committee))
  return json({ apiVersion: API_VERSION, kind: 'CommitteeList', metadata: versionMeta(current), items })
}

export const getCommittee = async (site: Site, name: string) => {
  const current = await inForce(site.tenant)
  const { committees } = current.handbook
  return Object.hasOwn(committees, name) ? json(committeeObject(current, committees[name])) : failure(404, 'NotFound', `There is no committee ${name}.`)
}

/*
 * The documents whole, as they were adopted: what another organization takes
 * over, or a local group of this one follows. See `handbook/inherit.ts`.
 */

/** Where the affiliate is that asks, with the keys it signs in to its own id service with: see `parents.ts`. */
export const affiliateAsking = async (request: Request, site: Site): Promise<string | undefined> => {
  const issuer = claimedIssuer(request)
  const service = issuer && (await servicesOf(site)).find(({ follows, url }) => follows && url === issuer)
  return service && whoAsks(request, { audience: site.url, among: [service.url], fetch: reaching(site, service) })
}

/** The documents at a version, or as they were at a moment. An `affiliate` is given them as they concern it. */
export const getHandbook = async (site: Site, name: string, { asOf = null, affiliate }: { asOf?: string | null; affiliate?: string } = {}) => {
  const number = Number(name)
  if (asOf !== null) {
    const moment = new Date(asOf)
    if (name !== 'current' || !/^\d{4}-\d{2}-\d{2}T/.test(asOf) || Number.isNaN(moment.getTime())) return failure(400, 'BadRequest', 'Send `asOf` with `current`, as a moment in RFC 3339.')
    // What is in force then is not settled yet, and might be another by the time it is.
    if (moment.getTime() > Date.now()) return failure(422, 'Invalid', 'That moment has yet to come.')
    const then = await versionAt(site.tenant, moment)
    // It is asked for as what it is now, wherever it was then.
    const known = affiliate === undefined ? undefined : affiliateAt((await inForce(site.tenant)).handbook, affiliate)?.id
    return then ? handbookObject(then, affiliate, known) : failure(404, 'NotFound', 'Nothing had been adopted then.')
  }
  const found =
    name === 'current' ? await inForce(site.tenant) : Number.isSafeInteger(number) && number > 0 && number < 2 ** 31 ? await versionOf(site.tenant, number) : undefined
  return found?.adoption ? handbookObject(found, affiliate) : failure(404, 'NotFound', `There is no version ${name}.`)
}

const handbookObject = ({ adoption, handbook: whole }: InForce, affiliate?: string, known?: Id) => {
  const { number: version, adoptedAt } = adoption!
  const handbook = affiliate ? asToldTo(whole, affiliate, known) : whole
  return Response.json(
    { apiVersion: API_VERSION, kind: 'Handbook', metadata: { name: String(version), version, creationTimestamp: adoptedAt.toISOString() }, spec: asKept(handbook) },
    { headers: { ...NO_STORE, 'Content-Disposition': `attachment; filename="${idFrom(handbook.organization.name, [], 'handbook')}-${version}.json"` } }
  )
}

/*
 * Compiled policies.
 */

const revisionObject = ({ revision, version, digest, adoptedAt }: AdoptedBundle) => ({
  apiVersion: API_VERSION,
  kind: 'Revision',
  metadata: { name: revision, creationTimestamp: adoptedAt.toISOString() },
  spec: { version, sha256: digest },
})

export const listRevisions = async (site: Site) => {
  // One revision can be in force twice: the same rules, with something else changed around them.
  const adopted = await adoptedBundles(site.tenant)
  const latest = adopted.filter(({ revision }, index) => adopted.findIndex((other) => other.revision === revision) === index)
  return json({ apiVersion: API_VERSION, kind: 'RevisionList', metadata: {}, items: latest.map(revisionObject) })
}

const named = (name: string) => (name === 'current' ? undefined : name)

export const getRevision = async (site: Site, name: string) => json(revisionObject(await bundleFor(site.tenant, named(name))))

/** The file itself: an OPA bundle, which an OPA server runs as well as this does. */
export const getBundle = async (site: Site, name: string) => {
  const { digest: sha256, revision } = await bundleFor(site.tenant, named(name))
  const bytes = await fetchBundle(site.tenant, sha256)
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="policies-${revision}.tar.gz"`,
      'Repr-Digest': `sha-256=:${Buffer.from(sha256, 'hex').toString('base64')}:`,
      ...NO_STORE,
    },
  })
}

/*
 * Asking one.
 */

export const PolicyReview = z.object({
  apiVersion: z.literal(API_VERSION),
  kind: z.literal('PolicyReview'),
  spec: z.strictObject({
    /** The policy's id, or the name of a standard policy, which the policy that fills it answers. */
    policy: z.union([Id, z.string().max(200).regex(STANDARD_NAME)]),
    /** What it has to be told, by each fact's id. */
    facts: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
    /** One that has been in force, rather than the one that is now. */
    revision: z.string().max(100).optional(),
    /** The affiliate it is asked about, by its id: what the policies that bind it settle is gone by, before anything in `facts`. */
    affiliate: Id.optional(),
  }),
})

/** Facts are a few words each. */
const MOST_BYTES = 64 * 1024

export const reviewPolicy = async (site: Site, request: Request) => {
  let given: unknown
  try {
    given = await atMost(request, MOST_BYTES).json()
  } catch (error) {
    if (error instanceof TooLargeError) return failure(413, 'RequestEntityTooLarge', 'That is more than any policy asks for.')
    return failure(400, 'BadRequest', 'Send a PolicyReview as JSON.')
  }
  const review = PolicyReview.safeParse(given)
  if (!review.success) return failure(422, 'Invalid', z.prettifyError(review.error))

  const { spec } = review.data
  const { answer, behind, settled, asSigned, revision, version } = await ask(site.tenant, spec)
  const told = ({ kind: _kind, ...said }: Answer) => said
  // What each policy it went by said on the way, where it went by any.
  const policies = behind.map(({ policy, answer: said }) => ({ policy, ...told(said) }))
  return json({ ...review.data, status: { ...told(answer), ...(policies.length > 0 ? { policies } : {}), ...(settled ? { settled } : {}), ...(asSigned ? { asSigned } : {}), revision, version, evaluationTimestamp: new Date().toISOString() } })
}
