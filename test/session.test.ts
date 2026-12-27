import { eq } from 'drizzle-orm'
import { decodeProtectedHeader, EncryptJWT, jwtDecrypt } from 'jose'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()

/** The cookies a browser would send back, and what was set on them. */
const jar = new Map<string, { value: string; path?: string; domain?: string }>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, { path, domain }: { path?: string; domain?: string }) =>
      jar.set(name, { value, path, domain }),
    delete: ({ name }: { name: string }) => jar.delete(name),
  }),
}))

describe('sessions', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    vi.resetModules()
    jar.clear()
    process.env.FG_PROCEDURE_SECRET = 'session-secret'
    process.env.FG_PROCEDURE_ID_URL = 'https://id.example/{tenant}'
    process.env.FG_PROCEDURE_DATABASE_URL = database.url
    process.env.FG_PROCEDURE_DATABASE_POOL_SIZE = '1'
    delete process.env.FG_TENANT
  })
  afterEach(() => {
    process.env = { ...saved }
  })

  const load = async () => {
    const session = await import('@fairgarden/procedure/lib/session')
    const { resolveSite } = await import('@fairgarden/procedure/lib/site')
    const site = (segment: string, host: string) =>
      resolveSite(segment, { host, 'x-forwarded-proto': 'https' })!
    return { ...session, site }
  }

  const person = { sub: 'person', email: 'p@example.com', name: null, idToken: 'token' }

  it("are their site's alone: one made on one site is none on another", async () => {
    const { site, startSession, knownSession } = await load()
    const here = site('path~one.test', 'preview.example')
    const there = site('path~other.test', 'preview.example')
    await startSession(here, { ...person, ...justNow() })
    // On a preview every tenant shares the origin: the cookie is scoped to the site's path…
    expect(jar.get('fg_procedure_session')?.path).toBe('/one.test')
    // …and, sent anyway, names the site it was made on.
    expect(await knownSession(there)).toEqual({})
    expect(await knownSession(here)).toMatchObject({ outsider: { tenant: 'one.test', sub: 'person' } })
  })

  it('keeps the page somebody who is no member came for: theirs alone, on its own site, and only a page of that site', async () => {
    const { site, saveWanted, wantedPage, forgetWanted, isOwnPath } = await load()
    const here = site('path~one.test', 'preview.example')
    const there = site('path~other.test', 'preview.example')
    expect(await wantedPage(here, 'guest')).toBeUndefined()
    await saveWanted(here, { sub: 'guest', page: '/policies/who-may-vote' })
    expect(jar.get('fg_procedure_wanted')?.path).toBe('/one.test')
    expect(await wantedPage(here, 'guest')).toMatchObject({ page: '/policies/who-may-vote' })
    // Another account in the same browser came for nothing, and another site has none of it.
    expect(await wantedPage(here, 'somebody-else')).toBeUndefined()
    expect(await wantedPage(there, 'guest')).toBeUndefined()
    // Sealed or not, somewhere else is nowhere to send anybody: as a browser would read it, with what it drops dropped.
    for (const elsewhere of ['//evil.example', 'https://evil.example', '/\\evil.example', '/\t/evil.example', '/\n/evil.example', '/ /evil.example', 'policies', '']) {
      expect(isOwnPath(elsewhere), JSON.stringify(elsewhere)).toBe(false)
      await saveWanted(here, { sub: 'guest', page: elsewhere })
      expect(await wantedPage(here, 'guest'), JSON.stringify(elsewhere)).toBeUndefined()
    }
    for (const own of ['/', '/bylaws', '/policies/who-may-vote?x=1#top', '/print/chapters/a%20b']) expect(isOwnPath(own), own).toBe(true)
    await saveWanted(here, { sub: 'guest', page: '/bylaws' })
    await forgetWanted(here)
    expect(await wantedPage(here, 'guest')).toBeUndefined()
  })

  it('sends a member where they were going, and somebody who is none to the front page with their page kept', async () => {
    const { site, afterSignIn, wantedPage, justChecked } = await load()
    const here = site('host~one.test', 'one.test')
    const noon = Date.UTC(2026, 11, 23, 12)

    // No member, off a link to a page: the front page says so, and the page is kept.
    expect(await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/policies/who-may-vote' }, noon)).toBe('/')
    expect(await wantedPage(here, 'guest')).toMatchObject({ page: '/policies/who-may-vote' })
    expect(justChecked(await wantedPage(here, 'guest'), noon)).toBe(false)

    // Looked at again, and still none: told so for a moment, and no longer than that.
    expect(await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/policies/who-may-vote', again: true }, noon)).toBe('/')
    expect(justChecked(await wantedPage(here, 'guest'), noon + 30_000)).toBe(true)
    expect(justChecked(await wantedPage(here, 'guest'), noon + 10 * 60_000)).toBe(false)

    // Back through the front door without asking again: the page is still theirs, and nothing was just looked at.
    expect(await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/' }, noon + 60_000)).toBe('/')
    expect(await wantedPage(here, 'guest')).toMatchObject({ page: '/policies/who-may-vote' })
    expect(justChecked(await wantedPage(here, 'guest'), noon + 61_000)).toBe(false)

    // Another account in the same browser, which came for nothing: none of the first one's is left for it.
    expect(await afterSignIn(here, { sub: 'another', reads: false, returnTo: '/' }, noon)).toBe('/')
    expect(jar.has('fg_procedure_wanted')).toBe(false)
    // Having nothing looked at again is still something to be told of, with no page to go on to.
    expect(await afterSignIn(here, { sub: 'another', reads: false, returnTo: '/', again: true }, noon)).toBe('/')
    expect(await wantedPage(here, 'another')).toMatchObject({ page: '/' })
    expect(justChecked(await wantedPage(here, 'another'), noon + 1000)).toBe(true)

    // A member now: on to the page they came for, even through the front door, and it is kept no longer.
    await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/bylaws' }, noon)
    expect(await afterSignIn(here, { sub: 'guest', reads: true, returnTo: '/' }, noon)).toBe('/bylaws')
    expect(jar.has('fg_procedure_wanted')).toBe(false)
    // And a member who was going somewhere goes there, whatever was kept.
    await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/bylaws' }, noon)
    expect(await afterSignIn(here, { sub: 'guest', reads: true, returnTo: '/procedures' }, noon)).toBe('/procedures')
    expect(jar.has('fg_procedure_wanted')).toBe(false)
    // Somebody else's page is nobody's way in.
    await afterSignIn(here, { sub: 'guest', reads: false, returnTo: '/bylaws' }, noon)
    expect(await afterSignIn(here, { sub: 'member', reads: true, returnTo: '/' }, noon)).toBe('/')
  })

  it('are of use to members alone, for as long as they are one, and each on their own site', async () => {
    const { site, startSession, knownSession, currentSession } = await load()
    const { rememberSignIn } = await import('@fairgarden/procedure/lib/people')
    const [{ db }, { people }] = await Promise.all([import('@fairgarden/procedure/lib/db'), import('@fairgarden/procedure/lib/schema')])
    const everyone = async (tenant: string) => (await db()).select().from(people).where(eq(people.tenant, tenant))
    const here = site('host~one.test', 'one.test')
    await startSession(here, { ...person, ...justNow() })

    // An account is not enough: anyone at all can have one. Nothing of theirs is kept.
    await rememberSignIn('one.test', { ...person, ...justNow(), member: false })
    expect(await knownSession(here)).toMatchObject({ outsider: { sub: 'person' } })
    expect(await currentSession(here)).toBeUndefined()
    expect(await everyone('one.test')).toEqual([])
    await rememberSignIn('other.test', { ...person, ...justNow(), member: true })
    expect(await currentSession(here)).toBeUndefined()

    await rememberSignIn('one.test', { ...person, ...justNow(), member: true, roles: ['officers'] })
    expect(await currentSession(here)).toMatchObject({ sub: 'person' })
    expect(await everyone('one.test')).toMatchObject([{ sub: 'person', email: 'p@example.com', roles: ['officers'] }])

    // Signing in anywhere once they are not one any more ends it here too, with whatever they held.
    await rememberSignIn('one.test', { ...person, ...justNow(), member: false, roles: ['officers'] })
    expect(await currentSession(here)).toBeUndefined()
    expect(await everyone('one.test')).toMatchObject([{ sub: 'person', member: false, roles: [] }])
  })

  it('finish a sign-in only on the site that started it', async () => {
    const { site, saveFlow, takeFlow } = await load()
    const flow = { verifier: 'v', state: 's', nonce: 'n', returnTo: '/' }
    await saveFlow(site('host~one.test', 'one.test'), flow)
    expect(await takeFlow(site('host~other.test', 'other.test'))).toBeUndefined()
    await saveFlow(site('host~one.test', 'one.test'), flow)
    expect(await takeFlow(site('host~one.test', 'one.test'))).toMatchObject({ tenant: 'one.test', state: 's' })
  })

  it('are none that another cookie is sent as: each of the three only what it is, and so those of the release before', async () => {
    const { site, startSession, knownSession, saveFlow, takeFlow, saveWanted, wantedPage } = await load()
    const { getConfig } = await import('@fairgarden/procedure/lib/config')
    const [key] = getConfig().sessionKeys
    const here = site('host~one.test', 'one.test')
    await startSession(here, { ...person, ...justNow() })
    await saveFlow(here, { verifier: 'v', state: 's', nonce: 'n', returnTo: '/bylaws' })
    await saveWanted(here, { sub: 'person', page: '/bylaws' })
    const now = { session: jar.get('fg_procedure_session')!.value, flow: jar.get('fg_procedure_flow')!.value, wanted: jar.get('fg_procedure_wanted')!.value }
    expect(Object.values(now).map((sealed) => decodeProtectedHeader(sealed).typ)).toEqual(['fg-procedure-session', 'fg-procedure-flow', 'fg-procedure-wanted'])
    const as = async (sealed: string, typ?: string) => new EncryptJWT((await jwtDecrypt(sealed, key)).payload).setProtectedHeader({ alg: 'dir', enc: 'A256GCM', ...(typ ? { typ } : {}) }).encrypt(key)
    const before = { session: await as(now.session), flow: await as(now.flow), wanted: await as(now.wanted) }

    const read = {
      session: async () => Object.keys(await knownSession(here)).length > 0,
      flow: async () => (await takeFlow(here)) !== undefined,
      wanted: async () => (await wantedPage(here, 'person')) !== undefined,
    }
    const kinds = ['session', 'flow', 'wanted'] as const
    for (const cookies of [now, before]) {
      for (const name of kinds) {
        const taken = []
        for (const kind of kinds) {
          jar.clear()
          jar.set(`fg_procedure_${name}`, { value: cookies[kind] })
          if (await read[name]()) taken.push(kind)
        }
        expect(taken, name).toEqual([name])
      }
    }
    // Another app's, for a deployment that gave them the same secret.
    jar.set('fg_procedure_session', { value: await as(now.session, 'fg-members-session') })
    expect(await read.session()).toBe(false)
  })

  it('keep an address they have not verified as none, and one the id service has nothing to say of as missing', async () => {
    const { site, startSession, knownSession } = await load()
    const here = site('host~one.test', 'one.test')
    await startSession(here, { ...person, ...justNow(), sub: 'guest', email: null })
    expect((await knownSession(here)).outsider?.email).toBeNull()
    const { email: _unsaid, ...rest } = person
    await startSession(here, { ...rest, ...justNow(), sub: 'guest' })
    expect((await knownSession(here)).outsider?.email).toBeUndefined()
  })
})

describe('the language someone reads, once they sign in', () => {
  const load = async () => {
    vi.resetModules()
    jar.clear()
    process.env.FG_PROCEDURE_SECRET = 'session-secret'
    process.env.FG_PROCEDURE_ID_URL = 'https://id.example/{tenant}'
    const { rememberPerson } = await import('@fairgarden/procedure/lib/remember')
    return async (given: Parameters<typeof rememberPerson>[1]) => rememberPerson(await ourSite(), given)
  }
  const ourSite = async () => {
    const { resolveSite } = await import('@fairgarden/procedure/lib/site')
    return resolveSite('host~procedure.example.org', { host: 'procedure.example.org', 'x-forwarded-proto': 'https' })!
  }

  it('is kept for the whole site, where the browser did not have one', async () => {
    const remember = await load()
    expect(await remember({ locale: 'en' })).toBe('en')
    expect(jar.get('locale')).toMatchObject({ value: 'en', domain: 'example.org', path: '/' })
  })

  it('leaves a language the other apps speak and this one does not', async () => {
    const remember = await load()
    jar.set('locale', { value: 'bn' })
    expect(await remember({ locale: 'en' })).toBeUndefined()
    expect(jar.get('locale')).toEqual({ value: 'bn' })
  })

  it('writes nothing they did not share, nor a language there is not', async () => {
    const remember = await load()
    expect(await remember({})).toBeUndefined()
    expect(await remember({ locale: 'ht' })).toBeUndefined()
    expect([...jar.keys()]).toEqual([])
  })
})
