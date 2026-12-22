import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BUILTINS, CompileError, type Compiler } from './compiler.ts'
import { ID_PATTERN, type Id } from './model.ts'
import { opaPath } from './opa.ts'

/**
 * Compiling with the opa CLI. It runs in a directory of its own, with every
 * builtin it does not need taken away: no network, no clock, no randomness, no
 * parsing more Rego, so nothing a policy says can reach past its facts.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

interface Run {
  stdout: string
  stderr: string
}

class RunFailed extends Error {
  readonly stdout: string
  readonly stderr: string
  readonly timedOut: boolean

  constructor(message: string, run: Run & { timedOut: boolean }) {
    super(message)
    this.stdout = run.stdout
    this.stderr = run.stderr
    this.timedOut = run.timedOut
  }
}

/** opa, waited for without blocking this process, and stopped when it takes too long. */
const run = (command: string, args: string[], cwd: string, timeoutMs: number, signal?: AbortSignal): Promise<Run> =>
  new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        cwd,
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        signal,
        maxBuffer: 16 * 1024 * 1024,
        // Nothing of this process's environment, its secrets least of all.
        env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH ?? '', HOME: cwd, TMPDIR: cwd },
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (!error) return resolve({ stdout, stderr })
        const timedOut = Boolean((error as { killed?: boolean }).killed) && (error as { signal?: string }).signal === 'SIGKILL'
        reject(new RunFailed(error.message, { stdout, stderr, timedOut }))
      }
    )
  })

const capabilities = new Map<string, Promise<string>>()

/** This opa's own capabilities, less every builtin the rules do not use, and less template strings. */
const capabilitiesOf = (opa: string, cwd: string, timeoutMs: number): Promise<string> => {
  let pending = capabilities.get(opa)
  if (!pending) {
    pending = run(opa, ['capabilities', '--current'], cwd, timeoutMs).then(({ stdout }) => {
      const current = JSON.parse(stdout) as { builtins: Array<{ name: string }>; features?: string[] } & Record<string, unknown>
      const builtins = current.builtins.filter(({ name }) => BUILTINS.has(name))
      const missing = [...BUILTINS].filter((name) => !builtins.some((builtin) => builtin.name === name))
      if (missing.length > 0) throw new Error(`This opa has no ${missing.join(', ')}`)
      return JSON.stringify({ ...current, builtins, features: (current.features ?? []).filter((feature) => feature === 'rego_v1'), future_keywords: [] })
    })
    pending.catch(() => capabilities.delete(opa))
    capabilities.set(opa, pending)
  }
  return pending
}

const POLICY_FILE = /handbook\/(?:policies\/([a-z][a-z0-9-]*)\.rego|tests\/([a-z][a-z0-9-]*?)_test\.rego)/

const policyIn = (text: string): Id | undefined => {
  const match = POLICY_FILE.exec(text)
  const id = match?.[1] ?? match?.[2]
  return id && ID_PATTERN.test(id) ? id : undefined
}

interface OpaError {
  message?: string
  code?: string
  location?: { file?: string; row?: number }
}

/** opa's complaints, one per line, and the policy the first is about. */
const complaints = (failed: RunFailed): { messages: string[]; policy?: Id } => {
  for (const output of [failed.stderr, failed.stdout]) {
    try {
      const { errors } = JSON.parse(output) as { errors?: OpaError[] }
      if (Array.isArray(errors) && errors.length > 0) {
        const messages = errors.map(({ message, code, location }) =>
          [location?.file && `${location.file}${location.row ? `:${location.row}` : ''}`, code, message].filter(Boolean).join(': ')
        )
        const policy = errors.map(({ location }) => policyIn(location?.file ?? '')).find(Boolean)
        return { messages, ...(policy ? { policy } : {}) }
      }
    } catch {
      // Not JSON: opa's words as they are.
    }
  }
  const messages = `${failed.stderr}\n${failed.stdout}`
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean)
  const policy = messages.map(policyIn).find(Boolean)
  return { messages: messages.length > 0 ? messages : [failed.message], ...(policy ? { policy } : {}) }
}

const opaStep = async (what: string, opa: string, args: string[], cwd: string, timeoutMs: number, signal?: AbortSignal) => {
  try {
    return await run(opa, args, cwd, timeoutMs, signal)
  } catch (error) {
    if (!(error instanceof RunFailed)) {
      throw new CompileError(`opa could not be run to ${what}: ${(error as Error).message}`, { cause: error })
    }
    if (error.timedOut) throw new CompileError(`opa took longer than ${timeoutMs / 1000} seconds to ${what}.`, { cause: error })
    const { messages, policy } = complaints(error)
    const about = policy ? `The ${policy} policy` : 'The handbook'
    throw new CompileError(`${about} would not ${what}: ${messages[0]}`, { messages, ...(policy ? { policy } : {}), cause: error })
  }
}

/** Write a file under `root`, and nowhere else, whatever its path says. */
const writeUnder = async (root: string, file: string, text: string) => {
  const target = path.resolve(root, file)
  if (!target.startsWith(`${root}${path.sep}`)) throw new CompileError(`${JSON.stringify(file)} is not a path in a bundle.`)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, text)
}

/** opa, as the command that is found (`opa.ts`). */
export const opaCli: Compiler = {
  async compile({ bundle, tests }, { timeoutMs }) {
    let opa: string
    try {
      opa = await opaPath()
    } catch (error) {
      throw new CompileError(`There is no opa to compile with: ${(error as Error).message}`, { cause: error })
    }

    const scratch = await mkdtemp(path.join(tmpdir(), 'fg-procedure-'))
    try {
      const bundleDir = path.join(scratch, 'bundle')
      const testsDir = path.join(scratch, 'tests')
      // There may be nothing to put in it: words alone have no examples to be tests.
      await mkdir(testsDir, { recursive: true })
      for (const file of bundle) await writeUnder(bundleDir, file.path, file.text)
      for (const file of tests) await writeUnder(testsDir, file.path, file.text)
      let allowed: string
      try {
        allowed = await capabilitiesOf(opa, scratch, timeoutMs)
      } catch (error) {
        throw new CompileError(`opa would not say what it can do: ${(error as Error).message}`, { cause: error })
      }
      await writeFile(path.join(scratch, 'capabilities.json'), allowed)

      // Side by side, as neither needs the other: a bundle is only ever used once both are done.
      const stop = new AbortController()
      const checking = opaStep(
        'check',
        opa,
        ['check', '--strict', '--format', 'json', '--capabilities', 'capabilities.json', 'bundle/handbook', 'tests'],
        scratch,
        timeoutMs
      ).catch((error: unknown) => {
        stop.abort()
        throw error
      })
      const building = opaStep(
        'compile',
        opa,
        ['build', '--bundle', '--target', 'wasm', '--capabilities', '../capabilities.json', '--output', '../bundle.tar.gz', '.'],
        bundleDir,
        timeoutMs,
        stop.signal
      )
      // Both over before the directory they run in goes. What the check says comes first: it says where, and of the tests too.
      const [checked, built] = await Promise.allSettled([checking, building])
      if (checked.status === 'rejected') throw checked.reason
      if (built.status === 'rejected') throw built.reason
      return new Uint8Array(await readFile(path.join(scratch, 'bundle.tar.gz')))
    } finally {
      await rm(scratch, { recursive: true, force: true })
    }
  },
}
