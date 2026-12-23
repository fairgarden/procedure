import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { folderOf, handbookFromFolder, MANIFEST, ownedIn } from './handbook/folder.ts'
import type { Handbook } from './handbook/model.ts'
import { inOrderOf } from './handbook/order.ts'

/**
 * The documents as files, a folder for each part and each policy, with their
 * Rego beside their words (see `handbook/folder.ts`): for an organization that
 * keeps its records in git, and compiles them when it is built. The same
 * documents always write the same files, so a commit shows what changed.
 *
 * What is the documents' own in the folder is told from the folder itself,
 * by `ownedIn`: their pages, and Rego of their own packages. Of those, what
 * is gone from the documents is taken away, and nothing else is ever touched:
 * the folder may well be a distribution's `policies/`, with its own rules.
 */

/** There is something there already that this did not write. */
export class NotOursError extends Error {
  constructor(file: string) {
    super(`${file} is there already, and is not one of the documents' files. Choose another folder.`)
    this.name = 'NotOursError'
  }
}

/**
 * Where the documents' `.manifest` is: in their own folder, or, for one
 * tenant's documents in a folder of a distribution's `policies/` that serves
 * several, the distribution's, a folder or two up and in the same repository.
 */
export const manifestHome = (dir: string): string => {
  const own = path.resolve(dir)
  if (existsSync(path.join(own, MANIFEST))) return own
  for (let at = path.dirname(own), up = 0; up < 3 && at !== path.dirname(at); at = path.dirname(at), up += 1) {
    if (existsSync(path.join(at, MANIFEST))) return at
    if (existsSync(path.join(at, '.git'))) break
  }
  return own
}

/** What a folder says already; undefined where it cannot be read as documents. */
const saidIn = (folder: Map<string, string>): Handbook | undefined => {
  try {
    return ownedIn(folder).length > 0 ? handbookFromFolder(folder) : undefined
  } catch {
    return undefined
  }
}

/** Write the documents to `out`. Returns the files written. */
export const exportHandbook = (handbook: Handbook, out: string): string[] => {
  // The folder's manifest gains what the documents need, and keeps the rest: the distribution's, for one tenant's documents of several.
  const home = manifestHome(out)
  const manifest = existsSync(path.join(home, MANIFEST)) ? readFileSync(path.join(home, MANIFEST), 'utf8') : undefined
  const there = existsSync(out) ? readFolder(out) : new Map<string, string>()
  // Words that are there already keep the line breaks they have, and what is named there its order.
  const files = folderOf(inOrderOf(saidIn(there), handbook), { manifest, existing: there })
  const before = new Set(ownedIn(there))
  // Before anything is changed, so it is all or nothing.
  for (const file of files.keys()) {
    if (file !== MANIFEST && existsSync(path.join(out, file)) && !before.has(file)) throw new NotOursError(file)
  }
  for (const file of before) {
    if (files.has(file)) continue
    rmSync(path.join(out, file), { force: true })
    for (let folder = path.dirname(path.join(out, file)); folder !== path.resolve(out) && existsSync(folder) && readdirSync(folder).length === 0; folder = path.dirname(folder)) rmdirSync(folder)
  }
  for (const [file, text] of files) {
    const to = file === MANIFEST ? path.join(home, MANIFEST) : path.join(out, file)
    mkdirSync(path.dirname(to), { recursive: true })
    writeFileSync(to, text)
  }
  return [...files.keys()].sort()
}

/**
 * Every file in a folder of documents that could be one of theirs, by its
 * path inside it: Rego, Markdown, JSON and `.manifest`, and nothing installed,
 * built or hidden. A distribution's `policies/` has its own besides.
 */
export const readFolder = (dir: string): Map<string, string> => {
  const files = new Map<string, string>()
  const walk = (relative: string) => {
    for (const entry of readdirSync(path.join(dir, relative), { withFileTypes: true })) {
      const file = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.name === 'node_modules' || (!relative && entry.name === 'dist') || (entry.name.startsWith('.') && entry.name !== '.manifest')) continue
      if (entry.isDirectory()) walk(file)
      else if (entry.isFile() && (file === '.manifest' || /\.(rego|md|json)$/.test(entry.name))) files.set(file, readFileSync(path.join(dir, file), 'utf8'))
    }
  }
  walk('')
  // One tenant's documents of several: the distribution's manifest is theirs.
  const home = manifestHome(dir)
  if (!files.has(MANIFEST) && home !== path.resolve(dir)) files.set(MANIFEST, readFileSync(path.join(home, MANIFEST), 'utf8'))
  return files
}
