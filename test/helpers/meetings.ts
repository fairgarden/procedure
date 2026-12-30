import { createHash, generateKeyPairSync } from 'node:crypto'
import { importJWK, SignJWT, type JWK } from 'jose'
import { vi } from 'vitest'
import { ofItsMeeting } from './of-a-meeting'

export { meetingAt, ofItsMeeting } from './of-a-meeting'

/** What each of them publishes, by its address. */
const PUBLISHED = new Map<string, JWK>()

/** The meetings service of a site, as one that this service has to answer: with a key of its own, and nobody else there. */
export const meetingsOf = (tenant: string) => {
  const issuer = `https://meetings.${tenant}/meetings`
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const key = { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256' }
  PUBLISHED.set(`${issuer}/auth/jwks`, { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256', use: 'sig' })

  /** Every site there is as it is set up for that, for as long as the test runs. */
  const there = ({ storage = true }: { /** With a place of its own to keep files, unless the tests have one already. */ storage?: boolean } = {}) => {
    for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
    if (storage) vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(24000 + (process.pid % 1000)))
    vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', 'https://meetings.{tenant}/meetings')
    const real = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      if (url.hostname === '127.0.0.1') return real(input, init)
      const published = PUBLISHED.get(url.href)
      if (!published) throw new Error(`Nobody is at ${url.href}`)
      return Response.json({ keys: [published] })
    })
  }

  /** What it asks, or tells with a `body`, of `/api/v1alpha1/{path}`. */
  const ask = async (path: string, body?: unknown): Promise<{ code: number; body: any }> => {
    const told = typeof body === 'object' && body !== null && 'spec' in body && typeof body.spec === 'object' && body.spec !== null ? { ...body, spec: ofItsMeeting(body.spec) } : body
    const sent = told === undefined ? undefined : JSON.stringify(told)
    const token = await new SignJWT({ digest: createHash('sha256').update(sent ?? path).digest('base64url') })
      .setProtectedHeader({ alg: 'ES256', kid: 'one', typ: 'fg-decision+jwt' })
      .setIssuer(issuer)
      .setAudience(`https://${tenant}`)
      .setIssuedAt()
      .setExpirationTime('1m')
      .sign(await importJWK(key, 'ES256'))
    const request = new Request(`https://${tenant}/api/v1alpha1/${path}`, { method: sent === undefined ? 'GET' : 'POST', headers: { host: tenant, authorization: `Bearer ${token}` }, body: sent })
    const [, uid = '', part] = path.split('/')
    const { readDecision, readDecisionChange, takeApproval, takeDecision } = await import('@fairgarden/procedure/lib/meeting-decisions')
    const segment = `host~${tenant}`
    const response = await (sent !== undefined
      ? part === 'approval'
        ? takeApproval(segment, request, uid)
        : takeDecision(segment, request)
      : part === 'change'
        ? readDecisionChange(segment, request, uid)
        : readDecision(segment, request, uid))
    return { code: response.status, body: await response.json() }
  }
  return { minutes: `${issuer}/kwfqzvrt/minutes`, there, ask }
}
