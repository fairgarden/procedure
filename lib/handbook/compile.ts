import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { readBundle } from '@fairgarden/policy'
import { policiesOf } from './authority.ts'
import { ID_PATTERN, namespaceOf, type Handbook, type Id } from './model.ts'
import { opaPath } from './opa.ts'
import { entrypointFor, handbookToRego, PolicyError, type RegoFile } from './rego.ts'

/**
 * A handbook's policies compiled to one Open Policy Agent bundle: WebAssembly
 * that `evaluate.ts` runs, with the Rego as written beside it under
 * `sources/`, so `disclose` shows anyone the rules that decided.
 *
 * opa runs in a directory of its own, with every builtin it does not need
 * taken away: no network, no clock, no randomness, no parsing more Rego, so
 * nothing a policy says can reach past its facts. The same handbook always
 * makes the same archive, byte for byte, so its digest names it.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** A policy that would not compile, with opa's words, and the policy where they say which. */
export class CompileError extends Error {
  readonly policy: Id | undefined
  readonly messages: string[]

  constructor(message: string, options: { policy?: Id; messages?: string[]; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'CompileError'
    this.policy = options.policy
    this.messages = options.messages ?? [message]
  }
}

export interface CompiledHandbook {
  /** A digest of the Rego, 12 hex digits: the bundle's revision. */
  revision: string
  /** The bundle, gzipped. */
  archive: Uint8Array
  /** SHA-256 of the archive, in hex. */
  digest: string
  /** Every policy and its tests, and the manifest, as `handbookToRego` writes them. */
  rego: RegoFile[]
  /** What each deciding policy is asked as: `handbook/<namespace>/policies/<id>/decision`. */
  entrypoints: string[]
}

/** A handbook with nothing that decides, so nothing to run: only its Rego, to read. */
export interface NothingToCompile {
  revision: string
  archive: null
  digest: null
  rego: RegoFile[]
  entrypoints: []
}

export type Compiled = CompiledHandbook | NothingToCompile

export interface CompileOptions {
  /** How long each run of opa may take. Default 60 seconds. */
  timeoutMs?: number
}

/** The builtins the rules `rego.ts` writes use, and the tests: nothing else is there to call. */
const BUILTINS = new Set([
  'assign',
  'eq',
  'neq',
  'equal',
  'gt',
  'gte',
  'lt',
  'lte',
  'count',
  'is_boolean',
  'is_number',
  'is_string',
  'internal.member_2',
  'internal.member_3',
  'object.keys',
  // What a rule keeps in its METADATA, which opa reads as it compiles: see `metadataRule`.
  'rego.metadata.chain',
  'rego.metadata.rule',
  'mul',
  // What is left of an amount: see `Quantity`.
  'minus',
  'round',
])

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
const run = (command: string, args: string[], cwd: string, timeoutMs: number): Promise<Run> =>
  new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        cwd,
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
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

const opaStep = async (what: string, opa: string, args: string[], cwd: string, timeoutMs: number) => {
  try {
    return await run(opa, args, cwd, timeoutMs)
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

/** Where `@fairgarden/policy` looks for the Rego as written: its `sourcePath`. */
const sourcePath = (rego: string) => `sources/${rego}.txt`

/**
 * A gzipped ustar archive of these files, in order of their names, as `opa
 * build` writes one: every name from the root, and nothing in it that
 * changes from one build to the next — no times, no owners, no host.
 */
export const tarball = (files: Map<string, Uint8Array>): Uint8Array => {
  const blocks: Buffer[] = []
  for (const name of [...files.keys()].sort()) {
    const bytes = files.get(name)!
    const header = Buffer.alloc(512)
    const full = `/${name}`
    // Names past 100 bytes go in the ustar prefix, split at a slash.
    const long = Buffer.byteLength(full) > 100
    const split = long ? full.lastIndexOf('/', 155) : -1
    if (long && (split <= 0 || Buffer.byteLength(full.slice(split + 1)) > 100 || Buffer.byteLength(full.slice(0, split)) > 155)) {
      throw new Error(`${name} is too long a path for a bundle`)
    }
    header.write(split > 0 ? full.slice(split + 1) : full, 0, 100)
    if (split > 0) header.write(full.slice(0, split), 345, 155)
    header.write('0000644\0', 100)
    header.write('0000000\0', 108)
    header.write('0000000\0', 116)
    header.write(`${bytes.length.toString(8).padStart(11, '0')}\0`, 124)
    header.write('00000000000\0', 136)
    header.write('        ', 148)
    header.write('0', 156)
    header.write('ustar\u000000', 257)
    header.write(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148)
    blocks.push(header, Buffer.from(bytes), Buffer.alloc((512 - (bytes.length % 512)) % 512))
  }
  const gzipped = gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]), { level: 9 })
  // The gzip header says which system wrote it; say the same on every one.
  gzipped[9] = 3
  return new Uint8Array(gzipped)
}

/**
 * Compile a handbook's policies. Throws `CompileError` when a policy cannot
 * be written as rules or opa will not have them.
 */
export const compileHandbook = async (handbook: Handbook, options: CompileOptions = {}): Promise<Compiled> => {
  const timeoutMs = options.timeoutMs ?? 60_000
  let rego: RegoFile[]
  try {
    rego = handbookToRego(handbook)
  } catch (error) {
    if (!(error instanceof PolicyError)) throw error
    const policy = ID_PATTERN.test(error.policy) ? error.policy : undefined
    throw new CompileError(`${policy ? `The ${policy} policy` : 'A policy'} cannot be written as rules: ${error.message}`, {
      ...(policy ? { policy } : {}),
      cause: error,
    })
  }
  const manifest = rego.find((file) => file.path === '.manifest')!
  const { revision } = JSON.parse(manifest.text) as { revision: string }
  // All of them: one that decides nothing still has what it settles to say.
  const asked = Object.values(policiesOf(handbook))
    .map(({ id }) => id)
    .sort()
  if (asked.length === 0) return { revision, archive: null, digest: null, rego, entrypoints: [] }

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
    for (const file of rego) {
      await writeUnder(file.path.startsWith('handbook/tests/') ? testsDir : bundleDir, file.path, file.text)
    }
    let allowed: string
    try {
      allowed = await capabilitiesOf(opa, scratch, timeoutMs)
    } catch (error) {
      throw new CompileError(`opa would not say what it can do: ${(error as Error).message}`, { cause: error })
    }
    await writeFile(path.join(scratch, 'capabilities.json'), allowed)

    await opaStep(
      'check',
      opa,
      ['check', '--strict', '--format', 'json', '--capabilities', 'capabilities.json', 'bundle/handbook', 'tests'],
      scratch,
      timeoutMs
    )
    await opaStep(
      'compile',
      opa,
      ['build', '--bundle', '--target', 'wasm', '--capabilities', '../capabilities.json', '--output', '../bundle.tar.gz', '.'],
      bundleDir,
      timeoutMs
    )

    const built = await readBundle(await readFile(path.join(scratch, 'bundle.tar.gz')), { allowUnsigned: true })
    const entrypoints = (built.manifest.wasm ?? []).map(({ entrypoint }) => entrypoint).sort()
    const absent = asked.filter((id) => !entrypoints.includes(entrypointFor(namespaceOf(handbook.organization), id)))
    if (absent.length > 0) {
      throw new CompileError(`The ${absent[0]} policy compiled to nothing anyone can ask.`, { policy: absent[0] })
    }
    if (built.revision !== revision) throw new CompileError(`opa built revision ${built.revision}, not ${revision}.`)

    const files = new Map(built.files)
    for (const file of rego) {
      if (file.path.endsWith('.rego')) files.set(sourcePath(file.path), Buffer.from(file.text))
    }
    const archive = tarball(files)
    const digest = createHash('sha256').update(archive).digest('hex')
    return { revision, archive, digest, rego, entrypoints }
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}
