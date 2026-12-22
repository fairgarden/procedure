import { and, desc, eq } from 'drizzle-orm'
import { calculateJwkThumbprint, decodeJwt, importJWK, SignJWT, type JWK } from 'jose'
import { atMost, KEYS_PATH } from '@fairgarden/policy/delivery'
import { publicHalf, signingKey } from './client-keys.ts'
import { trimSlash } from './config.ts'
import { db } from './db.ts'
import { inForce } from './documents.ts'
import { DraftError } from './drafts.ts'
import { newestOf, followedBy, parentsOf } from './parents.ts'
import { standingOf } from './people.ts'
import type { Confirmed } from './proofs.ts'
import { confirmedKeys } from './schema.ts'
import { reaching } from './services.ts'
import type { Site } from './site.ts'

/**
 * Two organizations making sure of each other in person.
 *
 * A site is known to be another's by the keys it signs with, each signed by the
 * one before it: see `proofs.ts`. That chain ends when a key may have leaked,
 * as nothing signed with it can be relied on then, the next key among it. So
 * an officer of each meet. One shows a code on their own site, the other points
 * a phone at it, which opens a page of theirs that says whose key it is; and
 * once they say so it is known by that. Then the other way around. They can do
 * the same before the first agreement, to be sure from the start.
 *
 * The code is an address, with the digest of the key in it, and no secret: what
 * it stands on is whose screen it was on.
 */

/** Another organization that has a site, as this one knows it. */
export interface Party {
  name: string
  url: string
  /** One of its affiliates, whose address the documents say. */
  follows: boolean
}

/** A few keys. */
const MOST_BYTES = 64 * 1024
const STATEMENT_TYPE = 'fg-seen-key+jwt'

/** An address as one part of another. */
export const partOf = (url: string): string => Buffer.from(url).toString('base64url')
const addressIn = (part: string): string => Buffer.from(part, 'base64url').toString()

/** Every organization with a site that this one has to do with: its affiliates, and those it is one of. */
export const partiesOf = async (site: Site): Promise<Party[]> => {
  const [{ handbook }, { organizations }, parents] = await Promise.all([inForce(site.tenant), followedBy(site), parentsOf(site)])
  const affiliates = Object.values(handbook.affiliates).flatMap(({ name, url }) => (url ? [{ name, url: trimSlash(url), follows: true }] : []))
  const followed = organizations.flatMap((one) => {
    const url = one.parent && parents.find(({ name }) => name === one.parent)?.url
    return url ? [{ name: newestOf(one).organization.name || one.name, url: trimSlash(url), follows: false }] : []
  })
  return [...followed, ...affiliates]
}

/** The one that a part of an address says. */
export const partyIn = async (site: Site, part: string): Promise<Party | undefined> => {
  const url = addressIn(part)
  return (await partiesOf(site)).find((party) => party.url === url)
}

/** What this site shows another's officer: where a phone goes from it, on their own site. */
export const codeFor = async (site: Site, { url }: Party): Promise<string> =>
  `${url}/meet/${partOf(site.url)}/${await calculateJwkThumbprint(publicHalf(await signingKey(site.tenant)))}`

/** The key of another's with this digest, if it is one its site has now. */
export const keyShown = async (site: Site, party: Party, thumbprint: string): Promise<JWK | undefined> => {
  const response = await reaching(site, party)(`${party.url}${KEYS_PATH}`, { redirect: 'error', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) }).catch(() => undefined)
  if (!response?.ok) return undefined
  const { keys } = (await atMost(response, MOST_BYTES).json().catch(() => ({}))) as { keys?: JWK[] }
  for (const key of Array.isArray(keys) ? keys : []) {
    if ((await calculateJwkThumbprint(key).catch(() => undefined)) === thumbprint) return publicHalf(key)
  }
  return undefined
}

/** An officer here was with one of theirs, and saw this key on their screen. */
export const confirmKey = async (site: Site, part: string, thumbprint: string, by: string): Promise<void> => {
  if (!(await standingOf(site.tenant, by)).officer) throw new DraftError('not_allowed')
  const party = await partyIn(site, part)
  const key = party && (await keyShown(site, party, thumbprint))
  // Another one since: they show it again.
  if (!party || !key) throw new DraftError('unknown_key')
  const own = await signingKey(site.tenant)
  const statement = await new SignJWT({ key })
    .setProtectedHeader({ alg: own.alg, typ: STATEMENT_TYPE, jwk: publicHalf(own) })
    .setIssuer(site.url)
    .setSubject(party.url)
    .setIssuedAt()
    .sign(await importJWK(own, own.alg))
  await (await db())
    .insert(confirmedKeys)
    .values({ tenant: site.tenant, url: party.url, thumbprint, statement, confirmedBy: by })
    // Seen again: it is the last one they are known by.
    .onConflictDoUpdate({ target: [confirmedKeys.tenant, confirmedKeys.url, confirmedKeys.thumbprint], set: { statement, confirmedBy: by, confirmedAt: new Date() } })
}

/** The keys that another organization was seen to have, the last one first, each with what this site said of it. */
export const confirmedOf = async (tenant: string, url: string | undefined): Promise<(Confirmed & { thumbprint: string; statement: string })[]> => {
  if (!url) return []
  const rows = await (await db())
    .select()
    .from(confirmedKeys)
    .where(and(eq(confirmedKeys.tenant, tenant), eq(confirmedKeys.url, trimSlash(url))))
    .orderBy(desc(confirmedKeys.confirmedAt))
  return rows.map(({ thumbprint, statement, confirmedAt }) => ({ thumbprint, statement, at: confirmedAt, key: (decodeJwt(statement) as { key: JWK }).key }))
}
