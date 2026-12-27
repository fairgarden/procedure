import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildFolder } from '@fairgarden/procedure/lib/built'
import { exportHandbook } from '@fairgarden/procedure/lib/export'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { addChapter } from '@fairgarden/procedure/lib/forms/outline'
import type { BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import type { Site } from '@fairgarden/procedure/lib/site'
import { useDatabase } from './helpers/database'
import { fakeGitHub, REPOSITORY } from './helpers/github'
import { justNow } from './helpers/signing-in'

/** Signing what a site's repository has: the signature goes there too, and what is in force can change while it is on its way. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()

const TENANT = 'garden.example'
const hub = fakeGitHub()
const project = path.join(hub.root, 'apps/monolith')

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

/** The documents a repository has: one rule, in its one chapter. */
const documents = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  handbook.policies = { gates: policy('gates', 'Closing the gates'), hoses: policy('hoses', 'Using the hoses') }
  handbook.affiliations = { licensee: { id: 'licensee', name: 'Licensee' } } as never
  handbook.affiliates = { maple: { id: 'maple', name: 'Maple Garden', affiliations: ['licensee'] } } as never
  handbook.policies['maple-gates'] = { id: 'maple-gates', title: 'Maple Garden: Closing the gates', topic: 'spaces', kind: 'statement', text: 'Maple Garden is bound by Closing the gates.', binds: { who: 'affiliate:maple', to: ['policies/gates'], signings: [] } } as never
  handbook.pnp.chapters = [{ id: 'spaces', title: 'Spaces', procedures: [], policies: ['gates', 'hoses', 'maple-gates'] }]
  return handbook
}

let on: {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  pulls: typeof import('@fairgarden/procedure/lib/pulls')
  repository: typeof import('@fairgarden/procedure/lib/repository')
  documents: typeof import('@fairgarden/procedure/lib/documents')
  people: typeof import('@fairgarden/procedure/lib/people')
}
let site: Site
let minute = 0

/** Another deployment of what is on `main`, opened by somebody. */
const deploy = async () => {
  hub.checkOut()
  await buildFolder(project)
  minute += 1
  writeFileSync(path.join(project, '.handbook/deployed.json'), JSON.stringify({ at: new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString() }))
  vi.resetModules()
  vi.spyOn(process, 'cwd').mockReturnValue(project)
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    pulls: await import('@fairgarden/procedure/lib/pulls'),
    repository: await import('@fairgarden/procedure/lib/repository'),
    documents: await import('@fairgarden/procedure/lib/documents'),
    people: await import('@fairgarden/procedure/lib/people'),
  }
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT, 'x-forwarded-proto': 'https' }))!
  await on.repository.bringRepository(TENANT)
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL', 'VERCEL_ENV', 'FG_MIGRATE', 'VERCEL_GIT_COMMIT_SHA', 'VERCEL_GIT_PROVIDER']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_GITHUB_APP_ID', '4242')
  vi.stubEnv('FG_PROCEDURE_GITHUB_APP_KEY', hub.key.replaceAll('\n', '\\n'))
  vi.stubEnv('FG_PROCEDURE_GITHUB_REPOSITORY', REPOSITORY)
  vi.stubEnv('FG_PROCEDURE_GITHUB_API_URL', hub.api)
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    return url.startsWith(hub.api) ? hub.answer(new Request(url, init)) : real(input, init)
  })
  mkdirSync(project, { recursive: true })
  writeFileSync(path.join(hub.root, '.gitignore'), '.handbook\n')
  writeFileSync(path.join(project, 'package.json'), '{}\n')
  exportHandbook(documents(), path.join(hub.root, 'policies'))
  hub.commitAll('The documents')
  await deploy()
  await on.people.rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
}, 60_000)
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(hub.root, { recursive: true, force: true })
})

const start = async (title: string, change: (handbook: Handbook) => void) => {
  const { id } = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, id, 'ana', change)
  return id
}
const tend = () => on.pulls.tendPulls(site, new Date())
const AGREEMENT = 'maple-gates'
/** Sign the agreement for this organization, as it is in force. */
const signIt = async (name: string) => {
  const { sign } = await import('@fairgarden/procedure/lib/signatures')
  const { agreedDigest } = await import('@fairgarden/procedure/lib/handbook/agreed')
  const { handbook } = await on.documents.inForce(TENANT)
  await sign(site, { [AGREEMENT]: agreedDigest(handbook, handbook.policies[AGREEMENT] as BindingPolicy) }, 'ana', { name })
  const [draft] = await on.drafts.draftsOf(TENANT, ['approved'])
  return draft.id
}
const isOnMain = (name: string) => [...hub.files('main', 'policies').values()].some((text) => text.includes(name))

describe('a signature on what the repository has', () => {
  it('gets there, whatever else is put in force while it is on its way', async () => {
    const id = await signIt('Ana Ortiz')
    const other = await start('Sheds', (handbook) => {
      handbook.policies.sheds = policy('sheds', 'Using the sheds')
      addChapter(handbook, 'Sheds').policies.push('sheds')
    })
    expect(await on.drafts.promote(TENANT, other, 'ana')).toBeDefined()
    await tend()
    expect((await on.pulls.pullOf(TENANT, id))?.mergedAt).toBeTruthy()
    expect(isOnMain('Ana Ortiz')).toBe(true)

    await deploy()
    const { handbook } = await on.documents.inForce(TENANT)
    expect(handbook.policies).toMatchObject({ [AGREEMENT]: { binds: { signings: [{ us: { name: 'Ana Ortiz' } }] } }, sheds: { title: 'Using the sheds' } })
    expect((await on.drafts.findDraft(TENANT, id))?.state).toBe('adopted')
  }, 60_000)

  it('comes to nothing where what was signed says something else by then, and it can be signed as it is now', async () => {
    // The members put other words in force from the repository, before this one is asked for there.
    const file = [...hub.files('main', 'policies').keys()].find((one) => one.endsWith('/gates.rego'))!
    const before = hub.files('main', 'policies').get(file)!
    hub.checkOut()
    writeFileSync(path.join(hub.root, 'policies', file), before.replaceAll('they asked', 'they asked twice'))
    hub.commitAll('Ask twice')
    await deploy()
    const id = await signIt('Bo Lee')
    hub.checkOut()
    writeFileSync(path.join(hub.root, 'policies', file), before.replaceAll('they asked', 'they asked three times'))
    hub.commitAll('Ask three times')
    await deploy()
    await tend()
    expect(isOnMain('Bo Lee')).toBe(false)
    expect((await on.drafts.findDraft(TENANT, id))?.state).toBe('closed')

    const again = await signIt('Bo Lee')
    await tend()
    expect((await on.pulls.pullOf(TENANT, again))?.mergedAt).toBeTruthy()
    expect(isOnMain('Bo Lee')).toBe(true)
  }, 60_000)

  it('is a draft like any other once an officer takes it back and writes something in it', async () => {
    // It says something else again, so it is there to be signed.
    const file = [...hub.files('main', 'policies').keys()].find((one) => one.endsWith('/gates.rego'))!
    hub.checkOut()
    writeFileSync(path.join(hub.root, 'policies', file), hub.files('main', 'policies').get(file)!.replaceAll('they asked three times', 'they asked four times'))
    hub.commitAll('Ask four times')
    await deploy()
    const id = await signIt('Cy Park')
    await on.drafts.setState(TENANT, id, 'ana', 'open')
    expect((await on.drafts.findDraft(TENANT, id))?.kind).toBe('signatures')
    await on.drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      handbook.policies.benches = policy('benches', 'Using the benches')
      addChapter(handbook, 'Benches').policies.push('benches')
    })
    const draft = (await on.drafts.findDraft(TENANT, id))!
    expect(draft.kind).toBeNull()
    const other = await start('Taps', (handbook) => {
      handbook.policies.taps = policy('taps', 'Using the taps')
      addChapter(handbook, 'Taps').policies.push('taps')
    })
    await on.drafts.promote(TENANT, other, 'ana')
    // What was written is still there on top of what was adopted since.
    expect((await on.drafts.onWhatIsInForce(draft)).merged.policies).toMatchObject({ benches: { title: 'Using the benches' }, taps: { title: 'Using the taps' } })
  }, 60_000)
})
