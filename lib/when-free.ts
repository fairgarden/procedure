import { createHash, randomUUID } from 'node:crypto'
import { importJWK, SignJWT } from 'jose'
import { z } from 'zod'
import { signingKey } from './client-keys.ts'
import { DAYS, EARLIEST, LATEST, type Free } from './free-times.ts'
import { membersUrl } from './services.ts'
import type { Site } from './site.ts'

/**
 * When the people who meet are free, from the members service: who is on
 * something, from `POST /api/v1alpha1/rosterreviews` there, and then how many
 * of those are free at each time of the week, from `availabilityreviews`. It
 * never says who. What it calls each of them is left unread, and nothing of
 * either answer is kept here.
 *
 * It only helps with an answer that anybody can give without it. So nothing
 * waits for it for long, and whatever goes wrong, it is why there are no counts.
 */

const VERSION = 'members.fairgarden.org/v1alpha1'
/** For both together: whoever looks at the page has begun to answer by then. */
const PATIENCE_MS = 8_000
/** More than any organization here has members, and as many as the members service takes. */
const MOST_ACCOUNTS = 10_000

const count = z.number().int().nonnegative()
const Time = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/)
const slot = { day: z.enum(DAYS), starts: Time, free: count }

/** Their accounts alone. */
const Roster = z.object({ people: z.array(z.object({ account: z.string().min(1).max(255) })).max(MOST_ACCOUNTS) })
const Availability = z.object({
  of: count,
  answered: count,
  slots: z.array(z.object(slot)).max(7 * 48).default([]),
  suggested: z.array(z.object({ ...slot, ends: Time })).default([]),
  reason: z.string().optional(),
})

const FEWEST = 3
const SUGGESTED = 3

type Ask = <Status>(kind: 'RosterReview' | 'AvailabilityReview', typ: string, spec: object, status: z.ZodType<Status>) => Promise<Status>

/** Asks the members service of a site something, signed with the key this one signs in to the id service with. */
const askerOf = async (site: Site, url: string, until: AbortSignal): Promise<Ask> => {
  const jwk = await signingKey(site.tenant)
  const key = await importJWK(jwk, jwk.alg)
  return async (kind, typ, spec, status) => {
    const body = JSON.stringify({ apiVersion: VERSION, kind, spec })
    const token = await new SignJWT({ digest: createHash('sha256').update(body).digest('base64url') })
      .setProtectedHeader({ alg: jwk.alg, kid: jwk.kid, typ })
      .setIssuer(site.url)
      .setAudience(url)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('60s')
      .sign(key)
    const response = await fetch(`${url}/api/v1alpha1/${kind.toLowerCase()}s`, { method: 'POST', headers: { accept: 'application/json', authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body, signal: until, redirect: 'error', cache: 'no-store' })
    if (!response.ok) throw new Error(`it answered a ${kind} with ${response.status}`)
    return z.object({ apiVersion: z.literal(VERSION), kind: z.literal(kind), status }).parse(await response.json()).status as never
  }
}

/** Who meets, as the members service calls them: everybody with a vote among the members, or the board. */
const WHO_MEETS = ['membership', 'board'] as const
export type WhoMeets = (typeof WHO_MEETS)[number]
export const isWhoMeets = (who: string): who is WhoMeets => (WHO_MEETS as readonly string[]).includes(who)

/** Undefined where there is no members service to ask. The answer itself is still on its way, for a page to go without until it is there. */
export const whenFree = async (site: Site, who: WhoMeets, minutes: number): Promise<{ free: Promise<Free>; members: string } | undefined> => {
  const url = await membersUrl(site)
  return url === undefined ? undefined : { free: freeAt(site, url, who, minutes), members: url }
}

const freeAt = async (site: Site, url: string, who: WhoMeets, minutes: number): Promise<Free> => {
  try {
    const ask = await askerOf(site, url, AbortSignal.timeout(PATIENCE_MS))
    const { people } = await ask('RosterReview', 'fg-roster+jwt', { body: who }, Roster)
    // So few of them can't be counted without saying who, and there is nothing to ask.
    if (people.length < FEWEST) return { why: 'too-few' }
    const at = (hour: number) => `${String(hour).padStart(2, '0')}:00`
    const spec = { purpose: 'Meeting', accounts: people.map(({ account }) => account), minutes, from: at(EARLIEST), to: at(LATEST) }
    const { of, answered, slots, suggested, reason } = await ask('AvailabilityReview', 'fg-availability+jwt', spec, Availability)
    if (reason !== undefined && reason !== 'TooFew') return { why: 'too-alike' }
    if (reason === 'TooFew' || answered < FEWEST || slots.length === 0) return { why: 'too-few' }
    return { of, answered, slots, suggested: suggested.slice(0, SUGGESTED) }
  } catch (error) {
    // Not what it said, which may be about somebody.
    console.warn(`[procedure] The members service did not say when people are free: ${error instanceof z.ZodError ? 'its answer is not what was agreed' : error instanceof Error ? error.message : 'it could not be asked'}`)
    return { why: 'not-asked' }
  }
}
