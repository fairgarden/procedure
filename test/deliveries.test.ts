import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { and, eq, inArray, like, notInArray } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPolicy, readBundle } from '@fairgarden/policy'
import { buildBundle } from '@fairgarden/policy/build'
import { deliveredPolicies, receivePolicy, type DeliveredPolicy, type DeliveryStore } from '@fairgarden/policy/delivery'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** Every service that runs the policy has what is in force, and says so itself: the same moment it is adopted, or as soon as it can be reached. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'oak.example'
const SEGMENT = `host~${TENANT}`
const MEMBERS = 'https://members.oak.example/members'

const borrowing: PermissionPolicy = {
  id: 'borrowing-tools',
  title: 'Borrowing tools',
  topic: 'spaces',
  kind: 'permission',
  subject: 'Someone',
  action: 'borrow a power tool',
  facts: [{ id: 'trained', type: 'yes-no', label: 'they have had the training', negative: 'they have not had the training' }],
  requirements: [{ id: 'training', condition: { match: 'all', tests: [{ fact: 'trained', is: true }] } }],
  examples: [
    { id: 'trained', title: 'Trained', facts: { trained: true }, expect: { allow: true } },
    { id: 'untrained', title: 'Untrained', facts: { trained: false }, expect: { allow: false, because: ['training'] } },
  ],
}

const keeping = () => {
  const rows = new Map<string, DeliveredPolicy>()
  return {
    rows,
    find: async (tenant, base) => rows.get(`${tenant} ${base}`),
    peek: async (tenant, base) => rows.get(`${tenant} ${base}`),
    last: async (tenant) => [...rows.values()].find((row) => row.tenant === tenant),
    keep: async (delivered) => void rows.set(`${delivered.tenant} ${delivered.base}`, delivered),
  } satisfies DeliveryStore & { rows: unknown }
}

const dir = mkdtempSync(path.join(tmpdir(), 'fg-deliveries-'))
/** The policy of a repository, with this rule of its own beside FairGarden's. */
const repositoryWith = async (rule: string) => {
  const root = path.join(dir, String(Math.random()).slice(2))
  mkdirSync(path.join(root, 'policies'), { recursive: true })
  writeFileSync(path.join(root, 'policies', 'own.rego'), `package garden.own\n\nimport rego.v1\n\n# METADATA\n# entrypoint: true\ndecision := {"allow": ${rule}}\n`)
  const out = path.join(root, 'policies.tar.gz')
  await buildBundle({ layers: [{ role: 'organization', path: 'policies', dir: path.join(root, 'policies') }], out })
  return new Uint8Array(readFileSync(out))
}

let on: {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  outline: typeof import('@fairgarden/procedure/lib/forms/outline')
  deliveries: typeof import('@fairgarden/procedure/lib/deliveries')
}
let site: import('@fairgarden/procedure/lib/site').Site
let deployed: Uint8Array
let store = keeping()
let down = false
let asked: string[] = []

const at = (request: Request, host: string) => new Request(request, { headers: { ...Object.fromEntries(request.headers), host, 'x-forwarded-proto': 'https' } })

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(31000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    outline: await import('@fairgarden/procedure/lib/forms/outline'),
    deliveries: await import('@fairgarden/procedure/lib/deliveries'),
  }
  const { publishedKeys } = await import('@fairgarden/procedure/lib/client-keys')
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  site = resolveSite(SEGMENT, new Headers({ host: TENANT }))!
  await (await import('@fairgarden/procedure/lib/people')).rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
  deployed = await repositoryWith('true')

  // The network there is: this service, and members, which only knows what the two have agreed on.
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    // Where compiled policies are kept while testing.
    if (new URL(input instanceof Request ? input.url : input).hostname === '127.0.0.1') return real(input, init)
    const request = new Request(input as string, { ...init, ...(init?.body ? { duplex: 'half' } : {}) } as RequestInit)
    asked.push(request.url)
    if (request.url === `${MEMBERS}/api/v1alpha1/policydeliveries`) {
      if (down) throw new Error('nobody answers')
      return receivePolicy(request, { tenant: TENANT, audience: MEMBERS, issuer: site.url, only: ['garden/own'], store, deployed: () => deployed })
    }
    if (request.url === `${site.url}/api/v1alpha1/policybundles`) return on.deliveries.serveBundle(at(request, TENANT), SEGMENT)
    if (request.url === `${site.url}/auth/jwks`) return Response.json({ keys: await publishedKeys(TENANT) })
    throw new Error(`Nobody is at ${request.url}`)
  })
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

beforeEach(() => {
  asked = []
  down = false
})

const adopt = async (title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, draft.id, 'ana', change)
  return (await on.drafts.promote(TENANT, draft.id, 'ana'))!
}
const standing = () => on.deliveries.deliveredTo(site)
const has = () => [...store.rows.values()][0]
/** Everything in the whole policy that members was given. */
const says = async () => [...(await readBundle(has().whole!, { allowUnsigned: true })).files.values()].map((file) => new TextDecoder().decode(file)).join('\n')

describe('telling the services what is in force', () => {
  it('tells nobody while nothing is', async () => {
    await on.deliveries.deliver(site)
    expect(asked).toEqual([])
    expect(await standing()).toEqual([])
  })

  it('gives each what was adopted, as part of what it was deployed with, and knows that it has it', async () => {
    const { number } = await adopt('Tools', (handbook) => {
      handbook.organization.name = 'Oak Street Garden'
      const chapter = on.outline.addChapter(handbook, 'The tool shed')
      handbook.policies[borrowing.id] = structuredClone(borrowing)
      chapter.policies.push(borrowing.id)
    })
    expect(await standing()).toMatchObject([{ name: 'members', url: MEMBERS, state: 'behind', version: null, problem: null }])
    await on.deliveries.deliver(site)
    expect(await standing()).toMatchObject([{ name: 'members', state: 'has', version: number }])

    // Its own rules, and the organization's documents among them, answered by itself.
    const offline = (async () => Promise.reject(new Error('offline'))) as typeof fetch
    const source = await deliveredPolicies({ store, deployed: () => deployed, fetch: offline }).sourceFor({ tenant: TENANT, issuer: site.url, audience: MEMBERS })
    const own = createPolicy<{ decision: { input: unknown; result: { allow: boolean } } }>({ package: 'garden/own', source, builtIn: { decision: () => ({ allow: false }) } })
    expect(await own.decide('decision', {})).toMatchObject({ allow: true })
    expect(await says()).toContain('package handbook["oak-street-garden"].policies["borrowing-tools"]')
  }, 60_000)

  it('tells nobody again what they have, unless they ask, and then sends nothing twice', async () => {
    await on.deliveries.deliver(site)
    expect(asked).toEqual([])
    // Asked straight after, it waits a moment for the next to ask.
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { policyDeliveries } = await import('@fairgarden/procedure/lib/schema')
    await (await db()).update(policyDeliveries).set({ triedAt: new Date(Date.now() - 60_000) })
    await on.deliveries.deliver(site, MEMBERS)
    expect(asked.filter((url) => url.endsWith('/policydeliveries'))).toHaveLength(1)
    expect(asked.filter((url) => url.endsWith('/policybundles'))).toHaveLength(0)
    await on.deliveries.deliver(site, MEMBERS)
    expect(asked.filter((url) => url.endsWith('/policydeliveries'))).toHaveLength(1)
  }, 60_000)

  it('gives a service that was deployed again the same documents in what it has now', async () => {
    deployed = await repositoryWith('false')
    store = keeping()
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { policyDeliveries } = await import('@fairgarden/procedure/lib/schema')
    await (await db()).update(policyDeliveries).set({ triedAt: new Date(Date.now() - 60_000) })
    // Any service may ask, and says only who it is.
    const later: (() => Promise<void>)[] = []
    const asking = new Request(`${site.url}/api/v1alpha1/policydeliveries`, { method: 'POST', body: JSON.stringify({ request: { service: MEMBERS } }) })
    expect((await on.deliveries.askedToDeliver(at(asking, TENANT), SEGMENT, (work) => void later.push(work))).status).toBe(202)
    await Promise.all(later.map((work) => work()))
    expect(await readBundle(has().minified!, { allowUnsigned: true })).toMatchObject({ revision: has().revision })
    expect((await readBundle(deployed, { allowUnsigned: true })).revision).toBe(has().base)
  }, 60_000)

  it('keeps trying one that cannot be reached, less and less often, and says what it said', async () => {
    down = true
    const { setTimeout: really } = globalThis
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { number } = await adopt('A name', (handbook) => void (handbook.organization.name = 'Oak Street Gardens'))
    const telling = on.deliveries.deliver(site)
    let done = false
    void telling.finally(() => (done = true))
    while (!done) {
      await vi.advanceTimersByTimeAsync(250)
      // The database is a real one, whose connections have timeouts of their own: it is let answer, on a busy machine too.
      await new Promise((resolve) => really(resolve, 25))
    }
    vi.useRealTimers()
    expect(asked).toHaveLength(3)
    expect(await standing()).toMatchObject([{ state: 'behind', version: number - 1, problem: 'nobody answers' }])
    // Not before it is time to.
    down = false
    await on.deliveries.deliver(site)
    expect(asked).toHaveLength(3)
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { adoptions, policyDeliveries } = await import('@fairgarden/procedure/lib/schema')
    // Nor once whoever was telling it has long stopped: it was told of this very version, however little came of it.
    await (await db()).update(adoptions).set({ adoptedAt: new Date(Date.now() - 3_600_000) }).where(eq(adoptions.number, number))
    await (await db()).update(policyDeliveries).set({ triedAt: new Date(Date.now() - 200_000) })
    await on.deliveries.deliver(site)
    expect(asked).toHaveLength(3)
    await (await db()).update(policyDeliveries).set({ nextAt: new Date(Date.now() - 1) })
    await on.deliveries.deliver(site)
    expect(await standing()).toMatchObject([{ state: 'has', version: number, problem: null }])
    expect(await says()).toContain('package handbook["oak-street-gardens"].policies["borrowing-tools"]')
    expect(await says()).not.toContain('package handbook["oak-street-garden"].')
  }, 60_000)

  it('lets go of what a parent said once it is followed no more, and has it back where it is again', async () => {
    const [{ emptyHandbook }, { db }, { parentDocuments, policyDeliveries }] = await Promise.all([import('@fairgarden/procedure/lib/handbook/model'), import('@fairgarden/procedure/lib/db'), import('@fairgarden/procedure/lib/schema')])
    const city = emptyHandbook('City Gardens')
    city.policies['city-rule'] = { ...structuredClone(borrowing), id: 'city-rule', title: 'The city rule' }
    on.outline.addChapter(city, 'City').policies.push('city-rule')
    const now = new Date()
    const theirs = { version: 1, adoptedAt: now, documents: city, digest: 'x' }
    vi.stubEnv('FG_PROCEDURE_PARENT_CITY_URL', 'https://city.example')
    await (await db()).insert(parentDocuments).values({ tenant: TENANT, parent: 'city', url: 'https://city.example', ...theirs, takenAt: now, takenBy: 'ana', latestVersion: 1, latestAdoptedAt: now, latestDocuments: city, latestDigest: 'x' })
    const told = async () => {
      await (await db()).update(policyDeliveries).set({ nextAt: null, triedAt: new Date(Date.now() - 200_000) })
      await on.deliveries.deliver(site)
      expect((await standing())[0].state).toBe('has')
      return (await says()).includes('city-rule')
    }
    expect(await told()).toBe(true)
    vi.stubEnv('FG_PROCEDURE_PARENT_CITY_URL', '')
    expect(await told()).toBe(false)
    // As left then, however often it is looked at.
    const [{ leftAt }] = await (await db()).select().from(parentDocuments)
    await on.deliveries.deliver(site)
    expect((await (await db()).select().from(parentDocuments))[0].leftAt).toEqual(leftAt)
    // The version somebody had looked over is still the one gone by.
    vi.stubEnv('FG_PROCEDURE_PARENT_CITY_URL', 'https://city.example')
    expect(await told()).toBe(true)
    vi.stubEnv('FG_PROCEDURE_PARENT_CITY_URL', '')
    expect(await told()).toBe(false)
    await (await db()).delete(parentDocuments)
  }, 60_000)

  it('builds the policy for nobody but a service it has told', async () => {
    const form = new FormData()
    form.set('deployed', new Blob([deployed as Uint8Array<ArrayBuffer>]))
    form.append('only', 'garden/own')
    const asking = (headers: Record<string, string>) => new Request(`${site.url}/api/v1alpha1/policybundles`, { method: 'POST', body: form, headers })
    for (const headers of [{}, { authorization: 'Bearer nothing' }]) expect((await on.deliveries.serveBundle(at(asking(headers as Record<string, string>), TENANT), SEGMENT)).status).toBe(401)
  })

  it('tells hundreds of affiliates a few at a time, and nobody once they all have it', async () => {
    await adopt('Members', (handbook) => {
      handbook.affiliations = { member: { id: 'member', name: 'Member Garden' } } as Handbook['affiliations']
      handbook.affiliates = Object.fromEntries(Array.from({ length: 200 }, (_, n) => [`g${n}`, { id: `g${n}`, name: `Garden ${n}`, affiliations: ['member'], url: `https://g${n}.example/procedure` }])) as Handbook['affiliates']
    })
    const [known, told] = [globalThis.fetch, new Map<string, number>()]
    let [open, most] = [0, 0]
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const { hostname } = new URL(input instanceof Request ? input.url : input)
      if (!/^g\d+\.example$/.test(hostname)) return known(input, init)
      told.set(hostname, (told.get(hostname) ?? 0) + 1)
      most = Math.max(most, (open += 1))
      await new Promise((resolve) => setTimeout(resolve, 5))
      open -= 1
      const { request } = JSON.parse(String(init?.body ?? (await (input as Request).text())))
      return Response.json({ apiVersion: 'policy.fairgarden.org/v1alpha1', kind: 'PolicyDelivery', response: { uid: request.uid, accepted: true, version: request.version } })
    })
    try {
      await on.deliveries.deliver(site)
      expect([told.size, new Set(told.values())]).toEqual([200, new Set([1])])
      expect(most).toBeLessThanOrEqual(50)
      expect((await standing()).filter(({ state }) => state !== 'has')).toEqual([])
      told.clear()
      // Now nothing is read of each by itself either.
      const query = vi.spyOn((await import('pg')).default.Client.prototype, 'query')
      await on.deliveries.deliver(site)
      expect(told.size).toBe(0)
      expect(query.mock.calls.length).toBeLessThan(20)
      query.mockRestore()
      // Whoever did not answer the last time keeps nobody waiting: they are gone to after the rest.
      const [{ db }, { policyDeliveries }] = await Promise.all([import('@fairgarden/procedure/lib/db'), import('@fairgarden/procedure/lib/schema')])
      const silent = Array.from({ length: 60 }, (_, n) => `g${n}`)
      await (await db()).update(policyDeliveries).set({ triedAt: new Date(Date.now() - 100_000) }).where(inArray(policyDeliveries.service, silent.map((id) => `affiliate/${id}`)))
      await (await db()).update(policyDeliveries).set({ triedAt: new Date(Date.now() - 200_000) }).where(and(like(policyDeliveries.service, 'affiliate/%'), notInArray(policyDeliveries.service, silent.map((id) => `affiliate/${id}`))))
      await adopt('Hours', (handbook) => void (handbook.organization.name = 'Oak Street'))
      await on.deliveries.deliver(site)
      expect(told.size).toBe(200)
      // Each is asked as it gets its turn, up to 50 at once, so one can overtake as many as that.
      expect([...told.keys()].slice(0, 140 - 49).filter((host) => silent.includes(host.split('.')[0]))).toEqual([])
    } finally {
      vi.stubGlobal('fetch', known)
    }
  }, 60_000)
})
