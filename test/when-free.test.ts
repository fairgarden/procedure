import { createHash, generateKeyPairSync } from 'node:crypto'
import { createLocalJWKSet, jwtVerify, type JWK } from 'jose'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DAYS, hoursFor, shadeOf, TAKEN, takenAs, withTaken, type Free } from '@fairgarden/procedure/lib/free-times'
import type { Site } from '@fairgarden/procedure/lib/site'
import { useDatabase } from './helpers/database'

/** When the people who meet are free, asked of a stand-in for the members service; and what the form makes of a suggestion. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const MEMBERS = `https://members.${TENANT}/members`
const SITE = { tenant: TENANT, url: `https://${TENANT}/procedure`, single: true } as Site

let whenFree: typeof import('@fairgarden/procedure/lib/when-free').whenFree
let publishedKeys: () => Promise<JWK[]>

/** What was asked, in order: the token's type, and the body. */
const asked: { typ: string; body: any }[] = []
/** What the stand-in answers with. */
let people: unknown[]
let counts: unknown
let answers: (kind: string) => Response | Promise<Response>
const review = (kind: string, status: unknown) => Response.json({ apiVersion: 'members.fairgarden.org/v1alpha1', kind, status })

beforeAll(async () => {
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  ;({ whenFree } = await import('@fairgarden/procedure/lib/when-free'))
  const { publishedKeys: published } = await import('@fairgarden/procedure/lib/client-keys')
  publishedKeys = async () => (await published(TENANT)) as JWK[]
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (!url.startsWith(`${MEMBERS}/api/v1alpha1/`)) throw new Error(`Nobody is at ${url}`)
    const text = String(init?.body)
    const token = new Headers(init?.headers).get('authorization')!.replace('Bearer ', '')
    const { payload, protectedHeader } = await jwtVerify(token, createLocalJWKSet({ keys: await publishedKeys() }), { issuer: SITE.url, audience: MEMBERS, maxTokenAge: '2m' })
    expect(payload.digest).toBe(createHash('sha256').update(text).digest('base64url'))
    const body = JSON.parse(text)
    expect(url.endsWith(`/${body.kind.toLowerCase()}s`)).toBe(true)
    asked.push({ typ: protectedHeader.typ!, body })
    return answers(body.kind)
  })
})
beforeEach(() => {
  asked.length = 0
  people = Array.from({ length: 5 }, (_, nth) => ({ account: `account-${nth}`, name: nth === 0 ? null : `Person ${nth}`, positions: ['Gardener'], chairs: false, keepsMinutes: false, votes: true }))
  counts = {
    of: 5,
    answered: 4,
    slots: [{ day: 'tuesday', starts: '18:00', free: 3 }, { day: 'tuesday', starts: '18:30', free: 4 }],
    suggested: [{ day: 'tuesday', starts: '18:30', ends: '19:30', free: 4 }],
    countedAt: '2027-01-04T10:00:00.000Z',
  }
  answers = (kind) => review(kind, kind === 'RosterReview' ? { people } : counts)
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const ask = async (who: 'membership' | 'board' = 'membership'): Promise<Free | undefined> => (await whenFree(SITE, who, 60))?.free

describe('when people are free', () => {
  it('is asked of the members service: who meets, and then how many of them are free, by their accounts alone', async () => {
    expect(await ask('board')).toEqual({ of: 5, answered: 4, slots: (counts as { slots: unknown }).slots, suggested: (counts as { suggested: unknown }).suggested })
    expect(asked).toEqual([
      { typ: 'fg-roster+jwt', body: { apiVersion: 'members.fairgarden.org/v1alpha1', kind: 'RosterReview', spec: { body: 'board' } } },
      { typ: 'fg-availability+jwt', body: { apiVersion: 'members.fairgarden.org/v1alpha1', kind: 'AvailabilityReview', spec: { purpose: 'Meeting', accounts: people.map((one) => (one as { account: string }).account), minutes: 60, from: '08:00', to: '22:00' } } },
    ])
  })

  it('is not told of fewer than three, and nobody is asked about where there are not that many', async () => {
    // How many have said is something about one person by itself, whatever the service says of it.
    for (const answered of [0, 1, 2]) {
      counts = { of: 5, answered, slots: [], suggested: [], reason: 'TooFew' }
      expect(await ask()).toEqual({ why: 'too-few' })
    }
    people = people.slice(0, 2)
    asked.length = 0
    expect(await ask()).toEqual({ why: 'too-few' })
    expect(asked).toHaveLength(1)
  })

  it('is not told where the last count and this one together would give somebody away', async () => {
    counts = { of: 5, answered: 4, slots: [], suggested: [], reason: 'TooAlike' }
    expect(await ask()).toEqual({ why: 'too-alike' })
  })

  it('goes without, whatever goes wrong', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const wrong of [
      () => Response.json({ kind: 'Status', reason: 'Forbidden', message: 'Person 1 is on it' }, { status: 403 }),
      () => new Response('<p>Not here</p>', { status: 404 }),
      () => new Response('<p>A page</p>'),
      (kind: string) => review(kind, { people: [{ name: 'Person 1' }] }),
      () => Promise.reject(new TypeError('fetch failed')),
    ]) {
      answers = wrong
      expect(await ask()).toEqual({ why: 'not-asked' })
    }
    // Nothing of what it said is in the log.
    expect(JSON.stringify(warned.mock.calls)).not.toContain('Person 1')
    warned.mockRestore()
  })

  it('is nothing at all where there is no members service', async () => {
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', '')
    expect(await whenFree(SITE, 'membership', 60)).toBeUndefined()
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  })
})

describe('a week of it', () => {
  it('has each hour it could start at and be over in time', () => {
    expect([hoursFor(60).at(0), hoursFor(60).at(-1), hoursFor(60).length]).toEqual(['08:00', '21:00', 14])
    expect([hoursFor(30).at(-1), hoursFor(90).at(-1), hoursFor(180).at(-1)]).toEqual(['21:00', '20:00', '19:00'])
    expect(DAYS).toHaveLength(7)
  })

  it('is darker the more are free, and as dark as it gets where the most are', () => {
    expect([0, 1, 2, 3, 4, 5, 8].map((free) => shadeOf(free, 8))).toEqual([0, 1, 1, 2, 2, 3, 4])
    expect(shadeOf(0, 0)).toBe(0)
    expect(shadeOf(1, 1)).toBe(4)
  })
})

describe('a suggestion that was taken', () => {
  const questions = [{ id: 'day', kind: 'choice' }, { id: 'starts', kind: 'time' }]
  it('is the day and the time, for a form that was sent without scripts', () => {
    const sent = { week: 'first', day: 'monday', starts: '09:00', [TAKEN]: takenAs({ day: 'tuesday', starts: '18:30' }) }
    expect(withTaken(questions, sent)).toMatchObject({ week: 'first', day: 'tuesday', starts: '18:30' })
    // One that is made up is for the questions to refuse, as any other answer is.
    expect(withTaken(questions, { ...sent, [TAKEN]: 'whenever' })).toMatchObject({ day: 'monday', starts: '09:00' })
    expect(withTaken([], sent)).toMatchObject({ day: 'monday' })
    expect(withTaken(questions, { day: 'monday' })).toEqual({ day: 'monday' })
  })
})
