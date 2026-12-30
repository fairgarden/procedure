import { execFile } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { readBundle } from '@fairgarden/policy'
import { opaPath } from './opa.ts'

/**
 * `rules/consistent.rego`, compiled, with the two beside it, and those of
 * procedure's own policies that they go by. It is asked of documents as data (see `consistent.ts`), so
 * it is compiled once, whoever's they are.
 *
 * It is here and not in `policies`, which every distribution builds its bundle
 * from: OPA would compile it into each of those, over a third as much again, and
 * nobody asks a bundle for it.
 *
 * Loaded natively, by a build and by the CLI, and never by the running
 * service, which has it from its build: so it keeps to syntax Node can strip.
 */

const POLICIES = path.resolve(import.meta.dirname, '../../policies')
/** The rules themselves, of `rules`: `consistent` is the one that is asked. */
export const RULES = ['consistent', 'compared', 'yearly'] as const
/** What they go by, of procedure's policies. */
export const GOES_BY = ['documents', 'nearest', 'organizations', 'roles', 'who-meets'] as const
/** Where each is, by the name it is compiled under. */
const FILES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(RULES.map((rule) => [`${rule}.rego`, path.join(import.meta.dirname, `rules/${rule}.rego`)])),
  ...Object.fromEntries(GOES_BY.map((rule) => [`${rule}.rego`, path.join(POLICIES, `${rule}.rego`)])),
}

/** What it is asked. */
export const ENTRYPOINT = 'org/fairgarden/authorities/consistent/comparison'

const compile = async (): Promise<Uint8Array> => {
  const opa = await opaPath()
  const scratch = await mkdtemp(path.join(tmpdir(), 'fg-procedure-consistent-'))
  try {
    // By names from here: opa keeps the path of each file it reads in what it builds.
    await Promise.all(Object.entries(FILES).map(([name, from]) => copyFile(from, path.join(scratch, name))))
    await promisify(execFile)(opa, ['build', '--target', 'wasm', '--entrypoint', ENTRYPOINT, '--output', 'bundle.tar.gz', ...Object.keys(FILES)], { cwd: scratch, timeout: 60_000, windowsHide: true })
    return (await readBundle(new Uint8Array(await readFile(path.join(scratch, 'bundle.tar.gz'))), { allowUnsigned: true })).wasm
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

let compiled: Promise<Uint8Array> | undefined

/** The WebAssembly, once in each process. */
export const compileRules = (): Promise<Uint8Array> =>
  (compiled ??= compile().catch((error: unknown) => {
    compiled = undefined
    throw error
  }))
