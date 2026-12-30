import { generateKeyPairSync } from 'node:crypto'
import type { JWK } from 'jose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { EVENTS_PATH, revokeSessions } from '@fairgarden/policy/signals'
import { addStarter } from '../lib/handbook/starters.ts'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** Somebody from outside the organization who helps it: they read and write drafts, and decide nothing. */

const jar = new Map<string, { value: string }>()
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => jar.get(name), set: (name: string, value: string) => jar.set(name, { value }), delete: ({ name }: { name: string }) => jar.delete(name) }),
}))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const MEMBERS = 'https://members.elm.example/members'

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  return { key: { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256' }, published: { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256', use: 'sig' } }
}
const keys = pair()

let people: typeof import('@fairgarden/procedure/lib/people')
let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let sessions: typeof import('@fairgarden/procedure/lib/session')
let site: import('@fairgarden/procedure/lib/site').Site

const signIn = (sub: string, is: { member?: boolean; advisor?: boolean; roles?: string[] }) =>
  people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: false, ...is })
const draftBy = async (sub: string, title: string, starter: string) => {
  const draft = await drafts.createDraft(TENANT, sub, { title })
  await drafts.editDraft(TENANT, draft.id, sub, (handbook) => {
    handbook.organization.name = 'Elm Street'
    handbook.organization.timeZone = 'America/New_York'
    addStarter(handbook, starter)
  })
  await drafts.sendForReview(TENANT, draft.id, sub, title)
  return (await drafts.findDraft(TENANT, draft.id))!
}
const refused = { code: 'not_allowed' }

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_SECRET', 'session-secret')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(31000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  people = await import('@fairgarden/procedure/lib/people')
  drafts = await import('@fairgarden/procedure/lib/drafts')
  sessions = await import('@fairgarden/procedure/lib/session')
  const { takeEvent } = await import('@fairgarden/procedure/lib/security-events')
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.hostname === '127.0.0.1') return real(input, init)
    if ([`${MEMBERS}/auth/jwks`, 'https://kites.example/members/auth/jwks'].includes(url.href)) return Response.json({ keys: [keys.published] })
    if (url.href === `${site.url}${EVENTS_PATH}`) return takeEvent(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string>), host: TENANT } }), `host~${TENANT}`)
    throw new Error(`Nobody is at ${url.href}`)
  })
  for (const sub of ['ana', 'ben']) await signIn(sub, { member: true, roles: ['officers'] })
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('an advisor', () => {
  it('writes drafts, and is on nothing, whatever roles they are said to have', async () => {
    await signIn('ada', { advisor: true, roles: ['officers'] })
    expect(await people.standingOf(TENANT, 'ada')).toMatchObject({ advisor: true, drafts: true, officer: false, leads: false, groups: [], positions: [], committees: [] })
    expect((await people.advisorsOf(TENANT)).map(({ sub }) => sub)).toEqual(['ada'])
    expect((await draftBy('ada', 'Applying', 'what-applicants-are-asked')).state).toBe('review')
  })

  it('decides nothing: what they say of a draft does not count, and they put none into force', async () => {
    const draft = await draftBy('ben', 'Keys', 'keys')
    await drafts.review(TENANT, draft.id, 'ada', { verdict: 'approve', body: null, seen: draft.head! })
    await expect(drafts.adopt(TENANT, draft.id, 'ben')).rejects.toMatchObject({ code: 'needs_not_met' })
    await expect(drafts.adopt(TENANT, draft.id, 'ada')).rejects.toMatchObject(refused)
    // Nor does their asking for something else hold it up.
    await drafts.review(TENANT, draft.id, 'ada', { verdict: 'changes', body: 'Not yet', seen: draft.head! })
    await drafts.review(TENANT, draft.id, 'ana', { verdict: 'approve', body: null, seen: draft.head! })
    await drafts.adopt(TENANT, draft.id, 'ben')
    expect((await drafts.findDraft(TENANT, draft.id))!.state).toBe('adopted')
    await expect(drafts.editDraft(TENANT, (await drafts.createDraft(TENANT, 'ben', { title: 'His own' })).id, 'ada', () => undefined)).rejects.toMatchObject(refused)
  })

  it('has no group of their own from when they were a member', async () => {
    await signIn('kim', { member: true })
    const { id } = await people.createAdHocGroup(TENANT, 'kim', { kind: 'working_group', name: 'Compost', purpose: null })
    expect((await people.standingOf(TENANT, 'kim')).groups).toEqual(expect.arrayContaining([`group:${id}`, 'membership']))
    await signIn('kim', { advisor: true })
    expect((await people.standingOf(TENANT, 'kim')).groups).toEqual([])
  })
})

describe('what somebody is to the organization changing', () => {
  const session = { sub: 'olu', email: 'olu@example.com', name: 'olu', idToken: 'token' }
  const tell = (key = keys.key) => revokeSessions({ issuer: MEMBERS, key, to: site.url }, { issuer: site.issuer, sub: 'olu' })

  it('ends what they could do at once, until they sign in again as what they are now', async () => {
    // Whoever sets it up is an officer while they do.
    await signIn('olu', { member: true, roles: ['officers'] })
    await sessions.startSession(site, { ...session, ...justNow() })
    expect(await sessions.knownSession(site)).toMatchObject({ session: { sub: 'olu' } })
    expect((await people.standingOf(TENANT, 'olu')).officer).toBe(true)

    await expect(tell(pair().key)).rejects.toThrow('authentication_failed')
    expect((await people.standingOf(TENANT, 'olu')).officer).toBe(true)

    // Nor for an organization that follows this one, whatever that is called here: who is a member there is nothing to it.
    const following = await drafts.createDraft(TENANT, 'ana', { title: 'The Kite Library' })
    await drafts.editDraft(TENANT, following.id, 'ana', (handbook) => {
      addStarter(handbook, 'what-applicants-are-asked')
      handbook.affiliates.members = { id: 'members', name: 'The Kite Library', affiliations: [], url: 'https://kites.example/members' }
    })
    await drafts.promote(TENANT, following.id, 'ana')
    await expect(revokeSessions({ issuer: 'https://kites.example/members', key: keys.key, to: site.url }, { issuer: site.issuer, sub: 'olu' })).rejects.toThrow()
    expect((await people.standingOf(TENANT, 'olu')).officer).toBe(true)

    await tell()
    // Nobody at all, and not somebody who is no member: they are sent to sign in, which needs nothing of them.
    expect(await sessions.knownSession(site)).toEqual({ over: true })
    expect(await people.standingOf(TENANT, 'olu')).toMatchObject({ officer: false, drafts: false })

    await signIn('olu', { advisor: true })
    // From another browser, it is still over in this one.
    expect(await sessions.currentSession(site)).toBeUndefined()
    await sessions.startSession(site, { ...session, ...justNow() })
    expect(await sessions.knownSession(site)).toMatchObject({ session: { sub: 'olu' } })
    expect(await people.standingOf(TENANT, 'olu')).toMatchObject({ advisor: true, officer: false, drafts: true })
  })
})
