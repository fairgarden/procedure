import { createHash, generateKeyPairSync } from 'node:crypto'
import type http from 'node:http'
import { createRemoteJWKSet, jwtVerify, type JWK } from 'jose'
import { DraftRefusedError, draftsOf, sendDraft, type FormPart } from '@fairgarden/policy/drafting'
import { revokeSessions } from '@fairgarden/policy/signals'

/**
 * Stands in for members, as far as writing drafts goes: a page to come back
 * to, the key it signs with, and `POST /members/test/draft`, which sends one
 * for whoever it is told, as members does, and answers what came of it. `POST
 * /members/test/changed` says that somebody is something else now. It takes no
 * policy that is delivered to it.
 *
 * And as far as finding a day to meet goes: who is on something, and how many
 * of them are free when. Fourteen are members, of whom nine have said when,
 * and two sit on the board, who are too few to be told of.
 *
 * Nor does it send every member a notice, as one with nothing to send email with
 * doesn't, until `POST /members/test/notices` says what it answers: a status, and
 * with 200 what became of it.
 */

const VERSION = 'members.fairgarden.org/v1alpha1'
const ON: Record<string, number> = { membership: 14, board: 2 }
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
/** How many are free for an hour from each half hour of a day that has any, by the first of those. */
const FREE: Record<string, [from: number, ...free: number[]][]> = {
  monday: [[18, 5, 5, 6, 4, 3]],
  tuesday: [[12, 2, 2], [18, 7, 8, 8, 6, 3]],
  wednesday: [[18, 4, 4, 4, 2, 2]],
  thursday: [[17, 2, 3, 7, 7, 6, 5, 3]],
  friday: [[18, 2, 2, 1]],
  saturday: [[9, 3, 5, 6, 6, 6, 5, 4, 4, 3, 2]],
  sunday: [[10, 4, 4, 4, 3, 3, 3, 2]],
}
const clock = (halves: number) => `${String(Math.floor(halves / 2)).padStart(2, '0')}:${halves % 2 ? '30' : '00'}`
const freeAt = (day: string, half: number) => {
  for (const [from, ...free] of FREE[day]) if (half >= from * 2 && half < from * 2 + free.length) return free[half - from * 2]
  return 0
}
/** Of something longer than that, whoever is free for each hour of it: the fewest there are at any. */
const freeFor = (day: string, half: number, minutes: number) => Math.min(...Array.from({ length: Math.max(0, minutes - 60) / 30 + 1 }, (_, nth) => freeAt(day, half + nth)))
const reviews: Record<string, { typ: string; answer: (spec: { body?: string; accounts?: string[]; minutes?: number }) => object }> = {
  RosterReview: {
    typ: 'fg-roster+jwt',
    answer: ({ body = '' }) => ({ people: Array.from({ length: ON[body] ?? 0 }, (_, nth) => ({ account: `somebody-${nth}`, name: nth === 0 ? null : `Somebody ${nth}`, positions: [], chairs: false, keepsMinutes: false, votes: true })) }),
  },
  AvailabilityReview: {
    typ: 'fg-availability+jwt',
    answer: ({ accounts = [], minutes = 60 }) =>
      accounts.length < 3
        ? { of: accounts.length, answered: 0, slots: [], suggested: [], reason: 'TooFew' }
        : {
            of: accounts.length,
            answered: 9,
            countedAt: '2027-01-04T10:00:00.000Z',
            slots: DAYS.flatMap((day) => Array.from({ length: 29 - minutes / 30 }, (_, nth) => ({ day, starts: clock(16 + nth), free: freeFor(day, 16 + nth, minutes) }))),
            suggested: minutes !== 60 ? [{ day: 'tuesday', starts: '18:00', ends: clock(36 + minutes / 30), free: freeFor('tuesday', 36, minutes) }] : [
              { day: 'tuesday', starts: '18:30', ends: '19:30', free: 8 },
              { day: 'thursday', starts: '18:00', ends: '19:00', free: 7 },
              { day: 'monday', starts: '19:00', ends: '20:00', free: 6 },
            ],
          },
  },
}

const APPLICATION = 'membership.fairgarden.org/policies/application'

export const mockMembers = (at: string, procedure: string) => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const named = { kid: 'mock-members', alg: 'ES256' }
  const key = { ...(privateKey.export({ format: 'jwk' }) as JWK), ...named }
  const published = { ...(publicKey.export({ format: 'jwk' }) as JWK), ...named, use: 'sig' }

  let noticed: { code: number; status?: Record<string, unknown> } = { code: 501 }
  const answerNotices = async (req: http.IncomingMessage) => {
    let body = ''
    for await (const chunk of req) body += chunk
    noticed = JSON.parse(body)
  }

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

  const theirKeys = createRemoteJWKSet(new URL(`${procedure}/auth/jwks`))
  /** What the documents’ service asks, as members would check that it does. */
  const review = async (req: http.IncomingMessage) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { kind, spec } = JSON.parse(body) as { kind: string; spec: object }
    const token = (req.headers.authorization ?? '').replace('Bearer ', '')
    const { payload } = await jwtVerify(token, theirKeys, { issuer: procedure, audience: at, typ: reviews[kind].typ, maxTokenAge: '2m' })
    if (payload.digest !== createHash('sha256').update(body).digest('base64url')) throw new Error('It is signed for something else')
    return { apiVersion: VERSION, kind, spec, status: reviews[kind].answer(spec) }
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
    else if (/\/api\/v1alpha1\/(?:roster|availability)reviews$/.test(pathname)) review(req).then((what) => say(200, what), (error: unknown) => say(401, { kind: 'Status', reason: 'Unauthorized', message: String(error) }))
    else if (pathname.endsWith('/test/notices')) answerNotices(req).then(() => say(200, {}), (error: unknown) => say(500, { error: String(error) }))
    else if (pathname.endsWith('/api/v1alpha1/notices')) say(noticed.code, { status: { recipients: 12, sentAt: new Date().toISOString(), ...noticed.status } })
    else say(404, {})
    return true
  }
}
