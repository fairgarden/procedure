import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildFolder } from '../lib/built.ts'
import { exportHandbook } from '../lib/export.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { addChapter } from '../lib/forms/outline.ts'
import type { Site } from '../lib/site.ts'
import { useDatabase } from './helpers/database.ts'
import { fakeGitHub, REPOSITORY } from './helpers/github.ts'
import { meetingsOf } from './helpers/meetings'
import { justNow } from './helpers/signing-in'

/** What a site's repository has, changed from the site: against a real Postgres, the real compiler, and a git repository that answers as GitHub does. */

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
  // The database would name the shorter first.
  facts: [
    { id: 'asked', type: 'yes-no', label: 'they asked', negative: 'they did not ask' },
    { id: 'dry', type: 'yes-no', label: 'it is dry', negative: 'it is wet' },
  ],
  requirements: [
    { id: 'asked', condition: { match: 'all', tests: [{ fact: 'asked', is: true }] } },
    { id: 'dry', condition: { match: 'all', tests: [{ fact: 'dry', is: true }] } },
  ],
  examples: [
    { id: 'yes', title: 'Asked', facts: { asked: true, dry: true }, expect: { allow: true } },
    { id: 'no', title: 'Did not ask', facts: { asked: false, dry: true }, expect: { allow: false, because: ['asked'] } },
  ],
})

/** The documents a repository has: one rule, in its one chapter. */
const documents = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  handbook.policies = { gates: policy('gates', 'Closing the gates'), hoses: policy('hoses', 'Using the hoses') }
  handbook.pnp.chapters = [{ id: 'spaces', title: 'Spaces', procedures: [], policies: ['gates', 'hoses'] }]
  return handbook
}

let on: {
  drafts: typeof import('../lib/drafts.ts')
  pulls: typeof import('../lib/pulls.ts')
  repository: typeof import('../lib/repository.ts')
  documents: typeof import('../lib/documents.ts')
  people: typeof import('../lib/people.ts')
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
    drafts: await import('../lib/drafts.ts'),
    pulls: await import('../lib/pulls.ts'),
    repository: await import('../lib/repository.ts'),
    documents: await import('../lib/documents.ts'),
    people: await import('../lib/people.ts'),
  }
  const { resolveSite } = await import('../lib/site.ts')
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

const draftOf = async (id: string) => (await on.drafts.findDraft(TENANT, id))!
const pullOf = async (id: string) => (await on.pulls.pullOf(TENANT, id))!
const start = async (title: string, change: (handbook: Handbook) => void) => {
  const { id } = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, id, 'ana', change)
  return id
}
const tend = () => on.pulls.tendPulls(site, new Date())
const renaming = (id: 'gates' | 'hoses', title: string) => (handbook: Handbook) => void (handbook.policies[id].title = title)
const branchOf = (id: string) => `procedure/${id}`
const RULE = (id: string) => [...hub.files('main', 'policies').keys()].find((file) => file.endsWith(`/${id}.rego`))!
const inBranch = (id: string, file: string) => hub.show(branchOf(id), `policies/${file}`)
const history = (ref: string) => hub.git(['log', '--format=%s', `main..${ref}`]).split('\n').filter(Boolean)

describe('a draft that changes what the repository has', () => {
  let id: string

  it('is a branch there as it is written, and a pull request that is a draft', async () => {
    id = await start('Locking the gates', renaming('gates', 'Locking the gates'))
    await tend()
    const pull = await pullOf(id)
    expect(pull).toMatchObject({ number: 1, draftThere: true, problem: null })
    expect(hub.pulls.get(1)).toMatchObject({ title: 'Locking the gates', draft: true, state: 'open', base: 'main', head: branchOf(id) })
    expect(hub.pulls.get(1)!.body).toContain('- Changed: Locking the gates')
    // Nobody's name goes there.
    expect(hub.pulls.get(1)!.body).not.toContain('Ana')
    expect(inBranch(id, RULE('gates'))).toContain('Locking the gates')
    // Only the files of that rule, and of the chapter that names it.
    expect(hub.git(['diff', '--name-only', 'main', branchOf(id)]).split('\n').filter(Boolean)).toEqual([
      'policies/executive/spaces/gates/comments.md',
      'policies/executive/spaces/gates/gates.rego',
      'policies/executive/spaces/gates/gates_test.rego',
      'policies/executive/spaces/gates/page.md',
      'policies/executive/spaces/page.md',
    ])
    // Nothing is asked again of one that nobody has touched.
    const asked = hub.calls.length
    await on.pulls.tendPulls(site)
    expect(hub.calls.slice(asked).filter((call) => !call.startsWith('GET /pulls/'))).toEqual([])
  }, 60_000)

  it('keeps each version somebody saves there, and nothing they only typed', async () => {
    await on.drafts.editDraft(TENANT, id, 'ana', renaming('gates', 'Locking both gates'))
    await tend()
    expect(history(branchOf(id))).toEqual(['Locking the gates'])
    await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Both of them @everyone' })
    await tend()
    expect(history(branchOf(id))).toEqual(['Both of them @\u200Beveryone'])
    await on.drafts.editDraft(TENANT, id, 'ana', renaming('gates', 'Locking each of the gates'))
    await tend()
    await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Said better' })
    await tend()
    expect(history(branchOf(id))).toEqual(['Said better', 'Both of them @\u200Beveryone'])
  }, 60_000)

  it('is ready for review there once it is here, and merged once it is put in force, which it is with the next deployment', async () => {
    await on.drafts.runChecks(TENANT, id, 'ana')
    await on.drafts.askForReview(TENANT, id, 'ana')
    await tend()
    expect(hub.pulls.get(1)).toMatchObject({ draft: false, state: 'open' })
    const before = (await on.documents.inForce(TENANT)).adoption!.number
    // Agreed to: nothing is in force yet, and it is not to be changed any more.
    expect(await on.drafts.promote(TENANT, id, 'ana')).toBeUndefined()
    expect((await draftOf(id)).state).toBe('approved')
    await expect(on.drafts.editDraft(TENANT, id, 'ana', renaming('gates', 'Something else'))).rejects.toMatchObject({ code: 'on_its_way' })

    // The repository has a say as well: it is asked again.
    hub.rules.refuse = 'At least 1 approving review is required by reviewers with write access.'
    await tend()
    expect(await pullOf(id)).toMatchObject({ mergedAt: null, problem: hub.rules.refuse })
    expect(hub.pulls.get(1)!.state).toBe('open')
    delete hub.rules.refuse
    await on.pulls.tendPulls(site)
    expect(await pullOf(id)).toMatchObject({ problem: null, mergedAt: expect.any(Date) })
    expect(hub.git(['log', '-1', '--format=%s', 'main']).trim()).toBe('Locking the gates')
    expect(hub.show(branchOf(id), 'policies')).toBeUndefined()
    expect((await on.documents.inForce(TENANT)).adoption!.number).toBe(before)

    await deploy()
    const now = await on.documents.inForce(TENANT)
    expect(now.adoption).toMatchObject({ number: before + 1, draft: id, adoptedBy: 'ana' })
    expect(now.handbook.policies.gates.title).toBe('Locking each of the gates')
    expect((await draftOf(id)).state).toBe('adopted')
  }, 90_000)
})

describe('what happens on the way', () => {
  const sentOn = async (title: string, change: (handbook: Handbook) => void) => {
    const id = await start(title, change)
    expect(await on.drafts.promote(TENANT, id, 'ana')).toBeUndefined()
    return id
  }
  const theirs = async (id: string) => hub.pulls.get((await pullOf(id)).number!)!

  it('is taken back by an officer until it is merged, and given up along with its branch', async () => {
    hub.rules.refuse = 'Not yet'
    const id = await sentOn('Hoses', renaming('hoses', 'Using a hose'))
    await tend()
    expect((await theirs(id)).draft).toBe(false)
    await on.drafts.setState(TENANT, id, 'ana', 'open')
    await tend()
    expect(await theirs(id)).toMatchObject({ draft: true, state: 'open' })
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await tend()
    expect(await theirs(id)).toMatchObject({ state: 'closed', merged_at: null })
    expect(hub.git(['branch', '--list', branchOf(id)]).trim()).toBe('')
    expect((await pullOf(id)).closedAt).toBeInstanceOf(Date)
    delete hub.rules.refuse
  }, 60_000)

  it('is never merged once it has been taken back, however long the repository was asked for', async () => {
    hub.rules.refuse = 'Not yet'
    const id = await sentOn('Hoses, or not', renaming('hoses', 'Using no hoses'))
    const asked = hub.calls.length
    const tending = tend()
    while (!hub.calls.slice(asked).some((call) => call.endsWith('/merge'))) await new Promise((resolve) => setTimeout(resolve, 5))
    await on.drafts.setState(TENANT, id, 'ana', 'open')
    delete hub.rules.refuse
    await tending
    expect(await theirs(id)).toMatchObject({ state: 'open', merged_at: null, draft: true })
    expect((await pullOf(id)).problem).toBeNull()
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await tend()
  }, 60_000)

  it('comes back to whoever wrote it where it is closed there, and is asked for again once they have changed it', async () => {
    hub.rules.refuse = 'Not yet'
    const id = await sentOn('Hoses again', renaming('hoses', 'Using the garden hoses'))
    await tend()
    const first = await theirs(id)
    first.state = 'closed'
    await on.pulls.tendPulls(site)
    expect((await draftOf(id)).state).toBe('open')
    await on.pulls.tendPulls(site)
    expect([...hub.pulls.values()].filter(({ head, state }) => head === branchOf(id) && state === 'open')).toEqual([])
    delete hub.rules.refuse

    await new Promise((resolve) => setTimeout(resolve, 20))
    await on.drafts.editDraft(TENANT, id, 'ana', renaming('hoses', 'Using the hoses at the back'))
    await tend()
    expect(await theirs(id)).toMatchObject({ state: 'open', draft: true })
    expect((await theirs(id)).number).toBeGreaterThan(first.number)
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await tend()
  }, 60_000)

  it('takes in what somebody changes on the branch itself, which is then theirs to agree to too', async () => {
    const id = await start('Hoses, together', renaming('hoses', 'Using any hose'))
    await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Any hose' })
    await tend()
    const commit = hub.changeThere(branchOf(id), `policies/${RULE('gates')}`, (text) => text.replaceAll('Locking each of the gates', 'Locking every gate'))
    await on.drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.policies.hoses.title = 'Using any of the hoses'))
    await tend()
    const { policies } = await on.drafts.draftHandbook(await draftOf(id))
    expect([policies.gates.title, policies.hoses.title]).toEqual(['Locking every gate', 'Using any of the hoses'])
    await on.pulls.tendPulls(site)
    expect(hub.git(['merge-base', '--is-ancestor', commit, branchOf(id)])).toBe('')
    expect(inBranch(id, RULE('gates'))).toContain('Locking every gate')
    expect(inBranch(id, RULE('hoses'))).toContain('Using any of the hoses')

    // Nor is it merged with what was agreed to before it.
    hub.rules.refuse = 'Not yet'
    expect(await on.drafts.promote(TENANT, id, 'ana')).toBeUndefined()
    await tend()
    hub.changeThere(branchOf(id), `policies/${RULE('gates')}`, (text) => text.replaceAll('Locking every gate', 'Locking no gate'))
    delete hub.rules.refuse
    await on.pulls.tendPulls(site)
    expect(await draftOf(id)).toMatchObject({ state: 'open', approvedBy: null })
    expect((await theirs(id)).state).toBe('open')
    expect((await on.drafts.draftHandbook(await draftOf(id))).policies.gates.title).toBe('Locking no gate')
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await tend()
  }, 60_000)

  it('is in force where somebody merges it there, as that draft', async () => {
    const id = await start('Hoses, merged there', renaming('hoses', 'Using the hoses in summer'))
    await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'In summer' })
    await tend()
    hub.mergeIt((await pullOf(id)).number!)
    await deploy()
    const { adoption, handbook } = await on.documents.inForce(TENANT)
    expect(adoption).toMatchObject({ draft: id, adoptedBy: 'repository' })
    expect(handbook.policies.hoses.title).toBe('Using the hoses in summer')
    expect((await draftOf(id)).state).toBe('adopted')
  }, 60_000)

  it('waits while nobody can be reached there, and says so', async () => {
    hub.rules.down = true
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const id = await start('Hoses, later', renaming('hoses', 'Using hoses with care'))
    await tend()
    expect(await pullOf(id)).toMatchObject({ number: null, problem: 'Service unavailable' })
    hub.rules.down = false
    errors.mockRestore()
    await on.pulls.tendPulls(site)
    expect(await pullOf(id)).toMatchObject({ number: expect.any(Number), problem: null })
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await tend()
  }, 60_000)

  it('is a pull request once it is sent, where the repository has no drafts of them', async () => {
    hub.rules.noDrafts = true
    const id = await start('Hoses, plainly', renaming('hoses', 'Using hoses'))
    await tend()
    expect(await pullOf(id)).toMatchObject({ number: null, problem: null })
    expect(inBranch(id, RULE('hoses'))).toContain('Using hoses')
    await on.drafts.promote(TENANT, id, 'ana')
    await tend()
    expect((await pullOf(id)).mergedAt).toBeInstanceOf(Date)
    hub.rules.noDrafts = false
    await deploy()
    expect((await draftOf(id)).state).toBe('adopted')
  }, 60_000)

  it('goes by what the repository says by then, where that has changed something else meanwhile', async () => {
    const id = await start('Hoses, last', renaming('hoses', 'Using the hoses last'))
    await tend()
    const other = await sentOn('Gates, first', renaming('gates', 'Closing the gates first'))
    await tend()
    await deploy()
    expect((await on.documents.inForce(TENANT)).handbook.policies.gates.title).toBe('Closing the gates first')
    // It is brought up to date here by itself where the two do not meet, and the branch with it.
    await on.pulls.tendPulls(site)
    expect(inBranch(id, RULE('gates'))).toContain('Closing the gates first')
    expect(inBranch(id, RULE('hoses'))).toContain('Using the hoses last')
    expect((await draftOf(other)).state).toBe('adopted')
    await on.drafts.promote(TENANT, id, 'ana')
    await tend()
    await deploy()
    const { handbook, adoption } = await on.documents.inForce(TENANT)
    expect(adoption!.draft).toBe(id)
    expect([handbook.policies.gates.title, handbook.policies.hoses.title]).toEqual(['Closing the gates first', 'Using the hoses last'])
  }, 90_000)
})

describe('that anybody can read it', () => {
  it('is as the site was built, wherever the documents are read, and is not kept with them', async () => {
    const file = path.join(project, '.handbook/documents.json')
    const built = JSON.parse(readFileSync(file, 'utf8'))
    expect((await on.documents.inForce(TENANT)).handbook.repository!.public).toBeUndefined()
    writeFileSync(file, JSON.stringify({ ...built, organizations: built.organizations.map((one: object) => ({ ...one, public: true })) }))
    vi.resetModules()
    const documents = await import('../lib/documents.ts')
    const { asKept } = await import('../lib/handbook/repository.ts')
    const { handbook, adoption } = await documents.inForce(TENANT)
    expect(handbook.repository).toMatchObject({ public: true, changeable: true })
    expect(asKept(handbook).repository).not.toHaveProperty('public')
    // Nor does it make another version.
    const repository = await import('../lib/repository.ts')
    await repository.bringRepository(TENANT)
    expect((await documents.inForce(TENANT)).adoption!.number).toBe(adoption!.number)
    writeFileSync(file, JSON.stringify(built))
    vi.resetModules()
  }, 60_000)
})

describe('what does not go there', () => {
  const adding = (id: string, title: string) => (handbook: Handbook) => {
    handbook.policies[id] = policy(id, title)
    addChapter(handbook, title).policies.push(id)
  }

  it('is what is only this site’s, which is in force at once, as ever', async () => {
    const id = await start('Benches', adding('benches', 'Using the benches'))
    await tend()
    expect(await on.pulls.pullOf(TENANT, id)).toBeUndefined()
    expect(await on.drafts.promote(TENANT, id, 'ana')).toMatchObject({ draft: id })
    // And stays here, beside what a draft of the repository's changes.
    const both = await start('Both', renaming('gates', 'Closing them'))
    await tend()
    expect([...hub.files(branchOf(both), 'policies').values()].join('')).not.toContain('Using the benches')
    await on.drafts.promote(TENANT, both, 'ana')
    await tend()
    await deploy()
    const { handbook } = await on.documents.inForce(TENANT)
    expect([handbook.policies.gates.title, handbook.policies.benches.title]).toEqual(['Closing them', 'Using the benches'])
    expect((await draftOf(both)).state).toBe('adopted')
  }, 90_000)

  it('is nothing that was adopted here and what goes there takes, until an officer says that it may be there too', async () => {
    // The benches are only this site's, from before.
    const id = await start('Closing up', (handbook) => {
      handbook.procedures.closing = { id: 'closing', title: 'Closing up', steps: [{ id: 'benches', actor: 'A member', action: 'folds the benches', policies: [{ policy: 'benches' }] }] }
      handbook.pnp.chapters[0].procedures.push('closing')
    })
    const branches = () => hub.git(['branch', '--list', branchOf(id)]).trim()
    await tend()
    const { needs, number } = await pullOf(id)
    expect(needs).toEqual([{ key: 'policies/benches', title: 'Using the benches' }, { key: 'chapters/using-the-benches', title: 'Using the benches' }])
    expect([number, branches()]).toEqual([null, ''])
    // Agreed to here, it waits for that all the same.
    expect(await on.drafts.promote(TENANT, id, 'ana')).toBeUndefined()
    await tend()
    expect([(await draftOf(id)).state, (await pullOf(id)).number, branches()]).toEqual(['approved', null, ''])

    await on.people.rememberSignIn(TENANT, { sub: 'ben', email: 'ben@example.com', ...justNow(), name: 'Ben', member: true, roles: [] })
    const keys = needs!.map(({ key }) => key)
    await expect(on.drafts.sendAlso(TENANT, id, 'ben', keys)).rejects.toMatchObject({ code: 'not_allowed' })
    // Of those that were shown, and no others.
    await on.drafts.sendAlso(TENANT, id, 'ana', [keys[0], 'policies/something-else'])
    await tend()
    expect((await pullOf(id)).needs).toEqual([needs![1]])
    expect((await pullOf(id)).also).toEqual([keys[0]])
    expect(branches()).toBe('')
    await on.drafts.sendAlso(TENANT, id, 'ana', keys)
    await tend()
    expect((await pullOf(id)).mergedAt).toBeInstanceOf(Date)
    expect((await pullOf(id)).needs).toBeNull()
    expect([...hub.files('main', 'policies').values()].join('')).toContain('Using the benches')
    await deploy()
    const { handbook } = await on.documents.inForce(TENANT)
    expect(Object.keys(handbook.procedures)).toEqual(['closing'])
    expect(handbook.pnp.chapters.filter(({ policies }) => policies.includes('benches'))).toHaveLength(1)
  }, 90_000)

  it('is anything at all from a preview, or without an app: the repository’s are only read then', async () => {
    const asked = hub.calls.length
    for (const [name, value] of [['VERCEL_ENV', 'preview'], ['FG_PROCEDURE_GITHUB_APP_ID', '']]) {
      const before = process.env[name]
      vi.stubEnv(name, value)
      const { id } = await on.drafts.createDraft(TENANT, 'ana', { title: 'Nothing of theirs' })
      const { isFixed } = await import('../lib/handbook/repository.ts')
      expect(isFixed(await on.drafts.draftHandbook(await draftOf(id)), { kind: 'policies', id: 'gates' })).toBe(true)
      await tend()
      vi.stubEnv(name, before ?? '')
    }
    expect(hub.calls.length).toBe(asked)
  }, 60_000)
})

describe('what a meeting decided for a later day, and the documents said already', () => {
  const { ask, minutes, there } = meetingsOf(TENANT)
  /** Changed by somebody in the repository itself, and brought with the next site. */
  const quietThere = async (value: number) => {
    hub.checkOut()
    const { handbook } = await on.documents.inForce(TENANT)
    handbook.policies['quiet-hours'] = { id: 'quiet-hours', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours} each night.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value, unit: 'hours' }] }
    const [chapter] = handbook.pnp.chapters
    if (!chapter.policies.includes('quiet-hours')) chapter.policies.push('quiet-hours')
    exportHandbook(handbook, path.join(hub.root, 'policies'))
    hub.commitAll(`Quiet for ${value}`)
    await deploy()
    expect((await on.documents.inForce(TENANT)).handbook.policies['quiet-hours']).toMatchObject({ terms: [{ value }] })
  }

  it('has its draft with the site that brings something else', async () => {
    const answering = globalThis.fetch
    there({ storage: false })
    vi.stubGlobal('fetch', ((before) => (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input)
      return url.startsWith(hub.api) ? answering(input, init) : before(input, init)
    })(globalThis.fetch))
    await quietThere(8)
    const spec = {
      uid: 'winter',
      revision: 1,
      body: 'membership',
      heldOn: '2026-12-01',
      motion: { title: 'Quiet for 8 in winter', text: 'That it be quiet for 8 hours each night in winter.' },
      minutes,
      vote: { method: 'counted', adopted: true, present: 12, entitled: 20, inFavor: 9, against: 2, abstained: 1 },
      applies: { kind: 'setting', setting: 'quiet-hours/hours', value: 8 },
      effectiveOn: '2099-03-01',
    }
    const { status } = (await ask('decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })).body
    expect(status).toMatchObject({ state: 'waiting', missing: ['The documents say this already. It is looked at again on March 1, 2099.'] })
    expect(status).not.toHaveProperty('draft')

    await quietThere(12)
    // Begun with the site, and before anybody asked.
    const [draft] = (await on.drafts.draftsOf(TENANT)).filter(({ title }) => title === spec.motion.title)
    expect(draft).toMatchObject({ author: 'service:meetings', state: 'review', effectiveOn: '2099-03-01' })
    expect((await on.drafts.progressOf(draft)).merged.policies['quiet-hours']).toMatchObject({ terms: [{ value: 8 }] })
    expect((await ask('decisions/winter')).body.status).toMatchObject({ state: 'waiting', missing: expect.arrayContaining(['It takes effect on March 1, 2099.']), draft: { name: draft.id } })
    vi.stubGlobal('fetch', answering)
  }, 90_000)
})

describe('a parent’s moment', () => {
  it('is moved in the repository, by whoever has looked over what changed', async () => {
    const file = 'policies/parents.json'
    hub.checkOut()
    writeFileSync(path.join(hub.root, file), `${JSON.stringify({ trust: { url: 'https://trust.example' } }, null, 2)}\n`)
    hub.commitAll('Who we follow')
    const answering = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).startsWith('https://trust.example')) throw new Error('Nobody is there')
      return answering(input, init)
    })
    await deploy()
    const asOf = new Date('2026-12-20T15:00:00.250Z')
    expect(await on.pulls.proposeMoment(site, 'trust', asOf)).toBe(true)
    expect(await on.pulls.momentOnItsWay(TENANT, 'trust')).toMatchObject({ asOf, mergedAt: null })
    await on.pulls.tendPulls(site)
    expect(JSON.parse(hub.show('main', file)!)).toEqual({ trust: { url: 'https://trust.example', asOf: asOf.toISOString() } })
    expect(hub.git(['diff', '--name-only', 'main~1', 'main']).trim()).toBe(file)
    await deploy()
    const { parentsOf } = await import('../lib/parents.ts')
    expect(await parentsOf(site)).toMatchObject([{ name: 'trust', byRepository: true, asOf }])
    // And again, for the next one.
    const next = new Date('2026-12-21T09:30:00.000Z')
    await on.pulls.proposeMoment(site, 'trust', next)
    await on.pulls.tendPulls(site)
    expect(JSON.parse(hub.show('main', file)!).trust.asOf).toBe(next.toISOString())
  }, 90_000)
})
