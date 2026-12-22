import { decodeJwt, decodeProtectedHeader, EmbeddedJWK, importJWK, jwtVerify, SignJWT, type JWK } from 'jose'
import { z } from 'zod'
import { chainTo, LINK_TYPE, publicHalf, signingKey } from './client-keys.ts'
import { bindingsIn, type BindingPolicy } from './handbook/bindings.ts'
import type { Side } from './handbook/agreed.ts'
import { AgreedDigest, Id, Signature, type Handbook, type Proof, type Signing } from './handbook/model.ts'
import type { Site } from './site.ts'

/**
 * That an organization signed something, for whoever has the document years
 * later: the name or the seal is for people to read, and this for them to check
 * it by.
 *
 * The site signs what its signatory did with the key it signs in to the id
 * service with, and publishes. It has another every month, and does not keep the
 * old ones, so a change to an agreement is signed with another key than the
 * agreement was. What shows that the same organization has both is a chain, from
 * the one key to the other, each signed by the one before it (`chainTo` in
 * `client-keys.ts`). A site sends all of its own; the document keeps the part
 * from the last signature there is of that organization to this one, and so
 * holds everything it takes to check it, with neither site there to ask.
 *
 * After a leak the chain starts over, for whoever had the key could have made
 * one as well. Nothing signed with the next key is taken then, until an officer
 * of each has met the other and seen that it is theirs: see `meeting.ts`.
 */

const PROOF_TYPE = 'fg-agreement+jwt'
const ALGORITHMS = ['ES256']

/** What a signature says, as its site signed it. */
const Claims = z.object({
  /** Where the site is that signed it. */
  iss: z.url(),
  /** Whom it was signed for, where that has a site. */
  aud: z.url().optional(),
  /** The binding policy, by its id. */
  sub: Id,
  digest: AgreedDigest,
  iat: z.number(),
  /** What the organization calls itself. */
  organization: z.string().max(200).optional(),
  ...z.object(Signature.shape).pick({ name: true, as: true, seal: true }).shape,
})
export type Claims = z.infer<typeof Claims>

interface Read {
  claims: Claims
  /** What it was signed with. */
  key: JWK
}

/** What a site signed, checked against the key in it. Throws for anything else. */
const read = async (signed: string, options?: Parameters<typeof jwtVerify>[2]): Promise<Read> => {
  const { payload, protectedHeader } = await jwtVerify(signed, EmbeddedJWK, { ...options, typ: PROOF_TYPE, algorithms: ALGORITHMS })
  return { claims: Claims.parse(payload), key: protectedHeader.jwk as JWK }
}

/** A key that somebody was shown is another organization's, and when. */
export interface Confirmed {
  key: JWK
  at: Date
}

const isSame = (a: JWK, b: JWK) => a.kty === b.kty && a.crv === b.crv && a.x === b.x && a.y === b.y

/** Whether each of these is signed by the one before it, from one key to another. */
const reaches = async (from: JWK, chain: readonly string[], to: JWK): Promise<boolean> => {
  let at = from
  try {
    for (const link of chain) {
      const { payload } = await jwtVerify(link, await importJWK(at, 'ES256'), { typ: LINK_TYPE, algorithms: ALGORITHMS })
      at = payload.jwk as JWK
    }
  } catch {
    return false
  }
  return isSame(at, to)
}

/** The part of a whole chain that goes from one key to another. Undefined where there is none. */
const between = async (from: JWK, chain: readonly string[], to: JWK): Promise<string[] | undefined> => {
  if (isSame(from, to)) return []
  try {
    const start = chain.findIndex((link) => decodeProtectedHeader(link).kid === from.kid)
    const part = start < 0 ? [] : chain.slice(start)
    return part.length > 0 && (await reaches(from, part, to)) ? part : undefined
  } catch {
    return undefined
  }
}

/** When a site signed something, for telling which came last. */
const signedAt = ({ proof }: Signature) => decodeJwt(proof!.signed).iat ?? 0

/** What a signature says of whoever signed: where its site is, and what it calls itself. Undefined for one on paper. Only what it says: see `provenIn`. */
export const signerOf = ({ proof }: Signature): { url: string; organization?: string; key: JWK } | undefined => {
  if (!proof) return undefined
  try {
    const { iss, organization } = decodeJwt<{ organization?: string }>(proof.signed)
    return { url: iss!, ...(organization ? { organization } : {}), key: decodeProtectedHeader(proof.signed).jwk as JWK }
  } catch {
    return undefined
  }
}

const DAY = 24 * 60 * 60
/** Whether it can have been that day where it was signed, or where it was taken: neither is ever more than a day from the day in UTC. */
const isDayOf = (day: string, seconds: number) => Math.abs(Date.parse(`${day}T00:00:00Z`) / 1000 - Math.floor(seconds / DAY) * DAY) <= DAY

/**
 * The signature that one is held against, to tell that it is the same
 * organization's: its last one of the same agreement; or, for the first of an
 * agreement, its last one of any other between the same two.
 */
const provenBefore = (handbook: Pick<Handbook, 'policies' | 'pnp'>, binding: BindingPolicy, side: Side, signing?: Signing): Signature | undefined => {
  const signings = binding.binds.signings ?? []
  const at = signing ? signings.indexOf(signing) : -1
  const proven = (among: readonly Signing[]) => among.flatMap((one) => (one[side]?.proof ? [one[side]] : []))
  const own = proven(at < 0 ? signings.filter(({ us, them }) => us && them) : signings.slice(0, at)).at(-1)
  if (own) return own
  const until = signing?.[side]?.proof ? signedAt(signing[side]) : Infinity
  return bindingsIn(handbook)
    .filter(({ id, binds }) => id !== binding.id && binds.who === binding.binds.who)
    .flatMap(({ binds }) => proven(binds.signings ?? []))
    .filter((one) => signedAt(one) <= until)
    .sort((a, b) => signedAt(a) - signedAt(b))
    .at(-1)
}

/** Every signature of one side's that can be checked, of any agreement between the same two, the last one first. */
const provenOf = (handbook: Pick<Handbook, 'policies' | 'pnp'>, who: string, side: Side): Signature[] =>
  bindingsIn(handbook)
    .filter(({ binds }) => binds.who === who)
    .flatMap(({ binds }) => (binds.signings ?? []).flatMap((one) => (one[side]?.proof ? [one[side]] : [])))
    .sort((a, b) => signedAt(b) - signedAt(a))

/** The last key that somebody is known by here: what they last signed with, or were seen to have since. Undefined for whoever has never been known by one. */
const lastKnown = async (documents: Pick<Handbook, 'policies' | 'pnp'>, who: string, side: Side, confirmed: readonly Confirmed[]): Promise<JWK | undefined> => {
  const [signed] = provenOf(documents, who, side)
  const seen = [...confirmed].sort((a, b) => b.at.getTime() - a.at.getTime()).at(0)
  if (seen && (!signed || seen.at.getTime() >= signedAt(signed) * 1000)) return seen.key
  return signed && (await read(signed.proof!.signed)).key
}

/** How much of a chain is kept of somebody nobody has known yet: a year of it, to find a key in that they were seen to have. */
const KEPT_OF_STRANGERS = 12

/** What of a site's chain the documents keep, beside what it signed. */
const kept = async ({ signed, chain }: Sent, ...from: (JWK | undefined)[]): Promise<Proof> => {
  const { key } = await read(signed)
  let since: string[] | undefined
  for (const one of from) since ??= one && (await between(one, chain, key))
  since ??= chain.slice(-KEPT_OF_STRANGERS)
  return { signed, ...(since.length > 0 ? { since } : {}) }
}

/** What a site sends: what it signed, and all of its chain. */
export interface Sent {
  signed: string
  chain: string[]
}

/** Sign something for the organization whose site this is. */
export const prove = async (site: Pick<Site, 'tenant' | 'url'>, { policy, digest, to, organization, name, as, seal }: { policy: Id; digest: string; /** The other's site. */ to?: string; /** What this one calls itself. */ organization?: string } & Pick<Signature, 'name' | 'as' | 'seal'>): Promise<Sent> => {
  const key = await signingKey(site.tenant)
  const claims = { digest, ...(organization ? { organization } : {}), ...(name ? { name } : {}), ...(as ? { as } : {}), ...(seal ? { seal } : {}) }
  const token = new SignJWT(claims).setProtectedHeader({ alg: key.alg, typ: PROOF_TYPE, jwk: publicHalf(key) }).setIssuer(site.url).setSubject(policy).setIssuedAt()
  if (to) token.setAudience(to)
  return { signed: await token.sign(await importJWK(key, key.alg)), chain: await chainTo(site.tenant, key.kid) }
}

/** What of it goes with a signature in the documents, to be put to this policy next. */
export const proofFor = async (sent: Sent, documents: Pick<Handbook, 'policies' | 'pnp'>, binding: BindingPolicy, side: Side, confirmed: readonly Confirmed[] = []): Promise<Proof> => {
  const before = provenBefore(documents, binding, side)?.proof
  return kept(sent, before && (await read(before.signed)).key, await lastKnown(documents, binding.binds.who, side, confirmed))
}

/** Whether what a site sent is signed with the key it is known by here, or one that comes after that; or it has never been known by any. */
export const isKnown = async (sent: Sent, documents: Pick<Handbook, 'policies' | 'pnp'>, { binds: { who } }: BindingPolicy, side: Side, confirmed: readonly Confirmed[]): Promise<boolean> => {
  const known = await lastKnown(documents, who, side, confirmed)
  return !known || (await between(known, sent.chain, (await read(sent.signed)).key)) !== undefined
}

/**
 * What another site says it signed, just now, for this one: signed with the key
 * it has shown is its own, in the token it asks with. Undefined where any of
 * that is not so.
 */
export const readSentProof = async (signed: string, { from, to, token }: { from: string; to: string; token: string }): Promise<Claims | undefined> => {
  try {
    const { claims, key } = await read(signed, { issuer: from, audience: to, maxTokenAge: '10m', clockTolerance: 60 })
    await jwtVerify(token, await importJWK(key, 'ES256'), { issuer: from, audience: to, algorithms: ALGORITHMS })
    return claims
  } catch {
    return undefined
  }
}

/** What there is to say of a signature, to whoever relies on it. */
export type Proven =
  | { valid: false }
  | {
      valid: true
      /** Where it was signed. */
      host: string
      /** The last time that organization signed something here, and whether a chain shows that this is the same one. */
      before?: { on: string; same: boolean }
      /** When somebody here saw that the key is theirs. */
      met?: Date
    }

/** Check a signature in the documents. Undefined where there is only a name or a seal, as on paper. */
export const provenIn = async (handbook: Pick<Handbook, 'policies' | 'pnp'>, binding: BindingPolicy, signing: Signing, side: Side, confirmed: readonly Confirmed[] = []): Promise<Proven | undefined> => {
  const signature = signing[side]
  if (!signature?.proof) return undefined
  try {
    const { claims, key } = await read(signature.proof.signed)
    // What the document says beside it is what was signed.
    if (signature.paper || claims.sub !== binding.id || claims.digest !== signing.digest || !isDayOf(signature.on, claims.iat) || (['name', 'as', 'seal'] as const).some((part) => claims[part] !== signature[part])) return { valid: false }
    const [before, since] = [provenBefore(handbook, binding, side, signing), signature.proof.since ?? []]
    const from = before?.proof && (await read(before.proof.signed).catch(() => undefined))
    const same = from !== undefined && (await between(from.key, since, key)) !== undefined
    let met: Date | undefined
    for (const one of confirmed) if (await between(one.key, since, key)) met = one.at
    return { valid: true, host: new URL(claims.iss).host, ...(before ? { before: { on: before.on, same } } : {}), ...(met ? { met } : {}) }
  } catch {
    return { valid: false }
  }
}

/*
 * Saying so to somebody else.
 */

const SEEN_TYPE = 'fg-seen-keys+jwt'

/** What one side's site says of the other's keys that an officer of its saw in person, for whoever has only the agreement's file. */
export interface Seen {
  signed: string
  /** How the key it says so with comes after the one it last signed the agreement with. */
  since?: string[]
}

/** Say which keys of another's were seen here, and when. Undefined where this side never signed with a key, which is what shows that it is who says so. */
export const sayWhatWasSeen = async (site: Pick<Site, 'tenant' | 'url'>, other: string, confirmed: readonly Confirmed[], own: readonly (Signature | undefined)[]): Promise<Seen | undefined> => {
  const last = own.findLast((one) => one?.proof)
  if (!last || confirmed.length === 0) return undefined
  const key = await signingKey(site.tenant)
  const signed = await new SignJWT({ seen: confirmed.map((one) => ({ key: publicHalf(one.key), at: one.at.toISOString() })) })
    .setProtectedHeader({ alg: key.alg, typ: SEEN_TYPE, jwk: publicHalf(key) })
    .setIssuer(site.url)
    .setSubject(other)
    .setIssuedAt()
    .sign(await importJWK(key, key.alg))
  const since = await between(signerOf(last)!.key, await chainTo(site.tenant, key.kid), publicHalf(key))
  return since && { signed, ...(since.length > 0 ? { since } : {}) }
}

/** What was said of that, where it was that side who said it: with the key it last signed with, or one that comes after it. Nothing, otherwise. */
export const readWhatWasSeen = async ({ signed, since = [] }: Seen, by: Signature | undefined, about: string | undefined): Promise<Confirmed[]> => {
  const signer = by && signerOf(by)
  if (!signer || !about) return []
  try {
    const { payload, protectedHeader } = await jwtVerify<{ seen: { key: JWK; at: string }[] }>(signed, EmbeddedJWK, { typ: SEEN_TYPE, algorithms: ALGORITHMS, issuer: signer.url, subject: about })
    if ((await between(signer.key, since, protectedHeader.jwk as JWK)) === undefined) return []
    return payload.seen.map(({ key, at }) => ({ key, at: new Date(at) }))
  } catch {
    return []
  }
}
