import { createHash, randomUUID } from 'node:crypto'
import { importJWK, SignJWT } from 'jose'
import { SIGNED_LASTS_DAYS, signingKey } from './client-keys.ts'
import type { Site } from './site.ts'

/**
 * Having something sent by the service that delivers for all of them. This one
 * says whose account it is for, and never where that is: it signs that it
 * writes to them, which the id service asks to see before it tells that service
 * their address, and nobody else.
 *
 * Whoever looks after deliveries can read what was sent. So an email says no
 * more than they may know, and leads to a page for the rest.
 */

const VERSION = 'delivery.fairgarden.org/v1alpha1'
const REQUEST_TYPE = 'fg-delivery+jwt'
const WRITER_TYPE = 'fg-recipient+jwt'
/** It answers once the mail server has. */
const PATIENCE_MS = 20_000
/** What it says of a request that would be no better another time. */
const NEVER = new Set([400, 403, 409, 413, 422])

/** An email as this service writes it, whole: nothing is put around it. */
export interface Email {
  /** Who is writing, and what about in a word, which is in the address where the organization has one for each thing. */
  from?: { name?: string; mailbox?: string }
  subject: string
  html: string
  text: string
  /** After this it is old news, and is not sent. */
  expiresAt?: Date
  /** What it is a part of, and what kind of thing it is, as whoever looks after deliveries has them together. */
  campaign?: string
  tags?: string[]
}

/** It was not taken. `isFinal` where asking again would be no use. */
export class NotTaken extends Error {
  readonly isFinal: boolean
  constructor(message: string, { isFinal = false, cause }: { isFinal?: boolean; cause?: unknown } = {}) {
    super(message, { cause })
    this.name = 'NotTaken'
    this.isFinal = isFinal
  }
}

/** Signs for a site, with the key this service signs in to the id service with. */
export const signerOf = async (site: Site) => {
  const jwk = await signingKey(site.tenant)
  const key = await importJWK(jwk, jwk.alg)
  return (claims: Record<string, unknown>, typ: string, audience: string, goodFor: string) =>
    new SignJWT(claims).setProtectedHeader({ alg: jwk.alg, kid: jwk.kid, typ }).setIssuer(site.url).setAudience(audience).setJti(randomUUID()).setIssuedAt().setExpirationTime(goodFor).sign(key)
}

/** `digest` is of the body, so that nobody can send another with it. */
export const digestOf = (body: string): string => createHash('sha256').update(body).digest('base64url')

/** An email for one person. Once that service has it, what becomes of it is for whoever looks after deliveries to see. */
export const deliver = async (site: Site, url: string, account: string, { expiresAt, ...email }: Email, idempotencyKey: string): Promise<void> => {
  const sign = await signerOf(site)
  // That this service writes to them: for as long as one may be good, as an email can be sent again.
  const proof = await sign({ sub: account }, WRITER_TYPE, site.issuer, `${SIGNED_LASTS_DAYS}d`)
  const body = JSON.stringify({ apiVersion: VERSION, kind: 'Delivery', spec: { recipient: { account, proof }, method: 'Email', ...email, ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {}), idempotencyKey } })
  const token = await sign({ digest: digestOf(body) }, REQUEST_TYPE, url, '60s')
  let response: Response
  try {
    response = await fetch(`${url}/api/v1alpha1/deliveries`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.timeout(PATIENCE_MS),
      redirect: 'error',
    })
  } catch (error) {
    throw new NotTaken('The service that delivers email could not be reached', { cause: error })
  }
  // Nothing of what it said: it may quote what it was sent.
  if (!response.ok) throw new NotTaken(`The service that delivers email answered ${response.status}`, { isFinal: NEVER.has(response.status) })
}
