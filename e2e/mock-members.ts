import { generateKeyPairSync } from 'node:crypto'
import type http from 'node:http'
import type { JWK } from 'jose'
import { DraftRefusedError, draftsOf, sendDraft, type FormPart } from '@fairgarden/policy/drafting'
import { revokeSessions } from '@fairgarden/policy/signals'

/**
 * Stands in for members, as far as writing drafts goes: a page to come back
 * to, the key it signs with, and `POST /members/test/draft`, which sends one
 * for whoever it is told, as members does, and answers what came of it. `POST
 * /members/test/changed` says that somebody is something else now. It takes no
 * policy that is delivered to it.
 */

const APPLICATION = 'membership.fairgarden.org/policies/application'

export const mockMembers = (at: string, procedure: string) => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const named = { kid: 'mock-members', alg: 'ES256' }
  const key = { ...(privateKey.export({ format: 'jwk' }) as JWK), ...named }
  const published = { ...(publicKey.export({ format: 'jwk' }) as JWK), ...named, use: 'sig' }

  const send = async (req: http.IncomingMessage) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { user, form } = JSON.parse(body) as { user: string; form: FormPart[] }
    const drafting = { issuer: at, key, to: procedure, user }
    const { items, status } = await draftsOf(drafting, APPLICATION)
    const from = items[0]?.metadata ?? { resourceVersion: status.inForce?.resourceVersion }
    try {
      return { draft: await sendDraft(drafting, { metadata: from, spec: { standard: APPLICATION, form, message: 'As people asked us to' } }) }
    } catch (error) {
      if (error instanceof DraftRefusedError) return { refused: error.reason }
      throw error
    }
  }

  const change = async (req: http.IncomingMessage) => {
    let sub = ''
    for await (const chunk of req) sub += chunk
    await revokeSessions({ issuer: at, key, to: procedure }, { issuer: new URL(at).origin, sub })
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
    else if (pathname.endsWith('/application-form')) res.end('The application form')
    else if (pathname.endsWith('/test/draft')) send(req).then((what) => say(200, what), (error: unknown) => say(500, { error: String(error) }))
    else if (pathname.endsWith('/test/changed')) change(req).then(() => say(200, {}), (error: unknown) => say(500, { error: String(error) }))
    else say(404, {})
    return true
  }
}
