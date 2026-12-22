import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { readBundle } from '@fairgarden/policy'
import { policiesOf } from './authority.ts'
import { CompileError, type Compiler } from './compiler.ts'
import { ID_PATTERN, namespaceOf, type Handbook } from './model.ts'
import { entrypointFor, handbookToRego, PolicyError, type RegoFile } from './rego.ts'

/**
 * A handbook's policies compiled to one Open Policy Agent bundle: WebAssembly
 * that `evaluate.ts` runs, with the Rego as written beside it under
 * `sources/`, so `disclose` shows anyone the rules that decided.
 *
 * The same handbook always makes the same archive, byte for byte, so its digest
 * names it.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export { CompileError }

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
  /** What compiles it: the opa CLI, unless something else can. */
  compiler?: Compiler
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

  const compiler = options.compiler ?? (await import('./opa-cli.ts')).opaCli
  const isTest = ({ path }: RegoFile) => path.startsWith('handbook/tests/')
  const compiled = await compiler.compile({ bundle: rego.filter((file) => !isTest(file)), tests: rego.filter(isTest) }, { timeoutMs })

  const built = await readBundle(compiled, { allowUnsigned: true })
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
}
