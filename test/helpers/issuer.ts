import { generateKeyPairSync, randomUUID } from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { KeyObject } from 'node:crypto'
import { SignJWT, type JWK } from 'jose'
import { afterAll, beforeAll } from 'vitest'

/**
 * Just enough of the id service for members to trust it: a discovery
 * document and a JWKS for each tenant, under its hostname as on a preview
 * (`FG_PROCEDURE_ID_URL=<url>/{tenant}`), and the signed requests it sends with
 * ClaimsReviews.
 */
/** The site tests act on, unless they say otherwise. */
export const TENANT = 'members.test'

export const useIssuer = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const publicJwk = { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'test', alg: 'ES256', use: 'sig' }
  const issuer = { url: '', server: undefined as unknown as http.Server }

  beforeAll(async () => {
    issuer.server = http.createServer((req, res) => {
      res.setHeader('content-type', 'application/json')
      const tenant = /^\/([a-z0-9.-]+)\//.exec(req.url ?? '')?.[1]
      const at = `${issuer.url}/${tenant}`
      if (req.url === `/${tenant}/.well-known/openid-configuration`) {
        return res.end(
          JSON.stringify({
            issuer: at,
            jwks_uri: `${at}/jwks`,
            authorization_endpoint: `${at}/auth`,
            token_endpoint: `${at}/token`,
            response_types_supported: ['code'],
            subject_types_supported: ['public'],
            id_token_signing_alg_values_supported: ['ES256'],
          })
        )
      }
      if (req.url === `/${tenant}/jwks`) return res.end(JSON.stringify({ keys: [publicJwk] }))
      res.statusCode = 404
      res.end('{}')
    })
    await new Promise<void>((resolve) => issuer.server.listen(0, '127.0.0.1', resolve))
    issuer.url = `http://127.0.0.1:${(issuer.server.address() as AddressInfo).port}`
    process.env.FG_PROCEDURE_ID_URL = `${issuer.url}/{tenant}`
    process.env.FG_PROCEDURE_CLIENT_ID = 'members'
  })

  afterAll(() => {
    issuer.server?.close()
  })

  /** A signed claims review request, with anything overridden. */
  const token = (
    { sub, jti }: { sub: string; jti: string },
    {
      typ = 'fg-claims-review+jwt',
      audience = 'members',
      key = privateKey,
      tenant = TENANT,
    }: { typ?: string; audience?: string; key?: KeyObject; tenant?: string } = {}
  ) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: 'test', typ })
      .setIssuer(`${issuer.url}/${tenant}`)
      .setAudience(audience)
      .setSubject(sub)
      .setJti(jti)
      .setIssuedAt()
      .setExpirationTime('60s')
      .sign(key)

  interface ReviewOptions {
    claims?: string[]
    client?: { id: string; name: string }
    purpose?: string
    /** Overrides for the signed token. */
    signed?: Parameters<typeof token>[1]
    uid?: string
    /** The token's `jti`, when it should not match the body's uid. */
    tokenUid?: string
    /** The site it is sent to: a tenant's own domain. */
    to?: string
  }

  /** A ClaimsReview, as the id service would send it. */
  const review = async (subject: string, options: ReviewOptions = {}) => {
    const {
      claims = ['membership'],
      client = { id: 'events', name: 'Events' },
      purpose = 'Release',
      signed = {},
      uid = randomUUID(),
    } = options
    const tokenUid = options.tokenUid ?? uid
    const to = options.to ?? TENANT
    return new Request(`http://${to}/api/v1alpha1/claimsreviews`, {
      method: 'POST',
      headers: {
        host: to,
        'content-type': 'application/json',
        authorization: `Bearer ${await token({ sub: subject, jti: tokenUid }, signed)}`,
      },
      body: JSON.stringify({
        apiVersion: 'id.fairgarden.org/v1alpha1',
        kind: 'ClaimsReview',
        request: { uid, purpose, subject, client, scopes: ['membership'], claims },
      }),
    })
  }

  return { issuer, token, review, strangerKey: () => generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey }
}
