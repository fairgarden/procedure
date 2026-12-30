import { generateKeyPairSync, randomUUID } from 'node:crypto'
import http from 'node:http'
import type { JWK } from 'jose'
import Provider from 'oidc-provider'
import { sendEvent, type SecurityEvent } from '@fairgarden/policy/signals'
import { mockMeetings } from './mock-meetings.ts'
import { mockMembers } from './mock-members.ts'

/**
 * Stands in for the id service, so this service's browser tests need nothing
 * but itself: an OpenID Provider (oidc-provider's own development screens: any
 * login, any password) that knows this service as a client.
 *
 * Whatever login is typed is the account and its email address. The name is
 * what comes before the `-`, and they are a member in good standing unless it
 * is `guest`, or `ada`, who is an advisor and no member. `pat` is the
 * Secretary, wherever there is such a position.
 * Members is under `/members`: see `mock-members.ts`; and Meetings under
 * `/meetings`: see `mock-meetings.ts`.
 *
 * It cannot be reached by whoever signs in for a page with `away` in its query.
 *
 * `POST /test/event` has it say what happened to somebody since, as the id
 * service does: `{ sub, kind }`, with the `claims` that are others now. A
 * sign-in that ended is the last of theirs.
 *
 * Run with `node e2e/mock-id.ts`; Playwright starts it.
 */

const PORT = Number(process.env.MOCK_ID_PORT ?? 3141)
const ISSUER = `http://localhost:${PORT}`
const SERVERS = { procedure: process.env.PROCEDURE_URL ?? 'http://localhost:3140' }

/** The logo it is given, named as the id service names one. */
const LOGO = '0123456789abcdef0123456789abcdef.svg'

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'mock-id', alg: 'ES256', use: 'sig' }

/** What each has been given, as the members service would say. Ana and Sam are the first officers. */
const ROLES: Record<string, string[]> = { ana: ['officers'], sam: ['officers'], pat: ['Secretary'], eve: ['Events Committee Head'], pru: ['Programs Committee Head'] }

/** What somebody shares now that is something else than their login says; and the last sign-in of each. */
const changed = new Map<string, Record<string, string | boolean | null>>()
const lastSignIn = new Map<string, string>()

const provider = new Provider(ISSUER, {
  // As strict as the id service is: FAPI 2.0, for every client.
  clients: Object.entries(SERVERS).map(([id, url]) => ({
    client_id: id,
    token_endpoint_auth_method: 'private_key_jwt',
    jwks_uri: `${url}/auth/jwks`,
    redirect_uris: [`${url}/auth/callback`],
    post_logout_redirect_uris: [url],
    require_pushed_authorization_requests: true,
    dpop_bound_access_tokens: true,
    id_token_signed_response_alg: 'ES256',
  })),
  clientAuthMethods: ['private_key_jwt'],
  features: {
    fapi: { enabled: true, profile: '2.0' },
    pushedAuthorizationRequests: { enabled: true, requirePushedAuthorizationRequests: true },
  },
  // The service is on this machine, which oidc-provider would not ask.
  fetch: (url, options) => fetch(url, { headers: options?.headers, signal: options?.signal }),
  jwks: { keys: [jwk] } as never,
  cookies: { keys: ['mock-id'] },
  claims: {
    openid: ['sub'],
    email: ['email', 'email_verified'],
    profile: ['name', 'locale'],
    membership: ['membership'],
  },
  conformIdTokenClaims: false,
  // Whatever is typed as the login is the account, and its email address.
  async findAccount(_ctx, sub) {
    return {
      accountId: sub,
      async claims() {
        const name = sub.split('-')[0]
        return {
          sub,
          email: sub,
          email_verified: true,
          name: name.charAt(0).toUpperCase() + name.slice(1),
          ...(name === 'guest' ? {} : { membership: { status: name === 'ada' ? 'advisor' : 'active', since: '2026-01-01T00:00:00Z', roles: ROLES[name] ?? [] } }),
          ...changed.get(sub),
        }
      },
    }
  },
})

// As the id service does, it says in every ID token which sign-in that is from: oidc-provider, only to a client that asks.
provider.Client.prototype.includeSid = () => true
provider.on('grant.success', ({ oidc }) => {
  const { accountId, sid } = oidc.entities.AuthorizationCode ?? {}
  if (accountId && sid) lastSignIn.set(accountId, sid)
})
// That it cannot be reached, for one test and none of those beside it: by the page somebody signs in for, which their `state` has.
provider.use(async (ctx, next) => {
  await next()
  const { state = '' } = (ctx.oidc?.params ?? {}) as { state?: string }
  if (ctx.path === '/request' && Buffer.from(state.split('.')[1] ?? '', 'base64url').toString().includes('away')) Object.assign(ctx, { status: 503, body: {} })
})
provider.on('server_error', (_ctx, error) => console.error('[mock-id]', error))

const say = async (req: http.IncomingMessage) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const { sub, kind, claims = {} } = JSON.parse(body) as { sub: string; kind: SecurityEvent['kind']; claims?: Record<string, string | boolean | null> }
  if (kind === 'claims-changed') changed.set(sub, { ...changed.get(sub), ...claims })
  const happened = { sub, at: new Date(), jti: randomUUID() }
  await sendEvent(
    { issuer: ISSUER, key: jwk, to: SERVERS.procedure },
    kind === 'claims-changed' ? { ...happened, kind, claims } : kind === 'sign-in-ended' ? { ...happened, kind, sid: lastSignIn.get(sub)! } : { ...happened, kind }
  )
}

const callback = provider.callback()
const members = mockMembers(`${ISSUER}/members`, SERVERS.procedure)
const meetings = mockMeetings(`${ISSUER}/meetings`, SERVERS.procedure)

http
  .createServer((req, res) => {
    if (req.url === '/health') return res.end('ok')
    if (members(req, res) || meetings(req, res)) return
    if (req.url === '/test/event') {
      say(req).then(
        () => res.end('said'),
        (error: unknown) => {
          res.statusCode = 500
          res.end(String(error))
        }
      )
      return
    }
    // What this service goes by on this site, as the id service keeps it for every app.
    if (Object.keys(SERVERS).some((id) => req.url === `/api/v1alpha1/brands/${id}`)) {
      res.setHeader('content-type', 'application/json')
      const light = { url: `${ISSUER}/brand/${LOGO}`, width: 40, height: 40 }
      return res.end(JSON.stringify({ kind: 'Brand', spec: { displayName: 'Nobody Asked', logo: { light, dark: null } } }))
    }
    if (req.url === `/brand/${LOGO}`) {
      res.setHeader('content-type', 'image/svg+xml')
      res.setHeader('cache-control', 'public, max-age=31536000, immutable')
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18"/></svg>')
    }
    callback(req, res)
  })
  .listen(PORT, () => console.info(`[mock-id] on ${ISSUER}, for ${Object.values(SERVERS).join(', ')}`))
