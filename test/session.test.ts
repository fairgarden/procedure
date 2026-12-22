import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from './helpers/database'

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

  const person = { sub: 'person', email: 'p@example.com', emailVerified: true, name: null, idToken: 'token' }

  it("are their site's alone: one made on one site is none on another", async () => {
    const { site, startSession, signedIn } = await load()
    const here = site('path~one.test', 'preview.example')
    const there = site('path~other.test', 'preview.example')
    await startSession(here, person)
    // On a preview every tenant shares the origin: the cookie is scoped to the site's path…
    expect(jar.get('fg_procedure_session')?.path).toBe('/one.test')
    // …and, sent anyway, names the site it was made on.
    expect(await signedIn(there)).toBeUndefined()
    expect(await signedIn(here)).toMatchObject({ tenant: 'one.test', sub: 'person' })
  })

  it('are of use to members alone, for as long as they are one, and each on their own site', async () => {
    const { site, startSession, signedIn, currentSession } = await load()
    const { rememberSignIn } = await import('@fairgarden/procedure/lib/people')
    const [{ db }, { people }] = await Promise.all([import('@fairgarden/procedure/lib/db'), import('@fairgarden/procedure/lib/schema')])
    const everyone = async (tenant: string) => (await db()).select().from(people).where(eq(people.tenant, tenant))
    const here = site('host~one.test', 'one.test')
    await startSession(here, person)

    // An account is not enough: anyone at all can have one. Nothing of theirs is kept.
    await rememberSignIn('one.test', { ...person, member: false })
    expect(await signedIn(here)).toMatchObject({ sub: 'person' })
    expect(await currentSession(here)).toBeUndefined()
    expect(await everyone('one.test')).toEqual([])
    await rememberSignIn('other.test', { ...person, member: true })
    expect(await currentSession(here)).toBeUndefined()

    await rememberSignIn('one.test', { ...person, member: true, roles: ['officers'] })
    expect(await currentSession(here)).toMatchObject({ sub: 'person' })
    expect(await everyone('one.test')).toMatchObject([{ sub: 'person', email: 'p@example.com', roles: ['officers'] }])

    // Signing in anywhere once they are not one any more ends it here too, with whatever they held.
    await rememberSignIn('one.test', { ...person, member: false, roles: ['officers'] })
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

  it('keep an address they have not verified as none, and one they did not share as missing', async () => {
    const { site, startSession, signedIn } = await load()
    const here = site('host~one.test', 'one.test')
    await startSession(here, { ...person, email: null, emailVerified: false })
    expect(await signedIn(here)).toMatchObject({ email: null, emailVerified: false })
    const { email: _declined, ...rest } = person
    await startSession(here, rest)
    expect(await signedIn(here)).not.toHaveProperty('email')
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
