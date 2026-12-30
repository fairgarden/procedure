import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import type http from 'node:http'
import { importJWK, SignJWT, type JWK } from 'jose'

/**
 * Stands in for meetings, as far as voting goes: the key it signs
 * with, the minutes of a meeting, and `POST /meetings/test/ask`, which asks
 * this service for `{ path, body }` as meetings does, and answers with the
 * status and what it said. It takes no policy that is delivered to it.
 */
export const mockMeetings = (at: string, procedure: string) => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const named = { kid: 'mock-meetings', alg: 'ES256' }
  const key = { ...(privateKey.export({ format: 'jwk' }) as JWK), ...named }
  const published = { ...(publicKey.export({ format: 'jwk' }) as JWK), ...named, use: 'sig' }

  const ask = async (req: http.IncomingMessage) => {
    let sent = ''
    for await (const chunk of req) sent += chunk
    const { path, body } = JSON.parse(sent) as { path: string; body?: unknown }
    const text = body === undefined ? undefined : JSON.stringify(body)
    const token = await new SignJWT({ digest: createHash('sha256').update(text ?? path).digest('base64url') })
      .setProtectedHeader({ ...named, typ: path.startsWith('amendments') ? 'fg-amendment+jwt' : 'fg-decision+jwt' })
      .setIssuer(at)
      .setAudience(procedure)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('60s')
      .sign(await importJWK(key, named.alg))
    const response = await fetch(`${procedure}/api/v1alpha1/${path}`, { method: text === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: text })
    return { code: response.status, body: await response.json() }
  }

  return (req: http.IncomingMessage, res: http.ServerResponse): boolean => {
    const { pathname } = new URL(req.url ?? '/', at)
    if (!`${new URL(at).origin}${pathname}`.startsWith(`${at}/`)) return false
    const say = (status: number, what: object) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(what))
    }
    if (pathname.endsWith('/auth/jwks')) say(200, { keys: [published] })
    else if (pathname.endsWith('/minutes')) res.end('The minutes')
    else if (pathname.endsWith('/test/ask')) ask(req).then((what) => say(200, what), (error: unknown) => say(500, { error: String(error) }))
    else say(404, {})
    return true
  }
}
