import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Compiled policies a site was built with: `pnpm handbook build` writes each
 * under its digest, here in the project the service runs from, so that one a
 * site adopted is run straight from the build rather than fetched from
 * storage. The same documents always compile to the same bytes, so a digest
 * names the same bundle either way, and each is checked against it first.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Where they are, inside the project: written at build, ignored by git. */
export const BUILT = '.handbook'

const DIGEST = /^[a-f0-9]{64}$/

/** The bundle with that digest, if the site was built with it. */
export const builtBundle = (digest: string): Uint8Array | undefined => {
  if (!DIGEST.test(digest)) return undefined
  try {
    // A literal path from the project's root, so the bundler keeps the folder with the server.
    return new Uint8Array(readFileSync(path.join(process.cwd(), '.handbook', `${digest}.tar.gz`)))
  } catch {
    return undefined
  }
}

/**
 * Where an organization keeps its documents in a distribution: its
 * `policies/`, with the rest of its policy, built into the one bundle every
 * service runs. A `policies/` with an `organization.rego` has them.
 */
export const FOLDER = 'policies'

/** The documents folder nearest above `from`, found on disk: a build host may have no git. */
export const findFolder = (from: string): string | undefined => {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const folder = path.join(dir, FOLDER)
    if (existsSync(path.join(folder, 'organization.rego'))) return folder
    if (path.dirname(dir) === dir) return undefined
  }
}

/**
 * Compile the documents folder above `project` into its `.handbook/`, for
 * the service built there to run: nothing where there is no folder, or it
 * decides nothing. Throws, failing the build, where it cannot be read or
 * compiled: its checks would fail too. Returns what was written.
 */
export const buildFolder = async (project: string): Promise<{ folder: string; file: string; revision: string } | undefined> => {
  const folder = findFolder(project)
  if (!folder) return undefined
  const [{ readFolder }, { handbookFromFolder }, { compileHandbook }] = await Promise.all([
    import('./export.ts'),
    import('./handbook/folder.ts'),
    import('./handbook/compile.ts'),
  ])
  const compiled = await compileHandbook(handbookFromFolder(readFolder(folder)))
  if (!compiled.archive) return undefined
  const file = path.join(project, BUILT, `${compiled.digest}.tar.gz`)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, compiled.archive)
  return { folder, file, revision: compiled.revision }
}
