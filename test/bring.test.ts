import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildFolder } from '../lib/built.ts'
import { exportHandbook } from '../lib/export.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { addChapter } from '../lib/forms/outline.ts'
import type { Site } from '../lib/site.ts'
import { useDatabase } from './helpers/database.ts'
import { justNow } from './helpers/signing-in'

/** A site with documents in its repository, opened after each deployment: against a real Postgres, the real compiler, and storage. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()

let root: string
let project: string
let minute = 0

beforeAll(() => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
})
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-bring-'))
  project = path.join(root, 'apps/monolith')
  mkdirSync(project, { recursive: true })
  vi.stubEnv('VERCEL_ENV', '')
  vi.stubEnv('FG_MIGRATE', '')
})
afterAll(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const policy = (id: string, title: string): PermissionPolicy => ({
  id,
  title,
  topic: 'spaces',
  kind: 'permission',
  subject: 'A member',
  action: 'do it',
  facts: [{ id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' }],
  requirements: [{ id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } }],
  examples: [
    { id: 'yes', title: 'Asked', facts: { asked: true }, expect: { allow: true } },
    { id: 'no', title: 'Did not ask', facts: { asked: false }, expect: { allow: false, because: ['asked'] } },
  ],
})

const garden = (titles: Record<string, string> = { gates: 'Closing the gates' }): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  handbook.policies = Object.fromEntries(Object.entries(titles).map(([id, title]) => [id, policy(id, title)]))
  handbook.pnp.chapters = [{ id: 'spaces', title: 'Spaces', procedures: [], policies: Object.keys(titles) }]
  return handbook
}

/** Another deployment, and a process of it: what it was built with, and nothing remembered from the last. */
const deploy = async (documents: Handbook | null, { at }: { at?: string } = {}) => {
  rmSync(path.join(root, 'policies'), { recursive: true, force: true })
  if (documents) exportHandbook(documents, path.join(root, 'policies'))
  await buildFolder(project)
  return deployed(at)
}

/** What was built last, deployed: as `fg-dist migrate --build` says it once turbo has built it, or given it back. */
const deployed = (at?: string) => {
  minute += 1
  writeFileSync(path.join(project, '.handbook/deployed.json'), JSON.stringify({ at: at ?? new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString() }))
  return start()
}

const start = async () => {
  vi.resetModules()
  vi.spyOn(process, 'cwd').mockReturnValue(project)
  const modules = {
    repository: await import('../lib/repository.ts'),
    drafts: await import('../lib/drafts.ts'),
    documents: await import('../lib/documents.ts'),
    decisions: await import('../lib/decisions.ts'),
    people: await import('../lib/people.ts'),
  }
  return {
    ...modules,
    signIn: (tenant: string) => modules.people.rememberSignIn(tenant, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] }),
  }
}

/** Adopt something here, as whoever is developing would. */
const adoptHere = async (on: Awaited<ReturnType<typeof start>>, tenant: string, change: (handbook: Handbook) => void) => {
  await on.signIn(tenant)
  const draft = await on.drafts.createDraft(tenant, 'ana', { title: 'Something of our own' })
  await on.drafts.editDraft(tenant, draft.id, 'ana', change)
  vi.stubEnv('NODE_ENV', 'development')
  try {
    await on.drafts.promote(tenant, draft.id, 'ana')
  } finally {
    vi.stubEnv('NODE_ENV', 'test')
  }
}

const hoses = (handbook: Handbook) => {
  handbook.policies.hoses = policy('hoses', 'Using the hoses')
  addChapter(handbook, 'Water').policies.push('hoses')
}

describe('the documents a deployment brings', () => {
  it('are in force the first time anybody opens the site, compiled as they were built, and once', async () => {
    const tenant = 'first.example'
    const on = await deploy(garden())
    expect(await Promise.all([on.repository.bringRepository(tenant), on.repository.bringRepository(tenant)])).toEqual([true, true])
    const { adoption, handbook } = await on.documents.inForce(tenant)
    expect(adoption).toMatchObject({ number: 1, adoptedBy: on.repository.BY_REPOSITORY })
    expect(Object.keys(handbook.policies)).toEqual(['gates'])
    expect(await on.decisions.ask(tenant, { policy: 'gates', facts: { asked: false } })).toMatchObject({ answer: { allow: false }, version: 1 })
    // It was nobody's draft.
    expect(await on.drafts.draftsOf(tenant, ['open', 'review', 'adopted'])).toEqual([])

    // The same documents again, in another deployment, are no new version.
    const next = await deploy(garden())
    await next.repository.bringRepository(tenant)
    expect((await next.documents.inForce(tenant)).adoption?.number).toBe(1)
  })

  it('are changed by the next, with what was adopted here still in force beside them', async () => {
    const tenant = 'beside.example'
    const on = await deploy(garden())
    await on.repository.bringRepository(tenant)
    await adoptHere(on, tenant, hoses)
    expect((await on.documents.inForce(tenant)).adoption?.number).toBe(2)
    expect(await on.decisions.ask(tenant, { policy: 'hoses', facts: { asked: true } })).toMatchObject({ answer: { allow: true } })

    const next = await deploy(garden({ gates: 'The gates at night', dogs: 'Bringing a dog' }))
    await next.repository.bringRepository(tenant)
    const { adoption, handbook } = await next.documents.inForce(tenant)
    expect(adoption?.number).toBe(3)
    expect(Object.fromEntries(Object.values(handbook.policies).map(({ id, title }) => [id, title]))).toEqual({ gates: 'The gates at night', dogs: 'Bringing a dog', hoses: 'Using the hoses' })
    // One compiled policy has both.
    for (const id of ['dogs', 'hoses']) expect(await next.decisions.ask(tenant, { policy: id, facts: { asked: true } })).toMatchObject({ answer: { allow: true }, version: 3 })
  })

  it('cannot be changed here, in a draft or by one from before', async () => {
    const tenant = 'fixed.example'
    const on = await deploy(garden())
    await on.repository.bringRepository(tenant)
    await on.signIn(tenant)
    const draft = await on.drafts.createDraft(tenant, 'ana', { title: 'The gates' })
    const change = (run: (handbook: Handbook) => void) => on.drafts.editDraft(tenant, draft.id, 'ana', run)
    const refused = expect.objectContaining({ name: 'DraftError', code: 'in_repository' })
    await expect(change((handbook) => void (handbook.policies.gates.title = 'Open all night'))).rejects.toEqual(refused)
    await expect(change((handbook) => void delete handbook.policies.gates)).rejects.toEqual(refused)
    await expect(change((handbook) => void handbook.pnp.chapters[0].policies.push('hoses'))).rejects.toEqual(refused)
    await expect(change((handbook) => void (handbook.organization.name = 'Another garden'))).rejects.toEqual(refused)
    await change(hoses)

    // A draft that is under way when the next deployment comes has nothing to settle.
    await on.drafts.saveVersion(tenant, draft.id, 'ana', { message: 'Hoses' })
    const next = await deploy(garden({ gates: 'The gates at night' }))
    await next.repository.bringRepository(tenant)
    await next.drafts.catchUp(tenant, draft.id, 'ana', {})
    const written = await next.drafts.draftHandbook((await next.drafts.findDraft(tenant, draft.id))!)
    expect(written.policies.gates.title).toBe('The gates at night')
    expect(written.policies.hoses).toBeDefined()
  })

  it('are in force alone where what was adopted here no longer fits, and that is in a draft', async () => {
    const tenant = 'apart.example'
    const on = await deploy(garden({ gates: 'Closing the gates', dogs: 'Bringing a dog' }))
    await on.repository.bringRepository(tenant)
    await adoptHere(on, tenant, (handbook) => {
      hoses(handbook)
      handbook.procedures.walk = { id: 'walk', title: 'Walking a dog', steps: [{ id: 'ask', actor: 'A member', action: 'asks', policies: [{ policy: 'dogs', otherwise: 'Go home.' }] }] }
      handbook.pnp.chapters.at(-1)!.procedures.push('walk')
    })
    const next = await deploy(garden())
    await next.repository.bringRepository(tenant)
    const { adoption, handbook } = await next.documents.inForce(tenant)
    expect(adoption?.number).toBe(3)
    expect(Object.keys(handbook.policies)).toEqual(['gates'])
    const [draft] = await next.drafts.draftsOf(tenant)
    expect(draft).toMatchObject({ state: 'open', author: next.repository.BY_REPOSITORY })
    const apart = await next.drafts.draftHandbook(draft)
    expect(Object.keys(apart.policies).sort()).toEqual(['gates', 'hoses'])
    expect(apart.procedures.walk).toBeDefined()
  })

  it('stay as a later deployment brought them, when an earlier one is still up', async () => {
    const tenant = 'order.example'
    const [earlier, later] = ['2027-01-01T00:00:00.000Z', '2027-01-02T00:00:00.000Z']
    await (await deploy(garden({ gates: 'Second' }), { at: later })).repository.bringRepository(tenant)
    const on = await deploy(garden({ gates: 'First' }), { at: earlier })
    await on.repository.bringRepository(tenant)
    expect((await on.documents.inForce(tenant)).handbook.policies.gates.title).toBe('Second')
  })

  it('are not brought by a preview, which shares its database, unless it says it has one of its own', async () => {
    const tenant = 'preview.example'
    vi.stubEnv('VERCEL_ENV', 'preview')
    const on = await deploy(garden())
    await on.repository.bringRepository(tenant)
    expect((await on.documents.inForce(tenant)).adoption).toBeUndefined()
    vi.stubEnv('FG_MIGRATE', 'build')
    await on.repository.bringRepository(tenant)
    expect((await on.documents.inForce(tenant)).adoption?.number).toBe(1)
  })

  it('are the site’s own from then on, once a deployment brings none', async () => {
    const tenant = 'gone.example'
    const on = await deploy(garden())
    await on.repository.bringRepository(tenant)
    const next = await deploy(null)
    await next.repository.bringRepository(tenant)
    const { adoption, handbook } = await next.documents.inForce(tenant)
    expect(adoption?.number).toBe(2)
    expect(handbook.repository).toBeUndefined()
    await next.signIn(tenant)
    const draft = await next.drafts.createDraft(tenant, 'ana', { title: 'The gates' })
    await next.drafts.editDraft(tenant, draft.id, 'ana', (written) => void (written.policies.gates.title = 'Open all night'))
    expect(await next.decisions.ask(tenant, { policy: 'gates', facts: { asked: true } })).toMatchObject({ answer: { allow: true } })
  })

  it('are not taken back by a deployment from before the last that brought the same', async () => {
    const tenant = 'late.example'
    const [monday, tuesday, wednesday] = ['2026-12-07', '2026-12-08', '2026-12-09'].map((day) => `${day}T09:00:00.000Z`)
    const open = async (documents: Handbook | null, at: string) => {
      const on = await deploy(documents, { at })
      await on.repository.bringRepository(tenant)
      return Object.values((await on.documents.inForce(tenant)).handbook.policies).map(({ title }) => title)
    }
    expect(await open(garden(), monday)).toEqual(['Closing the gates'])
    // Changed on Tuesday, and put back on Wednesday, before anybody had opened Tuesday's.
    expect(await open(garden(), wednesday)).toEqual(['Closing the gates'])
    expect(await open(garden({ gates: 'Open all night' }), tuesday)).toEqual(['Closing the gates'])
    // Nor by one from before there were none.
    expect(await open(null, '2026-12-10T09:00:00.000Z')).toEqual(['Closing the gates'])
    expect(await open(garden({ gates: 'Open all night' }), tuesday)).toEqual(['Closing the gates'])
    expect(await open(garden({ gates: 'Open all night' }), '2026-12-11T09:00:00.000Z')).toEqual(['Open all night'])
  }, 60_000)

  it('are put back by a deployment of a build from before the change, which a cache gave back', async () => {
    const tenant = 'cached.example'
    const titleOf = async (on: Awaited<ReturnType<typeof start>>) => {
      await on.repository.bringRepository(tenant)
      return (await on.documents.inForce(tenant)).handbook.policies.gates.title
    }
    const [built, kept] = [path.join(project, '.handbook'), path.join(root, 'cached')]
    expect(await titleOf(await deploy(garden()))).toBe('Closing the gates')
    cpSync(built, kept, { recursive: true })
    expect(await titleOf(await deploy(garden({ gates: 'Open all night' })))).toBe('Open all night')
    rmSync(built, { recursive: true })
    cpSync(kept, built, { recursive: true })
    expect(await titleOf(await deployed())).toBe('Closing the gates')
  })

  it('come with those of the organization they follow, which are read apart and never put in force here', async () => {
    const [trust, own] = [path.join(root, 'parents/trust/policies'), path.join(root, 'policies')]
    const parent = garden({ keys: 'Having a key' })
    parent.organization = { ...parent.organization, name: 'Maple Land Trust', namespace: 'maple' }
    const child = garden()
    child.organization.namespace = 'maple-street'
    child.origins.maple = { id: 'maple', name: 'Maple Land Trust', kind: 'parent', folder: '../parents/trust/policies' }
    parent.checklist = {
      local: [
        { id: 'who-has-keys', title: 'Who has keys', place: 'pnp', policy: 'keys' },
        { id: 'your-committees', title: 'Your garden’s committees', place: 'pnp', committees: [{ name: 'Compost Committee', purpose: 'Turns the compost.', handles: [] }] },
      ],
    }
    exportHandbook(parent, trust)
    exportHandbook(child, own)
    await buildFolder(project)
    const on = await start()
    const { organizations } = await (await import('@fairgarden/procedure/lib/parents')).followedBy({ tenant: 'child.example', url: 'https://child.example' } as Site)
    expect(organizations).toMatchObject([{ id: 'maple', name: 'Maple Land Trust' }])
    expect(await on.decisions.askFollowed('child.example', { handbook: organizations[0].handbook, bundle: organizations[0].bundle! }, { policy: 'keys', facts: { asked: true }, read: async () => undefined })).toMatchObject({ answer: { allow: true } })
    await on.repository.bringRepository('child.example')
    const { handbook } = await on.documents.inForce('child.example')
    expect(Object.keys(handbook.policies)).toEqual(['gates'])
    // What the parent asks is on the checklist, and is nowhere in what is in force.
    const { checklistOf, copyTheirs, itemIn } = await import('@fairgarden/procedure/lib/handbook/checklist')
    const site = { tenant: 'child.example', url: 'https://child.example' } as Site
    const asked = await (await import('@fairgarden/procedure/lib/kept')).asTheyAre(site, handbook)
    expect(checklistOf(asked).slice(0, 2)).toMatchObject([
      { id: 'who-has-keys', from: { id: 'maple', name: 'Maple Land Trust' } },
      { id: 'your-committees', title: 'Your garden’s committees', form: { questions: [{ options: [{ label: 'Compost Committee' }] }, {}] } },
    ])
    expect(handbook.origins.maple.asks).toBeUndefined()
    const mine = structuredClone(handbook)
    copyTheirs(mine, itemIn(asked, 'who-has-keys')!, organizations[0].handbook)
    expect(mine.policies['having-a-key']).toMatchObject({ title: 'Having a key', covers: 'who-has-keys' })
  })
})
