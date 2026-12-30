import { createHash } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import { atMost, claimedIssuer, KEYS_PATH } from '@fairgarden/policy/delivery'
import { servicesOf } from './services.ts'
import type { Site } from './site.ts'

/**
 * What another service of the site asks of this one for itself, and for nobody
 * who is signed in to it: signed with the key it signs in to the id service
 * with, whose other half it publishes at `/auth/jwks`. What it signed is good
 * for this site and these very words, for two minutes. That is the body, or
 * for something that is only looked up, which has none, where it is.
 */

const PATH = '/api/v1alpha1/'
/** Far more than anything a service has to say. */
const MOST_BYTES = 64 * 1024

const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>()
const keysOf = (url: string) => {
  const known = keys.get(url)
  if (known) return known
  if (keys.size > 200) keys.clear()
  const found = createRemoteJWKSet(new URL(`${url}${KEYS_PATH}`), { cacheMaxAge: 60_000 })
  keys.set(url, found)
  return found
}

/** What comes after `/api/v1alpha1/` in an address, with any query: what somebody signs who sends nothing else. */
const askedFor = (url: string): string => {
  const { pathname, search } = new URL(url)
  return `${pathname.slice(pathname.indexOf(PATH) + PATH.length)}${search}`
}

/** What a service sent, once it is known to be from `name`, for this: undefined for anybody else. Throws `TooLargeError`. */
export const signedBy = async (site: Site, request: Request, { name, typ }: { /** What the service is called to the id service: `meetings`. */ name: string; /** What the header of its token says, so that one for anything else is of no use here. */ typ: string }): Promise<{ sent: string } | undefined> => {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  const issuer = claimedIssuer(request)
  // Not one of an organization that follows this one, whatever that is called.
  const service = (await servicesOf(site)).find((one) => !one.follows && one.name === name && one.url === issuer)
  if (!token || !service) return undefined
  const sent = request.method === 'GET' ? '' : await atMost(request, MOST_BYTES).text()
  let payload: JWTPayload
  try {
    ;({ payload } = await jwtVerify(token, keysOf(service.url), { issuer: service.url, audience: site.url, typ, maxTokenAge: '2m', clockTolerance: 5, requiredClaims: ['exp', 'digest'] }))
  } catch {
    return undefined
  }
  const digest = createHash('sha256').update(request.method === 'GET' ? askedFor(request.url) : sent).digest('base64url')
  return payload.digest === digest ? { sent } : undefined
}
