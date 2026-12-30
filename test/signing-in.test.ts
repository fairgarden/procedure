import { generateKeyPairSync } from 'node:crypto'
import { inspect } from 'node:util'
import { EncryptJWT, SignJWT, type JWK } from 'jose'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { EVENT_CONTENT_TYPE, EVENT_TYPE, EVENTS_PATH, revokeSessions, TOKEN_CLAIMS_CHANGE } from '@fairgarden/policy/signals'
import type { Known } from '@fairgarden/procedure/lib/session'
import { useDatabase } from './helpers/database'
import { useIdService, type Says } from './helpers/id-service'

/**
 * Signing in, and what ends that before its time: by the requests a browser
 * makes and the events other services send, each signed with its own keys.
 */

/** The browser whose request is being answered. */
let jar = new Map<string, string>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: ({ name }: { name: string }) => void jar.delete(name),
  }),
}))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()
// eslint-disable-next-line react-hooks/rules-of-hooks -- nor this one
const id = useIdService()
const TENANT = 'elm.example'
const URL_HERE = `https://${TENANT}`
const MEMBERS = 'https://members.elm.example/members'
const params = { params: Promise.resolve({ tenant: `host~${TENANT}` }) }

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const membersKey = { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'members', alg: 'ES256' }

type Handler = (request: Request, context: typeof params) => Promise<Response>
const handler = async (route: Promise<unknown>, method: 'GET' | 'POST') => ((await route) as Record<string, Handler>)[method]
const routes: Record<string, (() => Promise<Handler>) | undefined> = {
  'GET /auth/login': () => handler(import('@fairgarden/procedure/app/[tenant]/auth/login/route'), 'GET'),
  'POST /auth/login': () => handler(import('@fairgarden/procedure/app/[tenant]/auth/login/route'), 'POST'),
  'GET /auth/callback': () => handler(import('@fairgarden/procedure/app/[tenant]/auth/callback/route'), 'GET'),
  'GET /auth/outside': () => handler(import('@fairgarden/procedure/app/[tenant]/auth/outside/route'), 'GET'),
  'POST /auth/logout': () => handler(import('@fairgarden/procedure/app/[tenant]/auth/logout/route'), 'POST'),
  'GET /api/v1alpha1/policies': () => handler(import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/policies/route'), 'GET'),
  [`POST ${EVENTS_PATH}`]: () => handler(import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/securityevents/route'), 'POST'),
}
const ask = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const request = new Request(input, init)
  request.headers.set('host', TENANT)
  const { pathname } = new URL(request.url)
  return (await routes[`${request.method} ${pathname}`]!())(request, params)
}

const browser = (cookies = new Map<string, string>()) => {
  const by = async <Result>(what: () => Promise<Result>): Promise<Result> => {
    jar = cookies
    return what()
  }
  const self = {
    cookies,
    open: (path: string, headers?: Record<string, string>) => by(() => ask(`${URL_HERE}${path}`, { headers })),
    /** What a form does. */
    send: (path: string) => by(() => ask(`${URL_HERE}${path}`, { method: 'POST' })),
    /** Off to the id service, once nobody is signed in here any more; and what brings them back from there. */
    leave: async (says: Says, returnTo = '/') => {
      for (const name of ['fg_procedure_session', 'fg_procedure_came']) cookies.delete(name)
      const to = (await self.open(`/auth/login?${new URLSearchParams({ returnTo })}`)).headers.get('location')!
      const back = id.letIn(to, says)
      return async () => (await self.open(`/auth/callback?${back}`)).headers.get('location')
    },
    signIn: async (says: Says, returnTo?: string) => (await self.leave(says, returnTo))(),
    /** The same by the button on the page that says it did not work. */
    tryAgain: async (says: Says) => self.signIn(says, await by(async () => (await import('@fairgarden/procedure/lib/session')).pageToTryAgain(site()))),
    signOut: () => by(() => ask(`${URL_HERE}/auth/logout`, { method: 'POST' })),
    /** Whether the API answers, as it does a member. */
    reads: async () => (await self.open('/api/v1alpha1/policies')).status === 200,
    /** Who every page takes them for. */
    known: (): Promise<Known> => by(async () => (await import('@fairgarden/procedure/lib/session')).knownSession(site())),
  }
  return self
}

let site: () => import('@fairgarden/procedure/lib/site').Site
let people: typeof import('@fairgarden/procedure/lib/people')

const seconds = () => Math.floor(Date.now() / 1000)
/** The id service, saying something that happened `ago` seconds before. */
const tell = (event: Parameters<typeof id.tell>[2]) => id.tell(TENANT, URL_HERE, event, ask as typeof fetch)
const membersSay = (sub: string) => revokeSessions({ issuer: MEMBERS, key: membersKey, to: URL_HERE, fetch: ask as typeof fetch }, { issuer: id.issuer(TENANT), sub })
const member = (sub: string, more: Partial<Says> = {}): Says => ({ sub, name: sub, email: `${sub}@example.com`, email_verified: true, membership: { status: 'active' }, ...more })
const guest = (sub: string, more: Partial<Says> = {}): Says => member(sub, { membership: undefined, ...more })
const rowOf = async (sub: string) => (await database.pool.query('select * from procedure_people where tenant = $1 and sub = $2', [TENANT, sub])).rows[0]
const nameOf = async (sub: string) => (await people.namesOf(TENANT, [sub], 'Somebody')).get(sub)
const ended = `${URL_HERE}/?error=ended_meanwhile`
/** What a log has of this. */
const inWords = (logged: unknown[]) => logged.map((one) => inspect(one)).join('\n')

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL', 'FG_TENANT']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_SECRET', 'session-secret')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.hostname === '127.0.0.1') return real(input, init)
    if (url.href === `${MEMBERS}/auth/jwks`) return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'members', alg: 'ES256', use: 'sig' }] })
    throw new Error(`Nobody is at ${url.href}`)
  })
  people = await import('@fairgarden/procedure/lib/people')
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  site = () => resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Where an answer sends somebody. */
const where = async (answer: Promise<Response>) => (await answer).headers.get('location')
const signIn = (page: string) => `/auth/login?${new URLSearchParams({ returnTo: page })}`

describe('somebody who is not signed in', () => {
  it('is sent to the id service, from a page they open and from nothing else', async () => {
    const here = browser()
    const answer = await here.open(signIn('/drafts?page=3'), { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' })
    expect([answer.status, new URL(answer.headers.get('location')!).pathname]).toEqual([303, `/${TENANT}/auth`])
    const other = browser()
    const fetched = await other.open(signIn('/drafts'), { 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' })
    expect([fetched.status, fetched.headers.get('location'), other.cookies.size]).toEqual([204, null, 0])
  })

  it('comes back to that very page', async () => {
    const here = browser()
    expect(await here.signIn(member('rob'), '/drafts?page=3')).toBe(`${URL_HERE}/drafts?page=3`)
    // Whoever is in already can have it looked at again who they are, a moment later too.
    expect(await where(here.open(signIn('/bylaws')))).toContain('/auth?')
  })

  it('signs in from several tabs at once, each to its own page', async () => {
    const here = browser()
    const [one, two, three] = [await here.leave(member('rob'), '/drafts'), await here.leave(member('rob'), '/bylaws'), await here.leave(member('rob'), '/procedures')]
    expect(await two()).toBe(`${URL_HERE}/bylaws`)
    // One whose own cookie is gone is in all the same by now, and says nothing of it.
    const names = [...here.cookies.keys()].filter((name) => name.startsWith('fg_procedure_flow_')).sort()
    here.cookies.delete(names[0])
    expect(await one()).toBe(`${URL_HERE}/drafts`)
    expect(await three()).toBe(`${URL_HERE}/procedures`)
    expect(await here.reads()).toBe(true)
  })

  it('is not sent round and round where the browser keeps no session, and can try again', async () => {
    const here = browser()
    await here.signIn(member('rob'), '/drafts')
    here.cookies.delete('fg_procedure_session')
    expect(await where(here.open(signIn('/drafts')))).toBe(`${URL_HERE}/?error=not_kept`)
    expect(await here.tryAgain(member('rob'))).toBe(`${URL_HERE}/drafts`)
    // Signing out is no such thing: they may be somebody else a moment later.
    await here.signOut()
    expect(await where(here.open(signIn('/drafts')))).toContain('/auth?')
  })

  it('is told so where a session was over as it began', async () => {
    const here = browser()
    await here.signIn(member('sue', { iat: seconds() - 9 }), '/drafts')
    await tell({ kind: 'sessions-ended', sub: 'sue', at: new Date() })
    expect(await where(here.open(signIn('/drafts')))).toBe(ended)
  })

  it('is told why it did not work, and the page they were after is kept', async () => {
    const page = '/policies/quorum?draft=1'
    const kept = (which: ReturnType<typeof browser>) => (jar = which.cookies) && import('@fairgarden/procedure/lib/session').then(({ pageToTryAgain }) => pageToTryAgain(site()))
    const begin = async () => {
      const here = browser()
      const back = id.letIn((await where(here.open(signIn(page))))!, member('rob'))
      return { here, state: back.get('state')! }
    }
    const cancelled = await begin()
    expect(await where(cancelled.here.open(`/auth/callback?${new URLSearchParams({ error: 'access_denied', state: cancelled.state })}`))).toBe(`${URL_HERE}/?error=access_denied`)
    expect(await kept(cancelled.here)).toBe(page)

    // A browser that keeps no cookies at all, and one that somebody left open over lunch.
    const none = await begin()
    none.here.cookies.clear()
    expect(await where(none.here.open(`/auth/callback?${new URLSearchParams({ code: 'any', state: none.state })}`))).toBe(`${URL_HERE}/?error=not_kept`)
    const late = await begin()
    late.here.cookies.clear()
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ['Date'] })
    expect(await where(late.here.open(`/auth/callback?${new URLSearchParams({ code: 'any', state: late.state })}`))).toBe(`${URL_HERE}/?error=expired`)
    expect(await kept(late.here)).toBe(page)
  })

  it('is told so where the id service cannot be reached', async () => {
    const here = browser()
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    id.down = true
    try {
      expect(await where(here.open(signIn('/drafts')))).toBe(`${URL_HERE}/?error=unreachable`)
    } finally {
      id.down = false
    }
    expect([...here.cookies.keys()]).toEqual(['fg_procedure_wanted'])
    expect(inWords(logged.mock.calls.flat())).toContain('nobody can sign in')
    expect(await here.tryAgain(member('lea'))).toBe(`${URL_HERE}/drafts`)
  })

  it('is told that nothing came of a form they sent, which begins no sign-in', async () => {
    const here = browser()
    const sent = await here.send('/auth/login?returnTo=/apps')
    expect([sent.status, sent.headers.get('location')]).toEqual([303, `${URL_HERE}/?error=signed_out`])
    expect(await here.tryAgain(member('rob'))).toBe(`${URL_HERE}/apps`)
  })
})

describe('signing out', () => {
  it('ends a copy of the cookie as well, and no other session of theirs', async () => {
    const [here, elsewhere] = [browser(), browser()]
    expect(await here.signIn(member('ana', { iat: seconds() - 5 }))).toBe(`${URL_HERE}/`)
    await elsewhere.signIn(member('ana'))
    const copy = browser(new Map(here.cookies))
    expect(await copy.reads()).toBe(true)

    // Where they stay: it says so, and nothing sends them on from there.
    const out = new URL((await here.signOut()).headers.get('location')!)
    expect([out.pathname, out.searchParams.has('id_token_hint'), out.searchParams.has('post_logout_redirect_uri')]).toEqual([`/${TENANT}/session/end`, true, false])
    expect([await here.reads(), await copy.reads(), await elsewhere.reads()]).toEqual([false, false, true])
    expect(await copy.known()).toEqual({ over: true })
    // Nobody at all: so nothing is kept for them, either.
    await copy.open('/auth/outside?returnTo=/bylaws')
    expect(copy.cookies.has('fg_procedure_wanted')).toBe(false)
  })

  it('ends one of somebody who is no member the same', async () => {
    const here = browser()
    await here.signIn(guest('gus'))
    const copy = browser(new Map(here.cookies))
    expect(await copy.known()).toMatchObject({ outsider: { sub: 'gus' } })
    await copy.open('/auth/outside?returnTo=/bylaws')
    expect(copy.cookies.has('fg_procedure_wanted')).toBe(true)
    await here.signOut()
    expect(await copy.known()).toEqual({ over: true })
  })

  it('signs this browser out where the list cannot be written, and says so in the log with nothing of whose it is', async () => {
    const here = browser()
    await here.signIn(member('ora'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await database.pool.query('alter table procedure_revocations rename to procedure_revocations_away')
    try {
      expect((await here.signOut()).status).toBe(303)
      expect(here.cookies.has('fg_procedure_session')).toBe(false)
      const said = inWords(logged.mock.calls.flat())
      expect(said).toContain('42P01')
      expect(said).not.toContain(TENANT)
    } finally {
      await database.pool.query('alter table procedure_revocations_away rename to procedure_revocations')
    }
  })
})

describe('signing out while the id service cannot be reached', () => {
  it('is out of this one all the same, for a process that never reached it', async () => {
    const here = browser()
    await here.signIn(member('sky'))
    const copy = browser(new Map(here.cookies))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.resetModules()
    id.down = true
    try {
      const answer = await here.signOut()
      expect([answer.status, answer.headers.get('location')]).toEqual([303, `${URL_HERE}/?error=signed_out_here`])
    } finally {
      id.down = false
    }
    expect(here.cookies.size).toBe(0)
    expect(await copy.known()).toEqual({ over: true })
    expect(inWords(logged.mock.calls.flat())).toContain('not of the id service')
  })
})

describe('a sign-in that fails', () => {
  it('says what the id service called it in the log, and nothing of whose it was', async () => {
    const here = browser()
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const back = await here.leave(member('abe'))
    id.meanwhile = () => Promise.reject(new Error('It is not to know them'))
    expect(await back()).toBe(`${URL_HERE}/?error=sign_in_failed`)
    expect(here.cookies.size).toBe(0)
    expect(inWords(logged.mock.calls.flat())).toContain('invalid_grant')
    expect(inWords(logged.mock.calls.flat())).not.toMatch(/abe|not to know/)
  })
})

describe('an ID token from later than now', () => {
  it('lets nobody in, says in the log which clocks to look at, and leaves everything as it is', async () => {
    const here = browser()
    await browser().signIn(member('pia', { iat: seconds() - 9 }))
    const known = await rowOf('pia')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await here.signIn(member('pia', { iat: seconds() + 120, name: 'Too Soon' }))).toBe(`${URL_HERE}/?error=sign_in_failed`)
    expect([await here.reads(), await here.known(), await rowOf('pia')]).toEqual([false, {}, known])
    expect(inWords(logged.mock.calls.flat())).toContain('The clock of the id service is more than 60 seconds ahead of this one')
    expect(inWords(logged.mock.calls.flat())).not.toMatch(/elm\.example|\bpia\b|Too Soon/)
  })

  it('is taken as far ahead as two clocks can be apart, as an event is', async () => {
    const here = browser()
    expect(await here.signIn(member('pia', { iat: seconds() + 50, name: 'Pia' }))).toBe(`${URL_HERE}/`)
    expect([await here.reads(), await nameOf('pia')]).toEqual([true, 'Pia'])
  })
})

describe('the id service saying that sessions are over', () => {
  it('ends every one from before then, and none from after', async () => {
    const [one, two, later] = [browser(), browser(), browser()]
    await one.signIn(member('bea', { iat: seconds() - 60 }))
    await two.signIn(member('bea', { iat: seconds() - 30 }))
    await tell({ kind: 'sessions-ended', sub: 'bea', at: new Date(Date.now() - 20_000) })
    expect([await one.known(), await two.known()]).toEqual([{ over: true }, { over: true }])
    expect(await one.reads()).toBe(false)
    // What they are to the organization has not changed by that: whoever counts on them still can.
    expect(await rowOf('bea')).toMatchObject({ member: true, name: 'bea' })

    await later.signIn(member('bea', { iat: seconds() - 10 }))
    expect(await later.reads()).toBe(true)
    // Again, and one that is older and late: neither moves it, on or back.
    await tell({ kind: 'sessions-ended', sub: 'bea', at: new Date(Date.now() - 20_000) })
    await tell({ kind: 'sessions-ended', sub: 'bea', at: new Date(Date.now() - 45_000) })
    expect([await one.reads(), await two.reads(), await later.reads()]).toEqual([false, false, true])
  })

  it('ends one sign-in, by its `sid`, and no other', async () => {
    const [one, same, other, unsaid] = [browser(), browser(), browser(), browser()]
    await one.signIn(member('cas', { sid: 'first', iat: seconds() - 4 }))
    await same.signIn(member('cas', { sid: 'first', iat: seconds() - 3 }))
    await other.signIn(member('cas', { sid: 'second', iat: seconds() - 2 }))
    await unsaid.signIn(member('cas', { iat: seconds() - 1 }))
    await tell({ kind: 'sign-in-ended', sub: 'cas', at: new Date(), sid: 'first' })
    expect([await one.reads(), await same.reads(), await other.reads(), await unsaid.reads()]).toEqual([false, false, true, true])
  })

  it.each([
    ['all of somebody’s', () => tell({ kind: 'sessions-ended', sub: 'dee', at: new Date() })],
    ['that sign-in', () => tell({ kind: 'sign-in-ended', sub: 'dee', at: new Date(), sid: 'dee-at-id' })],
    ['what the organization knew of them', () => membersSay('dee')],
  ])('begins none that is over already: %s, while somebody who was never here is on the way back', async (_what, end) => {
    const here = browser()
    const back = await here.leave(member('dee', { sid: 'dee-at-id', iat: seconds() - 2 }), '/bylaws')
    id.meanwhile = end
    expect(await back()).toBe(ended)
    expect([...here.cookies.keys()]).toEqual(['fg_procedure_wanted'])
    expect(await rowOf('dee')).toBeUndefined()
    // Nothing is in the way of signing in anew, by the button on that page: and they are taken on to the page they came for.
    await database.pool.query("update procedure_revocations set before = before - interval '10 seconds' where kind <> 'begun'")
    expect(await here.tryAgain(member('dee', { sid: 'dee-again' }))).toBe(`${URL_HERE}/bylaws`)
    expect(await here.reads()).toBe(true)
    expect(here.cookies.has('fg_procedure_wanted')).toBe(false)
    await database.pool.query("delete from procedure_people where sub = 'dee'")
    await database.pool.query("delete from procedure_revocations where id like 'dee%'")
  })
})

describe('the members service saying that what somebody is has changed', () => {
  it('ends every session of theirs, and all they were, until they sign in again', async () => {
    const [here, elsewhere] = [browser(), browser()]
    const officer = { membership: { status: 'active', roles: ['officers'] } }
    // The same second, by the id service's clock, before and after: this is by when it came.
    const iat = seconds()
    await here.signIn(member('eli', { ...officer, iat }))
    expect((await people.standingOf(TENANT, 'eli')).officer).toBe(true)
    await membersSay('eli')
    expect(await here.known()).toEqual({ over: true })
    expect(await people.standingOf(TENANT, 'eli')).toMatchObject({ officer: false, drafts: false })
    expect(await nameOf('eli')).toBe('eli')
    await elsewhere.signIn(member('eli', { iat }))
    expect([await here.reads(), await elsewhere.reads()]).toEqual([false, true])
    expect((await people.standingOf(TENANT, 'eli')).officer).toBe(false)
  })

  it('is all that it can say', async () => {
    const named = await new SignJWT({ sub_id: { format: 'iss_sub', iss: id.issuer(TENANT), sub: 'eli' }, events: { [TOKEN_CLAIMS_CHANGE]: { event_timestamp: seconds(), claims: { name: 'Eve' } } } })
      .setProtectedHeader({ alg: 'ES256', kid: 'members', typ: EVENT_TYPE })
      .setIssuer(MEMBERS)
      .setAudience(URL_HERE)
      .setJti('one')
      .setIssuedAt()
      .sign(privateKey)
    const refused = await ask(`${URL_HERE}${EVENTS_PATH}`, { method: 'POST', headers: { 'content-type': EVENT_CONTENT_TYPE }, body: named })
    expect(await refused.json()).toMatchObject({ err: 'access_denied' })
    expect(await nameOf('eli')).toBe('eli')
  })
})

describe('what somebody lets this service know', () => {
  const change = (sub: string, claims: Record<string, string | boolean | null>, ago = 0) => tell({ kind: 'claims-changed', sub, at: new Date(Date.now() - ago * 1000), claims })

  it('is changed at once wherever it is shown, with no signing in', async () => {
    const here = browser()
    await here.signIn(member('fay', { iat: seconds() - 60 }))
    await change('fay', { name: 'Fay Reed', email: 'reed@example.com', email_verified: true }, 40)
    expect((await here.known()).session).toMatchObject({ name: 'Fay Reed', email: 'reed@example.com' })
    expect(await nameOf('fay')).toBe('Fay Reed')
    // One that is older and late: that is what it was before.
    await change('fay', { name: 'Fay Stone' }, 50)
    expect(await nameOf('fay')).toBe('Fay Reed')
    // Each by itself: the address changed after the name did, and the name between the two.
    await change('fay', { email: 'fay@reed.example', email_verified: true }, 10)
    await change('fay', { name: 'Fay R.' }, 20)
    expect((await here.known()).session).toMatchObject({ name: 'Fay R.', email: 'fay@reed.example' })
  })

  it('is gone at once where they share it no more, but for the name that tells what they wrote from what others did', async () => {
    const here = browser()
    await here.signIn(member('gil', { iat: seconds() - 60 }))
    await change('gil', { name: null, email: null, email_verified: null }, 30)
    expect(await nameOf('gil')).toBe('gil')
    expect((await here.known()).session).toMatchObject({ name: 'gil', email: null })
    // So it is as they sign in, sharing neither.
    await here.signIn({ sub: 'gil', membership: { status: 'active' }, iat: seconds() - 20 })
    expect(await nameOf('gil')).toBe('gil')
    expect((await here.known()).session).toMatchObject({ name: 'gil', email: null })
    // The membership is one of these: with that they are let in no more.
    await change('gil', { membership: null }, 10)
    expect(await here.known()).toMatchObject({ outsider: { sub: 'gil' } })
    expect(await here.reads()).toBe(false)
  })

  it('has an address only where that is proven', async () => {
    const here = browser()
    const address = async () => (await here.known()).session?.email
    await here.signIn(member('hal', { iat: seconds() - 60 }))
    await change('hal', { email_verified: true }, 50)
    expect(await address()).toBe('hal@example.com')
    await change('hal', { email: 'other@example.com' }, 40)
    expect(await address()).toBeNull()
    await change('hal', { email: 'other@example.com', email_verified: true }, 30)
    expect(await address()).toBe('other@example.com')
    await change('hal', { email_verified: false }, 20)
    expect(await address()).toBeNull()
  })

  it('is not put back by a sign-in from before it changed, claim by claim', async () => {
    const here = browser()
    await here.signIn(member('ivy', { iat: seconds() - 60 }))
    id.meanwhile = () => change('ivy', { name: 'Ivy Lane' })
    await here.signIn(member('ivy', { iat: seconds() - 5, email: 'ivy@new.example', membership: { status: 'active', roles: ['officers'] } }))
    expect((await here.known()).session).toMatchObject({ name: 'Ivy Lane', email: 'ivy@new.example' })
    expect((await people.standingOf(TENANT, 'ivy')).officer).toBe(true)
  })

  it('is not taken away where the id service has no such thing to say', async () => {
    const here = browser()
    await here.signIn(member('jon', { iat: seconds() - 60 }))
    // Put back to a release that has no `name`, which is found out within ten minutes.
    const { claims, asked } = id
    id.claims = ['sub', 'membership']
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60_000 })
    try {
      await here.signIn({ sub: 'jon', membership: { status: 'active' } })
      expect(id.asked).toBe(asked + 1)
      expect((await here.known()).session).toMatchObject({ name: 'jon', email: 'jon@example.com' })
    } finally {
      id.claims = claims
      vi.setSystemTime(Date.now() + 11 * 60_000)
      await browser().signIn({ sub: 'jon', membership: { status: 'active' } })
      vi.useRealTimers()
    }
    // One that has it, and says nothing of it: they share it no more.
    expect(await rowOf('jon')).toMatchObject({ name: 'jon', email: null })
  })

  it('of somebody who is no member is kept for as long as a session of theirs can last', async () => {
    const here = browser()
    await here.signIn(guest('kit', { iat: seconds() - 60 }))
    expect(await rowOf('kit')).toBeUndefined()
    await change('kit', { name: 'Kit Moss', email: null, email_verified: null }, 30)
    expect((await here.known()).outsider).toMatchObject({ name: 'Kit Moss', email: null })
    const hours = async (sub: string) => (Number((await rowOf(sub)).forget_at) - Date.now()) / 3_600_000
    expect(await hours('kit')).toBeCloseTo(13, 1)

    // The same of somebody who was never here, and may be on the way: what they said before that is not taken as they come.
    const back = await here.leave(member('lou', { iat: seconds() - 2 }))
    await change('lou', { name: 'Lou Hill', phone_number: '+1 555 0100' })
    expect(await rowOf('lou')).toMatchObject({ name: 'Lou Hill', member: false, told: { name: expect.any(Number) } })
    await back()
    expect((await here.known()).session).toMatchObject({ sub: 'lou', name: 'Lou Hill', email: 'lou@example.com' })
    expect(await rowOf('lou')).toMatchObject({ member: true, forget_at: null })
    // Nothing that is kept here: so nothing is.
    await change('max', { phone_number: '+1 555 0100', email_verified: true })
    expect(await rowOf('max')).toBeUndefined()

    // It goes as something else comes; and nobody who was ever let in does.
    await database.pool.query("update procedure_people set forget_at = now() - interval '1 minute' where sub = 'kit'")
    await change('kim', { name: 'Kim' })
    expect([await rowOf('kit'), await nameOf('lou')]).toEqual([undefined, 'Lou Hill'])
  })
})

describe('the list of what is over', () => {
  it('loses what no longer matters as more comes, a few at a time', async () => {
    const count = async () => (await database.pool.query("select count(*)::int as n from procedure_revocations where id like 'old-%'")).rows[0].n
    await database.pool.query(`insert into procedure_revocations (tenant, kind, id, until) select '${TENANT}', 'session', 'old-' || n, now() - interval '1 minute' from generate_series(1, 30) n`)
    await tell({ kind: 'sign-in-ended', sub: 'nan', at: new Date(), sid: 'nans' })
    expect(await count()).toBe(10)
    const here = browser()
    await here.signIn(member('nan'))
    await here.signOut()
    expect(await count()).toBe(0)
    const { rows } = await database.pool.query("select extract(epoch from until - now()) / 3600 as hours from procedure_revocations where id = 'nans'")
    expect(Number(rows[0].hours)).toBeCloseTo(13, 1)
  })

  it('never takes a member with it, or an advisor, whom the release before let in and left with a day to be forgotten by', async () => {
    // Put back, that release makes somebody a member whom it knew only from an event, and knows nothing of `forget_at`.
    const letIn = async (sub: string, as: 'member' | 'advisor') => {
      await tell({ kind: 'claims-changed', sub, at: new Date(Date.now() - 5000), claims: { name: sub } })
      await database.pool.query(`update procedure_people set ${as} = true, forget_at = now() - interval '1 minute' where sub = $1`, [sub])
    }
    for (const [sub, as] of [['tam', 'member'], ['ula', 'advisor'], ['uma', 'member'], ['vic', 'member'], ['val', 'member']] as const) await letIn(sub, as)
    await tell({ kind: 'sign-in-ended', sub: 'nan', at: new Date(), sid: 'nans-too' })
    expect([(await rowOf('tam')).member, (await rowOf('ula')).advisor]).toEqual([true, true])
    // Nor once they are one no longer: by what members says, by an event, or by a sign-in.
    await membersSay('uma')
    await tell({ kind: 'claims-changed', sub: 'vic', at: new Date(), claims: { membership: null } })
    await browser().signIn(guest('val'))
    for (const sub of ['uma', 'vic', 'val']) expect(await rowOf(sub), sub).toMatchObject({ name: sub, member: false, forget_at: null })
  })

  it('is thinned out last in whatever does it, so that no two wait for one another', async () => {
    // The one connection there is.
    const { connection } = await import('@fairgarden/procedure/lib/db')
    const client = await (await connection()).pool.connect()
    client.release()
    const query = vi.spyOn(client, 'query')
    await browser().signIn(member('wes'))
    await tell({ kind: 'claims-changed', sub: 'wyn', at: new Date(), claims: { name: 'Wyn' } })
    await tell({ kind: 'sessions-ended', sub: 'wes', at: new Date() })
    await membersSay('wes')
    const said = query.mock.calls.map(([asked]: unknown[]) => (typeof asked === 'string' ? asked : (asked as { text: string }).text))
    const isThinning = (text: string) => /^delete from "procedure_(revocations|people)" where ctid/.test(text)
    const after = said.flatMap((text, index) => (isThinning(text) && !isThinning(said[index + 1]) ? [said[index + 1]] : []))
    expect(after).toEqual(['commit', 'commit', 'commit'])
  })

  it('has a session of the release before go on until it ends, or everything of theirs does', async () => {
    const { getConfig } = await import('@fairgarden/procedure/lib/config')
    const old = async (sub: string) => {
      const was = { tenant: TENANT, sub, email: `${sub}@example.com`, emailVerified: true, name: `${sub}, then`, idToken: 'token', at: Date.now() - 60_000 }
      const cookie = await new EncryptJWT(was).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).setIssuedAt().setExpirationTime('12h').encrypt(getConfig().sessionKeys[0])
      return browser(new Map([['fg_procedure_session', cookie]]))
    }
    await database.pool.query(`insert into procedure_people (tenant, sub, name, member) values ('${TENANT}', 'oli', 'Oli', true), ('${TENANT}', 'pam', 'Pam', true), ('${TENANT}', 'pat', 'Pat', true)`)
    const [oli, pam, pat] = [await old('oli'), await old('pam'), await old('pat')]
    expect(await oli.known()).toMatchObject({ session: { sub: 'oli', name: 'oli, then' } })
    await tell({ kind: 'claims-changed', sub: 'oli', at: new Date(), claims: { name: 'Oli West' } })
    expect(await oli.known()).toMatchObject({ session: { name: 'Oli West' } })
    expect((await oli.signOut()).status).toBe(303)
    await tell({ kind: 'sessions-ended', sub: 'pam', at: new Date() })
    await membersSay('pat')
    expect([await pam.known(), await pat.known()]).toEqual([{ over: true }, { over: true }])
  })

  it('that cannot be read lets nobody in, and takes nobody for a guest; and nothing it was asked is in the log', async () => {
    const [here, coming] = [browser(), browser()]
    await here.signIn(member('quin', { sid: 'quins' }))
    const back = await coming.leave(member('ray'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await database.pool.query('alter table procedure_revocations rename to procedure_revocations_away')
    try {
      const failed = await here.known().then(
        () => undefined,
        (error: unknown) => error as Error
      )
      expect(failed?.message).toMatch(/^Failed query: /)
      const asked = await here.open('/api/v1alpha1/policies')
      expect([asked.status, await asked.json()]).toEqual([503, expect.objectContaining({ kind: 'Status', code: 503, reason: 'ServiceUnavailable' })])
      expect(await back()).toBe(`${URL_HERE}/?error=sign_in_failed`)
      expect(coming.cookies.size).toBe(0)
      // Whoever says so has to say it again.
      await expect(tell({ kind: 'sessions-ended', sub: 'quin', at: new Date() })).rejects.toThrow('503')
      await expect(membersSay('quin')).rejects.toThrow('503')
      const said = inWords([failed, ...logged.mock.calls.flat()])
      expect(said).toContain('42P01')
      for (const value of [TENANT, 'quin', 'ray']) expect(said).not.toContain(value)
    } finally {
      await database.pool.query('alter table procedure_revocations_away rename to procedure_revocations')
    }
    expect(await here.reads()).toBe(true)
  })

  it('takes nothing from the id service while its keys cannot be had, and everything from members all the same', async () => {
    const here = browser()
    await here.signIn(member('sal'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.resetModules()
    id.down = true
    try {
      await expect(tell({ kind: 'sessions-ended', sub: 'sal', at: new Date() })).rejects.toThrow('503')
      expect(await here.reads()).toBe(true)
      await membersSay('sal')
      expect(await here.known()).toEqual({ over: true })
    } finally {
      id.down = false
    }
  })
})
