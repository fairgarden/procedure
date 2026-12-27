import { generateKeyPairSync, randomUUID } from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { SignJWT, type JWK } from 'jose'
import { afterAll, beforeAll } from 'vitest'
import { sendEvent, type SecurityEvent } from '@fairgarden/policy/signals'

/** What an ID token says of somebody, besides who made it and for whom. */
export interface Says {
  sub: string
  /** When it was read, in seconds: now, unless it is said. */
  iat?: number
  sid?: string
  [claim: string]: unknown
}

/**
 * The id service, as far as somebody signs in with it and it sends events: it
 * answers over HTTP, under the hostname of each site as on a preview, and says
 * of somebody what a test has it say.
 */
export const useIdService = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const key = { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'id', alg: 'ES256' }
  const published = { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'id', alg: 'ES256', use: 'sig' }
  /** What was asked for ahead of a browser, and what each code is good for. */
  const pushed = new Map<string, URLSearchParams>()
  const codes = new Map<string, Says & { nonce: string }>()
  const service = {
    url: '',
    key,
    /** Which claims it says that it has: another release of it has others. */
    claims: ['sub', 'sid', 'iat', 'name', 'email', 'email_verified', 'membership'],
    down: false,
    /** What happens once it has made an ID token, and before anybody has that: nobody gets it where this throws. */
    meanwhile: undefined as (() => Promise<unknown>) | undefined,
    /** How often it was asked what it says of itself. */
    asked: 0,
    issuer: (tenant: string) => `${service.url}/${tenant}`,
    /** What somebody who was sent to `to` comes back with, once the id service has let them in. */
    letIn(to: string, says: Says): URLSearchParams {
      const request = pushed.get(new URL(to).searchParams.get('request_uri') ?? '')
      if (!request) throw new Error('Nothing was asked for ahead of them')
      const code = randomUUID()
      codes.set(code, { ...says, nonce: request.get('nonce')! })
      return new URLSearchParams({ code, state: request.get('state')! })
    },
    /** Tell a service of a site, at `to`, what happened. */
    tell: (tenant: string, to: string, event: SecurityEvent extends infer Event ? (Event extends SecurityEvent ? Omit<Event, 'jti'> : never) : never, send: typeof fetch) =>
      sendEvent({ issuer: service.issuer(tenant), key, to, fetch: send }, { ...event, jti: randomUUID() } as SecurityEvent),
  }

  const answer = async (tenant: string, path: string, body: URLSearchParams): Promise<[status: number, body: unknown]> => {
    const issuer = service.issuer(tenant)
    if (path === '.well-known/openid-configuration') {
      service.asked += 1
      return [
        200,
        {
          issuer,
          jwks_uri: `${issuer}/jwks`,
          authorization_endpoint: `${issuer}/auth`,
          token_endpoint: `${issuer}/token`,
          pushed_authorization_request_endpoint: `${issuer}/request`,
          end_session_endpoint: `${issuer}/session/end`,
          scopes_supported: ['openid', 'profile', 'email', 'membership'],
          claims_supported: service.claims,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['private_key_jwt'],
          dpop_signing_alg_values_supported: ['ES256'],
          id_token_signing_alg_values_supported: ['ES256'],
        },
      ]
    }
    if (path === 'jwks') return [200, { keys: [published] }]
    if (path === 'request') {
      const uri = `urn:ietf:params:oauth:request_uri:${randomUUID()}`
      pushed.set(uri, body)
      return [201, { request_uri: uri, expires_in: 60 }]
    }
    if (path === 'token') {
      const says = codes.get(body.get('code') ?? '')
      if (!says) return [400, { error: 'invalid_grant' }]
      codes.delete(body.get('code')!)
      const { sub, iat = Math.floor(Date.now() / 1000), ...claims } = says
      const token = await new SignJWT(claims).setProtectedHeader({ alg: 'ES256', kid: 'id' }).setIssuer(issuer).setAudience('procedure').setSubject(sub).setIssuedAt(iat).setExpirationTime('1h').sign(privateKey)
      const { meanwhile } = service
      service.meanwhile = undefined
      try {
        await meanwhile?.()
      } catch (error) {
        return [400, { error: 'invalid_grant', error_description: String(error) }]
      }
      return [200, { access_token: randomUUID(), token_type: 'DPoP', expires_in: 60, id_token: token }]
    }
    return [404, {}]
  }

  let server: http.Server
  beforeAll(async () => {
    server = http.createServer(async (req, res) => {
      const [, tenant, path] = /^\/([a-z0-9.-]+)\/([^?]*)/.exec(req.url ?? '') ?? []
      let body = ''
      for await (const chunk of req) body += chunk
      const [status, said] = service.down ? [503, {}] : await answer(tenant ?? '', path ?? '', new URLSearchParams(body))
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(said))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    service.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    process.env.FG_PROCEDURE_ID_URL = `${service.url}/{tenant}`
  })
  afterAll(() => void server?.close())
  return service
}
