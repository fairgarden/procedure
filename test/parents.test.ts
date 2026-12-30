import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { addStarter } from '@fairgarden/procedure/lib/handbook/starters'
import type { Site } from '@fairgarden/procedure/lib/site'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** A garden goes by its land trust's documents as they were at one moment, and by the next ones once somebody has looked them over. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TRUST = 'trust.example'
const GARDEN = 'garden.example'

const rule = (id: string, title: string): PermissionPolicy => ({
  id,
  title,
  topic: 'spaces',
  kind: 'permission',
  subject: 'Someone',
  action: 'do it',
  facts: [{ id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' }],
  requirements: [{ id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } }],
  examples: [
    { id: 'asked', title: 'Asked', facts: { asked: true }, expect: { allow: true } },
    { id: 'not-asked', title: 'Did not ask', facts: { asked: false }, expect: { allow: false, because: ['asked'] } },
  ],
})

let on: {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  outline: typeof import('@fairgarden/procedure/lib/forms/outline')
  deliveries: typeof import('@fairgarden/procedure/lib/deliveries')
  parents: typeof import('@fairgarden/procedure/lib/parents')
  decisions: typeof import('@fairgarden/procedure/lib/decisions')
  api: typeof import('@fairgarden/procedure/lib/api')
  schema: typeof import('@fairgarden/procedure/lib/schema')
  db: typeof import('@fairgarden/procedure/lib/db')
}
const sites = {} as Record<string, Site>
let asked: string[] = []
const later: (() => Promise<void>)[] = []

const at = (request: Request, host: string) => new Request(request, { headers: { ...Object.fromEntries(request.headers), host, 'x-forwarded-proto': 'https' } })
const handbooks = (request: Request, host: string) =>
  on.api.answering(at(request, host), `host~${host}`, (site, affiliate) => on.api.getHandbook(site, 'current', { asOf: new URL(request.url).searchParams.get('asOf'), affiliate }), on.api.affiliateAsking)

/** A repository of the garden's, whose `parents.json` says this. */
const root = mkdtempSync(path.join(tmpdir(), 'fg-parents-'))
const project = path.join(root, 'apps/procedure')

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(31000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  // Both sites are this process's, and each is told of the other. Neither is its own parent.
  vi.stubEnv('FG_PROCEDURE_PARENT_TRUST_URL', `https://${TRUST}`)
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    outline: await import('@fairgarden/procedure/lib/forms/outline'),
    deliveries: await import('@fairgarden/procedure/lib/deliveries'),
    parents: await import('@fairgarden/procedure/lib/parents'),
    decisions: await import('@fairgarden/procedure/lib/decisions'),
    api: await import('@fairgarden/procedure/lib/api'),
    schema: await import('@fairgarden/procedure/lib/schema'),
    db: await import('@fairgarden/procedure/lib/db'),
  }
  const { publishedKeys } = await import('@fairgarden/procedure/lib/client-keys')
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  const { rememberSignIn } = await import('@fairgarden/procedure/lib/people')
  for (const tenant of [TRUST, GARDEN]) {
    sites[tenant] = resolveSite(`host~${tenant}`, new Headers({ host: tenant }))!
    await rememberSignIn(tenant, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
  }

  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const { hostname: host, pathname } = new URL(input instanceof Request ? input.url : input)
    if (host === '127.0.0.1') return real(input, init)
    const request = new Request(input as string, { ...init, ...(init?.body ? { duplex: 'half' } : {}) } as RequestInit)
    asked.push(`${host}${pathname}`)
    if (pathname === '/api/v1alpha1/policydeliveries') return on.deliveries.askedToDeliver(at(request, host), `host~${host}`, (work) => void later.push(work))
    if (pathname === '/api/v1alpha1/handbooks/current') return handbooks(request, host)
    if (pathname === '/auth/jwks') return Response.json({ keys: await publishedKeys(host) })
    throw new Error(`Nobody is at ${host}${pathname}`)
  })
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})
beforeEach(() => {
  asked = []
  later.length = 0
})

const adopt = async (tenant: string, title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(tenant, 'ana', { title })
  await on.drafts.editDraft(tenant, draft.id, 'ana', change)
  const { number } = (await on.drafts.promote(tenant, draft.id, 'ana'))!
  return (await on.drafts.versionOf(tenant, number))!.adoption!
}
const adding = (policy: PermissionPolicy) => (handbook: Handbook) => {
  handbook.organization.name ||= 'Maple Land Trust'
  const chapter = handbook.pnp.chapters[0] ?? on.outline.addChapter(handbook, 'The grounds')
  if (!handbook.policies[policy.id]) chapter.policies.push(policy.id)
  handbook.policies[policy.id] = policy
}
const theirs = async () => (await on.parents.followedBy(sites[GARDEN])).organizations
const policiesOf = ({ handbook }: { handbook: Handbook }) => Object.keys(handbook.policies).sort()
const affiliates = () => on.deliveries.deliveredTo(sites[TRUST])
/** What a service left to do once it had answered, with whoever asks now being let to. */
const rest = async () => {
  await (await on.db.db()).update(on.schema.policyDeliveries).set({ triedAt: new Date(Date.now() - 60_000) })
  await Promise.all(later.splice(0).map((work) => work()))
}

/** The trust telling the garden what is in force there now, as it does whoever is affiliated with it. */
const telling = async () => {
  const { announcePolicy, DOCUMENTS_TOKEN_TYPE } = await import('@fairgarden/policy/delivery')
  const { signingKey } = await import('@fairgarden/procedure/lib/client-keys')
  const { adoption } = await on.drafts.inForce(TRUST)
  return announcePolicy({ issuer: sites[TRUST].url, key: await signingKey(TRUST), to: sites[GARDEN].url, version: adoption!.number, adoptedAt: adoption!.adoptedAt, typ: DOCUMENTS_TOKEN_TYPE })
}

let first: { number: number; adoptedAt: Date }

describe('the documents of an organization that another follows', () => {
  it('are never the policy that this site’s own services run, which has everybody’s in it', async () => {
    // Told of it as the garden is, and with the token that came with that.
    const { SignJWT, importJWK } = await import('jose')
    const { DELIVERY_TOKEN_TYPE, DOCUMENTS_TOKEN_TYPE } = await import('@fairgarden/policy/delivery')
    const { signingKey } = await import('@fairgarden/procedure/lib/client-keys')
    const key = await signingKey(TRUST)
    const asking = async (typ: string, audience: string) => {
      const token = await new SignJWT({ version: 1, adoptedAt: new Date().toISOString() }).setProtectedHeader({ alg: key.alg!, kid: key.kid, typ }).setIssuer(sites[TRUST].url).setAudience(audience).setJti('one').setIssuedAt().setExpirationTime('2m').sign(await importJWK(key, key.alg!))
      const form = new FormData()
      form.set('deployed', new Blob(['nothing']))
      form.set('only', 'org/anything')
      return (await on.deliveries.serveBundle(at(new Request(`${sites[TRUST].url}/api/v1alpha1/policybundles`, { method: 'POST', body: form, headers: { authorization: `Bearer ${token}` } }), TRUST), `host~${TRUST}`)).status
    }
    expect(await asking(DOCUMENTS_TOKEN_TYPE, sites[GARDEN].url)).toBe(401)
    expect(await asking(DELIVERY_TOKEN_TYPE, sites[GARDEN].url)).toBe(403)
  }, 30_000)

  it('are nobody’s to say but its own', async () => {
    const saying = at(new Request(`https://${GARDEN}/api/v1alpha1/policydeliveries`, { method: 'POST', body: '{}', headers: { authorization: 'Bearer nothing' } }), GARDEN)
    expect((await on.deliveries.askedToDeliver(saying, `host~${GARDEN}`, () => {})).status).toBe(401)
    expect(await theirs()).toEqual([])
  })

  it('are gone by from the first, where the site had none, though no repository has them', async () => {
    first = await adopt(TRUST, 'Water', (handbook) => {
      adding(rule('water', 'Using the water'))(handbook)
      handbook.affiliations.licensee = { id: 'licensee', name: 'Licensee', setIn: `pnp/${handbook.pnp.chapters[0].id}` }
      handbook.affiliates = {
        garden: { id: 'garden', name: 'Serenity Gardens of East Harlem', affiliations: ['licensee'], url: `https://${GARDEN}/` },
        // With no service of its own, there is nobody to tell.
        maple: { id: 'maple', name: 'Maple Street Garden', affiliations: ['licensee'] },
      }
    })
    await on.deliveries.deliver(sites[TRUST])
    // Told by the trust, the garden asks it for them: each with the keys it publishes already.
    expect(asked).toEqual([`${GARDEN}/api/v1alpha1/policydeliveries`, `${TRUST}/auth/jwks`, `${TRUST}/api/v1alpha1/handbooks/current`, `${GARDEN}/auth/jwks`])
    const [trust, ...others] = await theirs()
    expect(others).toEqual([])
    expect(trust).toMatchObject({ id: 'trust', name: 'Maple Land Trust', version: first.number, asOf: first.adoptedAt })
    expect(trust.waiting).toBeUndefined()
    expect(await on.decisions.askFollowed(GARDEN, { handbook: trust.handbook, bundle: trust.bundle! }, { policy: 'water', facts: { asked: false }, read: async () => undefined })).toMatchObject({ answer: { allow: false } })
    expect(await affiliates()).toMatchObject([{ name: 'garden', title: 'Serenity Gardens of East Harlem', follows: true, state: 'has', goesBy: first.number, waitingSince: null }])
    // It is told what it is itself, and not who else is anything.
    expect(trust.handbook.affiliates).toEqual({ garden: expect.objectContaining({ affiliations: ['licensee'] }) })
    // They are part of what its own services run; its own documents are still its own.
    expect((await on.parents.broughtHere(sites[GARDEN]))?.handbooks.map((handbook) => Object.keys(handbook.policies))).toEqual([['water']])
    expect((await on.drafts.inForce(GARDEN)).adoption).toBeUndefined()
  }, 30_000)

  it('stay as they were when it changes them, until somebody here has looked that over, by the date it asks', async () => {
    const second = await adopt(TRUST, 'Hours', (handbook) => {
      adding(rule('hours', 'Opening hours'))(handbook)
      handbook.pnp.changes.affiliatesWithin = 60
    })
    await on.deliveries.deliver(sites[TRUST])
    const third = await adopt(TRUST, 'Gates', adding(rule('gates', 'Closing the gates')))
    await on.deliveries.deliver(sites[TRUST])

    const [trust] = await theirs()
    expect(policiesOf(trust)).toEqual(['water'])
    // By the first change they have not looked over, however many there are since.
    expect(trust.waiting).toMatchObject({ version: third.number, since: second.adoptedAt, due: new Date(second.adoptedAt.getTime() + 60 * 24 * 60 * 60 * 1000), byRepository: false })
    expect(policiesOf(trust.waiting!)).toEqual(['gates', 'hours', 'water'])
    expect(await affiliates()).toMatchObject([{ state: 'has', version: third.number, goesBy: first.number, waitingSince: second.adoptedAt }])

    await adopt(GARDEN, 'Plots', (handbook) => {
      handbook.organization.name = 'Serenity Gardens'
      adding(rule('plots', 'Looking after a plot'))(handbook)
    })
    // Not a version other than the one they were shown.
    expect(await on.parents.goByLatest(sites[GARDEN], 'trust', second.number, 'ana')).toBe(false)
    expect(policiesOf((await theirs())[0])).toEqual(['water'])
    expect(await on.parents.goByLatest(sites[GARDEN], 'trust', third.number, 'ana')).toBe(true)
    expect(policiesOf((await theirs())[0])).toEqual(['gates', 'hours', 'water'])
    expect((await theirs())[0].waiting).toBeUndefined()
    await rest()
    expect(await affiliates()).toMatchObject([{ goesBy: third.number, waitingSince: null }])
  }, 60_000)

  it('say who is affiliated with it: another one joining changes nothing for the rest, and what one is itself is its to look over', async () => {
    const [before] = await theirs()
    await adopt(TRUST, 'Another garden', (handbook) => {
      handbook.affiliates.oak = { id: 'oak', name: 'Oak Street Garden', affiliations: ['licensee'], url: 'https://nobody.example' }
    })
    expect(await telling()).toMatchObject({ accepted: true })
    const [joined] = await theirs()
    expect(joined.waiting).toBeUndefined()
    expect(joined.version).toBe(before.version)

    await adopt(TRUST, 'Members', (handbook) => {
      handbook.affiliations.member = { id: 'member', name: 'Member Garden' }
      handbook.affiliates.garden.affiliations.push('member')
    })
    await telling()
    const [changed] = await theirs()
    expect(changed.waiting?.handbook.affiliates).toEqual({ garden: expect.objectContaining({ affiliations: ['licensee', 'member'] }) })
  }, 60_000)

  it('are the newest there are, whichever was fetched first', async () => {
    const [before] = await theirs()
    // Asked for now, and slow to come: another has been adopted, told of and fetched by the time it does.
    const slow = globalThis.fetch
    let come = () => {}
    let held: Promise<unknown> | undefined
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const answer = await slow(input, init)
      if (held || !String(input).includes('/handbooks/current')) return answer
      held = new Promise<void>((resolve) => void (come = resolve))
      await held
      return answer
    })
    const parent = (await on.parents.parentsOf(sites[GARDEN]))[0]
    const late = on.parents.takeLatest(sites[GARDEN], parent)
    await vi.waitFor(() => expect(held).toBeDefined())
    const newest = await adopt(TRUST, 'Keys', adding(rule('keys', 'Having a key')))
    await telling()
    come()
    await late
    vi.stubGlobal('fetch', slow)
    const [now] = await theirs()
    expect(now.waiting).toMatchObject({ version: newest.number })
    expect(policiesOf(now.waiting!)).toContain('keys')
    expect(now.version).toBe(before.version)
  }, 60_000)

  it('say when a sponsor wants reports, once that is what is gone by here', async () => {
    const { number } = await adopt(TRUST, 'Reports', (handbook) => addStarter(handbook, 'reports-from-those-we-sponsor'))
    await telling()
    // It is there all the same, as what it asks for is looked for.
    const [nothing] = await on.parents.askingOf(sites[GARDEN])
    expect(nothing).toMatchObject({ id: 'trust', asks: [] })
    expect(nothing.reports).toBeUndefined()
    expect(await on.parents.goByLatest(sites[GARDEN], 'trust', number, 'ana')).toBe(true)
    expect(await on.parents.askingOf(sites[GARDEN])).toMatchObject([{ id: 'trust', asks: [], reports: { months: ['january', 'april', 'july', 'october'], due: 'the last day of the month' } }])
  }, 60_000)

  it('ask for reports in months in which a draft has none, which is found wherever it is looked for, and can be noted', async () => {
    const { answer, group } = await import('./helpers/organizations')
    const { foundInDraft } = await import('@fairgarden/procedure/lib/checklist-page')
    const { compareOn, noteFound } = await import('@fairgarden/procedure/lib/comparing')
    const { findingInEnglish, keyOf } = await import('@fairgarden/procedure/lib/handbook/consistent')
    const draft = await on.drafts.createDraft(GARDEN, 'ana', { title: 'The year' })
    await on.drafts.editDraft(GARDEN, draft.id, 'ana', (handbook) => {
      const { origins } = handbook
      Object.assign(handbook, answer(group({ year: 'all' }), { money: 'february' }), { origins })
    })
    const seen = async () => on.drafts.draftHandbook((await on.drafts.findDraft(GARDEN, draft.id))!)
    const [finding] = (await compareOn(sites[GARDEN], await seen())).findings
    const says = 'wants a report on the money in January, April, July, and October. “The year” has none then.'
    expect(findingInEnglish(await seen(), finding)).toContain(says)
    expect((await foundInDraft(sites[GARDEN], await seen())).findings).toEqual([finding])
    await noteFound(sites[GARDEN], (await on.drafts.findDraft(GARDEN, draft.id))!, 'ana', keyOf(finding))
    expect((await seen()).inconsistencies).toMatchObject([{ title: finding.title, finding: { id: 'report-not-asked-month', in: 'the-year', of: 'trust' } }])
    expect((await compareOn(sites[GARDEN], await seen())).findings).toEqual([])
    // Once it is noted, it is there no more to be noted.
    await expect(noteFound(sites[GARDEN], (await on.drafts.findDraft(GARDEN, draft.id))!, 'ana', keyOf(finding))).rejects.toMatchObject({ code: 'changed_meanwhile' })
  }, 60_000)

  it('are, as of a moment, the ones that were in force then, whatever has been adopted since', async () => {
    const { askingToken } = await import('@fairgarden/policy/delivery')
    const { signingKey } = await import('@fairgarden/procedure/lib/client-keys')
    const asking = async (asOf: string, from = GARDEN) =>
      handbooks(
        new Request(`https://${TRUST}/api/v1alpha1/handbooks/current?asOf=${encodeURIComponent(asOf)}`, {
          headers: { authorization: `Bearer ${await askingToken({ issuer: `https://${from}`, key: await signingKey(from), audience: sites[TRUST].url })}` },
        }),
        TRUST
      )
    const then = await asking(first.adoptedAt.toISOString())
    expect(then.status).toBe(200)
    expect(Object.keys(((await then.json()) as { spec: Handbook }).spec.policies)).toEqual(['water'])
    expect((await asking(new Date(first.adoptedAt.getTime() - 1).toISOString())).status).toBe(404)
    // What will be in force then is not settled.
    expect((await asking(new Date(Date.now() + 60_000).toISOString())).status).toBe(422)
    expect((await asking('yesterday')).status).toBe(400)
    // Only for those the trust's documents say are affiliated with it.
    expect((await asking(first.adoptedAt.toISOString(), 'elsewhere.example')).status).toBe(401)
  }, 30_000)

  it('are the ones of the moment the repository says, where it does, which nobody here moves', async () => {
    const { exportHandbook } = await import('@fairgarden/procedure/lib/export')
    const { emptyHandbook } = await import('@fairgarden/procedure/lib/handbook/model')
    const { buildFolder } = await import('@fairgarden/procedure/lib/built')
    const own = emptyHandbook()
    own.organization.name = 'Maple Street Garden'
    own.organization.namespace = 'maple-street'
    exportHandbook(own, path.join(root, 'policies'))
    mkdirSync(project, { recursive: true })
    const moment = async (asOf: Date) => {
      writeFileSync(path.join(root, 'policies', 'parents.json'), JSON.stringify({ trust: { url: `https://${TRUST}`, asOf: asOf.toISOString() } }))
      await buildFolder(project)
      vi.resetModules()
      vi.spyOn(process, 'cwd').mockReturnValue(project)
      const parents = await import('@fairgarden/procedure/lib/parents')
      return { parents, organizations: async () => (await parents.followedBy(sites[GARDEN])).organizations }
    }
    const early = await moment(first.adoptedAt)
    expect(await early.parents.awaitsMoment(sites[GARDEN])).toBe(true)
    // Anybody can have a site see to it: the parent is asked once for all of them.
    asked = []
    await Promise.all(Array.from({ length: 5 }, () => early.parents.bringMoments(sites[GARDEN])))
    expect(asked.filter((url) => url.includes('/handbooks/'))).toHaveLength(1)
    expect(await early.parents.awaitsMoment(sites[GARDEN])).toBe(false)
    const [trust] = await early.organizations()
    expect(policiesOf(trust)).toEqual(['water'])
    expect(trust.waiting).toMatchObject({ byRepository: true })
    expect(await early.parents.goByLatest(sites[GARDEN], 'trust', trust.waiting!.version, 'ana')).toBe(false)

    // Moved on, as a commit does; until the next ones have come, they are the ones before.
    const late = await moment(trust.waiting!.adoptedAt)
    expect(policiesOf((await late.organizations())[0])).toEqual(['water'])
    await late.parents.bringMoments(sites[GARDEN])
    expect(policiesOf((await late.organizations())[0])).toEqual(['gates', 'hours', 'keys', 'water', 'when-reports-are-due'])
    expect((await late.organizations())[0].waiting).toBeUndefined()
    vi.mocked(process.cwd).mockRestore()
  }, 60_000)

  it('are given to nobody who is no longer affiliated with it', async () => {
    await adopt(TRUST, 'Ending a license', (handbook) => {
      delete handbook.affiliates.garden
    })
    await expect(telling()).rejects.toThrow('which answered 401')
    expect((await affiliates()).map(({ name }) => name)).toEqual(['oak'])
  }, 60_000)
})
