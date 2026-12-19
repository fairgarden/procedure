import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
    expect(built?.file).toBe(path.join(project, '.handbook', `${digest}.tar.gz`))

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
    expect(await buildFolder(root)).toBeUndefined()
  })
})
