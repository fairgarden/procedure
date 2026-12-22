import { z } from 'zod'
import { askingToken, atMost, TooLargeError } from '@fairgarden/policy/delivery'
import { API_VERSION, failure, NO_STORE } from './api.ts'
import { signingKey } from './client-keys.ts'
import { trimSlash } from './config.ts'
import { inForce } from './documents.ts'
import { DraftError } from './drafts.ts'
import { toSign } from './handbook/agreed.ts'
import { agreementTo, bindingsOnUs } from './handbook/bindings.ts'
import { Signed, type Id } from './handbook/model.ts'
import { followedBy, newestOf, parentsOf, takeLatest } from './parents.ts'
import { standingOf } from './people.ts'
import { prove, readSentProof } from './proofs.ts'
import { countersign, signsFor, type SignedAs } from './signatures.ts'
import type { Site } from './site.ts'

/**
 * Signing between two organizations that each have a site like this one, as a
 * garden and its land trust. The trust has adopted a policy that binds the
 * garden to an agreement of its. The garden's members agree to it, by adopting
 * a policy of their own that says so; whoever signs for the garden then signs,
 * on the garden's site, and that sends the signature to the trust's. The same
 * again, of what changed, when either the policy or the agreement does. Nobody has
 * an account on both, and neither can sign for the other.
 *
 * The garden's site is known to the trust's by its address, as the documents
 * have it, and by the keys it publishes, as when it asks for the documents: see
 * `parents.ts`. An affiliate with no site signs on paper instead.
 */

const PATH = '/api/v1alpha1/signatures'

export const SignatureRequest = z.object({
  apiVersion: z.literal(API_VERSION),
  kind: z.literal('Signature'),
  spec: z.strictObject({
    /** The signature, as the site that sends it signed it: of which policy, and what it said, and as whom. See `proofs.ts`. */
    signed: Signed,
    /** How the key it did that with came after its earlier ones, first to last. */
    chain: z.array(Signed).max(1000).default([]),
  }),
})

/** A few words, and a key for every month there has been a site. */
const MOST_BYTES = 640 * 1024

/** Why a signature is refused that only the two organizations can settle, in person. */
const UNKNOWN_KEY = 'UnknownKey'
/** Nor does trying again help where only a person can write it down. */
const IN_REPOSITORY = 'KeptInRepository'

const REFUSED: Partial<Record<DraftError['code'], [number, string, string]>> = {
  not_found: [404, 'NotFound', 'There is no policy of that name that waits for your signature.'],
  changed_meanwhile: [409, 'Conflict', 'It has changed since, or been signed for you already. Read what is in force now.'],
  nothing_changed: [409, 'Conflict', 'It has been signed for you already.'],
  in_repository: [409, IN_REPOSITORY, 'The policy is kept in this organization’s repository, where its service cannot write. Send the signature on paper, for them to write down there.'],
  unknown_key: [403, UNKNOWN_KEY, 'The key you signed with is not the one you are known by here, and does not come after it. An officer of each has to meet, and confirm it.'],
  on_its_way: [409, 'Conflict', 'Another signature is still on its way into the documents. Send yours once it is in force.'],
}

/** `POST /api/v1alpha1/signatures`: an affiliate signs a policy that binds it. `url` is where its service is, which it has shown it is. */
export const takeSignature = async (site: Site, url: string | undefined, request: Request, changed: () => void): Promise<Response> => {
  if (!url) return failure(403, 'Forbidden', 'Only the organization that is bound signs for itself, from its own service.')
  let given: unknown
  try {
    given = await atMost(request, MOST_BYTES).json()
  } catch (error) {
    if (error instanceof TooLargeError) return failure(413, 'RequestEntityTooLarge', 'That is more than a signature.')
    return failure(400, 'BadRequest', 'Send a Signature as JSON.')
  }
  const read = SignatureRequest.safeParse(given)
  if (!read.success) return failure(422, 'Invalid', z.prettifyError(read.error))
  const { signed, chain } = read.data.spec
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '') ?? ''
  const claims = await readSentProof(signed, { from: url, to: site.url, token })
  if (!claims) return failure(422, 'Invalid', 'The signature was not made for this service, just now, with the key you asked with.')
  if (!claims.name && !claims.seal) return failure(422, 'Invalid', 'A signature is a name, or the seal.')
  const { handbook } = await inForce(site.tenant)
  const affiliate = Object.values(handbook.affiliates).find((one) => one.url && trimSlash(one.url) === url)
  if (!affiliate) return failure(403, 'Forbidden', 'These documents have no affiliate at that address.')
  try {
    const { inForce: done } = await countersign(site.tenant, affiliate.id, claims, { signed, chain })
    changed()
    return Response.json({ apiVersion: API_VERSION, kind: 'Signature', spec: { signed }, status: { policy: claims.sub, inForce: done } }, { status: 201, headers: NO_STORE })
  } catch (error) {
    const refused = error instanceof DraftError ? REFUSED[error.code] : undefined
    if (!refused) throw error
    return failure(...refused)
  }
}

/** The other organization's site did not take the signature: with what it said, for the log. Nothing is signed. */
export class UnansweredError extends Error {}

/**
 * Sign another organization's policy for this one, whose members have agreed
 * to it as it says now. `parent` is what this site knows it by.
 */
export const signTheirs = async (site: Site, parent: string, id: Id, by: string, signing: SignedAs): Promise<void> => {
  const [{ handbook: own }, standing, { organizations }, parents] = await Promise.all([inForce(site.tenant), standingOf(site.tenant, by), followedBy(site), parentsOf(site)])
  if (!signsFor(own, standing)) throw new DraftError('not_allowed')
  const followed = organizations.find((organization) => organization.id === parent)
  const service = followed?.parent && parents.find(({ name }) => name === followed.parent)
  if (!followed || !service) throw new DraftError('not_found')
  const theirs = newestOf(followed)
  const binding = bindingsOnUs(theirs).find((one) => one.id === id)
  if (!binding) throw new DraftError('not_found')
  const left = toSign(theirs, binding)
  if (!left || left.signed.them || agreementTo(own, theirs, id)?.agrees.digest !== left.digest) throw new DraftError('changed_meanwhile')

  const token = await askingToken({ issuer: site.url, key: await signingKey(site.tenant), audience: service.url })
  const response = await fetch(`${service.url}${PATH}`, {
    method: 'POST',
    redirect: 'error',
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ apiVersion: API_VERSION, kind: 'Signature', spec: await prove(site, { ...signing, organization: own.organization.name, policy: id, digest: left.digest, to: service.url }) } satisfies z.infer<typeof SignatureRequest>),
    signal: AbortSignal.timeout(60_000),
  }).catch((error: unknown) => {
    throw new UnansweredError(error instanceof Error ? error.message : String(error))
  })
  if (response.ok) {
    // It tells this site too, in a moment: whoever signed sees it now.
    await takeLatest(site, service).catch((error: unknown) => console.warn(`[procedure] what ${service.name} has in force could not be had:`, error instanceof Error ? error.message : error))
    return
  }
  const said = await atMost(response, MOST_BYTES).text().catch(() => '')
  if (said.includes(`"${UNKNOWN_KEY}"`)) throw new DraftError('unknown_key')
  if (said.includes(`"${IN_REPOSITORY}"`)) throw new DraftError('in_repository')
  if (response.status === 409) {
    // What is there now is something else than what was read here.
    await takeLatest(site, service).catch(() => {})
    throw new DraftError('changed_meanwhile')
  }
  throw new UnansweredError(`${new URL(service.url).host} answered ${response.status}: ${said.slice(0, 500)}`)
}
