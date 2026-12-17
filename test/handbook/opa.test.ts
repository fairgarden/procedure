import { execFile } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { bringOpa } from '../../lib/handbook/opa.ts'
import './fixtures.ts'

/** Finding opa as a deployment does: the copy its build brought, in `.opa/opa` where it runs. */

const version = (opa: string) =>
  new Promise<string>((resolve, reject) => execFile(opa, ['version'], (error, stdout) => (error ? reject(error) : resolve(stdout))))

const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-deployment-'))
const cwd = process.cwd()
const given = process.env.OPA

afterAll(() => {
  process.chdir(cwd)
  process.env.OPA = given
  rmSync(dir, { recursive: true, force: true })
})

/** opa.ts afresh, with nothing found yet. */
const fresh = async () => {
  vi.resetModules()
  return (await import('../../lib/handbook/opa.ts')).opaPath()
}

describe('opa', () => {
  it('is brought to .opa/opa for a build to ship', async () => {
    const brought = await bringOpa(dir)
    expect(brought).toBe(path.join(dir, '.opa', 'opa'))
    expect(statSync(brought).mode & 0o111).not.toBe(0)
    expect(await version(brought)).toMatch(/^Version: /)
  })

  it('is found there by the service, without OPA set', async () => {
    process.chdir(dir)
    delete process.env.OPA
    expect(await fresh()).toBe(path.join(dir, '.opa', 'opa'))
  })

  it('is run from a copy when it cannot be run where it is', async () => {
    chmodSync(path.join(dir, '.opa', 'opa'), 0o644)
    const found = await fresh()
    expect(found.startsWith(path.join(tmpdir(), 'fg-procedure-opa'))).toBe(true)
    expect(await version(found)).toMatch(/^Version: /)
    rmSync(path.dirname(found), { recursive: true, force: true })
  })
})
