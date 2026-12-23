import { notFound } from 'next/navigation'
import { trimSlash } from './config.ts'
import { inForce, versionAt } from './documents.ts'
import { followedOf } from './followed-page.ts'
import { agreedDigest, agreedPieces, toSign, type AgreedPiece, type Side } from './handbook/agreed.ts'
import { bindingsOnUs, boundIn, isBinding, type BindingPolicy } from './handbook/bindings.ts'
import type { Handbook, Id, Signing } from './handbook/model.ts'
import { confirmedOf } from './meeting.ts'
import { documentsAt, newestOf, parentsOf, type FollowedOrganization } from './parents.ts'
import type { Standing } from './people.ts'
import { provenIn, type Confirmed, type Proven } from './proofs.ts'
import type { Site } from './site.ts'
import { readerOf } from './viewer.ts'

/**
 * One time that an agreement is signed: what was signed, and by whom, put
 * together again from the documents as they were at that moment. The same for
 * an organization's own agreements, and for one that another binds it with.
 */

/** The documents a policy is in, as they were at a moment. Undefined where they cannot be had. */
export type ReadAt = (asOf: string) => Promise<Handbook | undefined>

export const ownAt =
  (site: Pick<Site, 'tenant'>): ReadAt =>
  async (asOf) =>
    (await versionAt(site.tenant, new Date(asOf)))?.handbook

export const theirsAt =
  (site: Site, { parent }: Pick<FollowedOrganization, 'parent'>): ReadAt =>
  async (asOf) => {
    const service = (await parentsOf(site)).find(({ name }) => name === parent)
    return service && documentsAt(site, service, asOf)
  }

/** What was signed, as it was: undefined where it cannot be had, or is not what they signed. */
export const piecesAt = async (read: ReadAt, { asOf, digest }: Pick<Signing, 'asOf' | 'digest'>, id: Id): Promise<AgreedPiece[] | undefined> => {
  const then = await read(asOf).catch((error: unknown) => void console.warn('[procedure] what was signed could not be read:', error instanceof Error ? error.message : error))
  const binding = then && Object.hasOwn(then.policies, id) ? then.policies[id] : undefined
  return then && binding && isBinding(binding) && agreedDigest(then, binding, [digest]) === digest ? agreedPieces(then, binding) : undefined
}

type Confirming = Record<Side, readonly (Confirmed & { statement?: string })[]>

export interface SignedOnce {
  site: Site
  standing: Standing
  /** The documents that the binding policy is in, as they are now, and whose they are. */
  handbook: Handbook
  binding: BindingPolicy
  /** Counted from one. The next, where it is yet to be signed by both. */
  number: number
  signing: Pick<Signing, 'digest' | Side> & Partial<Signing>
  /** What each side is called, and where its site is. */
  parties: Record<Side, { name: string; url?: string }>
  /** Whoever is reading is read first. */
  first: Side
  /** The address of the policy it is about, here. */
  about: string
  /** As both last signed it before, and as it is signed this time. */
  before?: AgreedPiece[]
  after?: AgreedPiece[]
  /** There was a time before, whether or not what it said can be had. */
  isChange: boolean
  proven: Partial<Record<Side, Proven>>
  confirmed: Confirming
}

const provenBoth = async (handbook: Handbook, binding: BindingPolicy, signing: Signing, confirmed: Confirming): Promise<SignedOnce['proven']> => {
  const [us, them] = await Promise.all([provenIn(handbook, binding, signing, 'us', confirmed.us), provenIn(handbook, binding, signing, 'them', confirmed.them)])
  return { ...(us ? { us } : {}), ...(them ? { them } : {}) }
}

/** What each side of a policy's signatures comes to, for the time that counts now. */
export const provenNow = provenBoth

/** One of a policy's, by its number, or `next`. */
const once = async (
  { handbook, binding, ...rest }: Pick<SignedOnce, 'site' | 'standing' | 'handbook' | 'binding' | 'parties' | 'first' | 'about'>,
  given: string,
  read: ReadAt
): Promise<SignedOnce> => {
  const signings = binding.binds.signings ?? []
  const [us, them] = await Promise.all((['us', 'them'] as const).map((side) => confirmedOf(rest.site.tenant, rest.parties[side].url)))
  const confirmed = { us, them }
  if (given === 'next') {
    const left = toSign(handbook, binding) ?? notFound()
    const signing = signings.find((one) => one.digest === left.digest && one === signings.at(-1))
    return {
      ...rest,
      handbook,
      binding,
      number: signings.filter((one) => one.us && one.them).length + 1,
      signing: { digest: left.digest, ...left.signed },
      before: left.since && (await piecesAt(read, left.since, binding.id)),
      after: agreedPieces(handbook, binding),
      isChange: left.since !== undefined,
      proven: signing ? await provenBoth(handbook, binding, signing, confirmed) : {},
      confirmed,
    }
  }
  const number = Number(given)
  const signing = Number.isSafeInteger(number) && number > 0 ? signings[number - 1] : undefined
  if (!signing?.us || !signing.them) notFound()
  const [before, after] = await Promise.all([number > 1 ? piecesAt(read, signings[number - 2], binding.id) : undefined, piecesAt(read, signing, binding.id)])
  return { ...rest, handbook, binding, number, signing, before, after, isChange: number > 1, proven: await provenBoth(handbook, binding, signing, confirmed), confirmed }
}

type Params<Extra = object> = Promise<{ tenant: string; locale: string; policy: string; signing: string } & Extra>

/** Of this organization's own, as a page or a file of it is asked for. Not found, for anything else. */
export const ourSigned = async (params: Params): Promise<SignedOnce> => {
  const { policy: id, signing } = await params
  const about = `/policies/${encodeURIComponent(id)}`
  const { site, standing } = await readerOf(params, `${about}/signed/${encodeURIComponent(signing)}`)
  const { handbook } = await inForce(site.tenant)
  const binding = Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined
  if (!binding || !isBinding(binding)) notFound()
  return once({ site, standing, handbook, binding, parties: partiesIn(handbook, binding, site.url), first: 'us', about }, signing, ownAt(site))
}

/** Of another's, that binds this one. */
export const theirSigned = async (params: Params<{ parent: string }>): Promise<SignedOnce> => {
  const { policy: id, signing } = await params
  const { site, standing, parent, from } = await followedOf(params, `/policies/${encodeURIComponent(id)}/signed/${encodeURIComponent(signing)}`)
  const handbook = newestOf(parent)
  const binding = bindingsOnUs(handbook).find((one) => one.id === id) ?? notFound()
  const [{ handbook: own }, parents] = await Promise.all([inForce(site.tenant), parentsOf(site)])
  const parties = { us: { name: parent.name, url: parents.find(({ name }) => name === parent.parent)?.url }, them: { name: own.organization.name, url: site.url } }
  return once({ site, standing, handbook, binding, parties, first: 'them', about: `${from}/policies/${id}` }, signing, theirsAt(site, parent))
}

/** Who the two are, by the documents of the one whose policy it is. */
export const partiesIn = (handbook: Handbook, { binds: { who } }: BindingPolicy, url: string): SignedOnce['parties'] => {
  const bound = boundIn(handbook, who)
  const there = bound?.kind === 'affiliate' ? handbook.affiliates[bound.id].url : undefined
  return { us: { name: handbook.organization.name, url }, them: { name: bound?.name ?? who, ...(there ? { url: trimSlash(there) } : {}) } }
}
