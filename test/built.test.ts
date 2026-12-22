import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildFolder, builtBundle, findFolder } from '@fairgarden/procedure/lib/built'
import { exportHandbook } from '@fairgarden/procedure/lib/export'
import { compileHandbook } from '@fairgarden/procedure/lib/handbook/compile'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'

/** The documents an organization keeps in its repository, compiled when a site is built, and run from there. */

let root: string
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const documents = (): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  policies: {
    gates: {
      id: 'gates',
      title: 'Closing the gates',
      topic: 'spaces',
      kind: 'permission',
      subject: 'The last one out',
      action: 'leave the gates open',
      facts: [{ id: 'locked', type: 'yes-no', label: 'the gates are locked', negative: 'the gates are not locked' }],
      requirements: [{ id: 'locked', condition: { match: 'all', tests: [{ fact: 'locked', is: true }] } }],
      examples: [{ id: 'locked', title: 'Locked behind them', facts: { locked: true }, expect: { allow: true } }],
    },
  },
})

describe('documents kept in a repository', () => {
  it('are found above a project, wherever it is built, and compiled into it', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-built-'))
    const [folder, project] = [path.join(root, 'policies'), path.join(root, 'apps/monolith')]
    mkdirSync(project, { recursive: true })
    exportHandbook(documents(), folder)
    expect(findFolder(project)).toBe(folder)

    const built = await buildFolder(project)
    const { digest } = await compileHandbook(documents())
    expect(built.folder).toBe(folder)
    expect(built.organizations).toEqual([expect.objectContaining({ tenants: null, bundle: expect.objectContaining({ digest }), follows: [] })])

    // Run from the project, as the service is.
    vi.spyOn(process, 'cwd').mockReturnValue(project)
    expect(builtBundle(digest!)).toBeInstanceOf(Uint8Array)
    expect(builtBundle('0'.repeat(64))).toBeUndefined()
    expect(builtBundle('../../etc/passwd')).toBeUndefined()
  })

  it('are nothing to build where there are none', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-built-'))
    writeFileSync(path.join(root, 'package.json'), '{}')
    expect(findFolder(root)).toBeUndefined()
    // It says so: not the same as a build that never looked.
    expect(await buildFolder(root)).toMatchObject({ organizations: [] })
  })
})

describe('the deployment they came with', () => {
  /** What the service goes by, built from a repository at one commit and then deployed. */
  const going = async (deployed?: { at: string; commit?: string }) => {
    root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-built-'))
    exportHandbook(documents(), path.join(root, 'policies'))
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'a'.repeat(40))
    const built = await buildFolder(root)
    const file = path.join(root, '.handbook/deployed.json')
    // Left for the deployment to fill in: what is not there by now does not go with it.
    expect(readFileSync(file, 'utf8')).toBe('{}')
    if (deployed) writeFileSync(file, JSON.stringify(deployed))
    vi.resetModules()
    vi.spyOn(process, 'cwd').mockReturnValue(root)
    return { built, now: (await (await import('../lib/built.ts')).builtDocuments())! }
  }
  afterEach(() => void vi.unstubAllEnvs())

  it('says when it was made, and from which commit, whenever they were built', async () => {
    const { now } = await going({ at: '2027-01-01T00:00:00.000Z', commit: 'b'.repeat(40) })
    expect(now.builtAt).toBe('2027-01-01T00:00:00.000Z')
    expect(now.organizations[0].kept).toMatchObject({ commit: 'b'.repeat(40), folder: 'policies' })
  })

  it('goes by its build where nothing says', async () => {
    const { built, now } = await going()
    expect(now.builtAt).toBe(built.builtAt)
    expect(now.organizations[0].kept?.commit).toBe('a'.repeat(40))
  })
})

describe('whether anybody can read them where they are kept', () => {
  /** Built from a repository that answers somebody who has signed in to nothing with this. */
  const built = async (host: string, status: number | undefined, source: string | null = `https://${host}/garden/tree/main/policies`) => {
    root = mkdtempSync(path.join(tmpdir(), 'fg-procedure-built-'))
    const folder = path.join(root, 'policies')
    exportHandbook(documents(), folder)
    const manifest = path.join(folder, '.manifest')
    const { metadata, ...rest } = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {}
    writeFileSync(manifest, JSON.stringify({ ...rest, metadata: { ...metadata, ...(source ? { source } : {}) } }))
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string, { method, redirect }: RequestInit) => {
      asked.push(`${method} ${redirect} ${url}`)
      if (status === undefined) throw new Error('Nobody can be reached')
      return new Response(null, { status })
    })
    try {
      const [{ public: said, digest }] = (await buildFolder(root)).organizations
      return { said, asked, digest }
    } finally {
      vi.unstubAllGlobals()
    }
  }

  it('is found out by opening the repository as anybody would, and is no where that is not certain', async () => {
    const open = await built('open.example', 200)
    expect(open).toMatchObject({ said: true, asked: ['HEAD manual https://open.example/garden/tree/main/policies'] })
    // As GitHub answers for one that is private, and as another host does, which would have them sign in.
    const closed = await built('closed.example', 404)
    expect(closed.said).toBeUndefined()
    expect((await built('sign-in.example', 302)).said).toBeUndefined()
    expect((await built('sign-in.example', 302)).asked).toEqual([])
    // Asked again where that is about the moment, and then said in the build.
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const away = await built('away.example', undefined)
    expect(away).toMatchObject({ said: undefined, asked: Array(3).fill('HEAD manual https://away.example/garden/tree/main/policies') })
    expect((await built('busy.example', 429)).said).toBeUndefined()
    expect(warned).toHaveBeenCalledTimes(2)
    expect(await built('unsaid.example', 200, null)).toMatchObject({ said: undefined, asked: [] })
    // The documents are the same ones either way.
    expect(closed.digest).toBe(open.digest)
  })

  it('goes by the repository a host builds, whatever the documents name', async () => {
    vi.stubEnv('VERCEL_GIT_PROVIDER', 'github')
    vi.stubEnv('VERCEL_GIT_REPO_OWNER', 'example')
    vi.stubEnv('VERCEL_GIT_REPO_SLUG', 'a-private-copy')
    try {
      expect(await built('named.example', 404)).toMatchObject({ said: undefined, asked: ['HEAD manual https://github.com/example/a-private-copy'] })
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
