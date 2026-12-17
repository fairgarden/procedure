import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { filesOf } from './handbook/files.ts'
import type { Handbook } from './handbook/model.ts'
import { handbookToRego } from './handbook/rego.ts'

/**
 * The documents as files, one for each policy and procedure, with the Rego
 * beside them: for an organization that keeps its records in git. The same
 * documents always write the same files, so a commit shows what changed.
 *
 * `handbook.json` beside them lists what was written. A file that is gone from
 * the documents is taken away by that list and nothing else is ever touched:
 * the folder may well be a repository, with a `policies/` of its own.
 */

const LIST = 'handbook.json'

/** There is something there already that this did not write. */
export class NotOursError extends Error {
  constructor(file: string) {
    super(`${file} is there already, and was not written by an export. Choose another folder.`)
    this.name = 'NotOursError'
  }
}

const written = (out: string): string[] => {
  if (!existsSync(path.join(out, LIST))) return []
  const { files } = JSON.parse(readFileSync(path.join(out, LIST), 'utf8')) as { files?: unknown }
  if (!Array.isArray(files)) throw new NotOursError(LIST)
  // Only ever below the folder, whatever somebody has put in the list.
  return files.filter((file): file is string => typeof file === 'string' && path.resolve(out, file).startsWith(path.resolve(out) + path.sep))
}

export const exportHandbook = (handbook: Handbook, version: number, out: string): string[] => {
  const files = new Map<string, string>([
    ...Object.entries(filesOf(handbook)).map(([file, content]) => [file, `${JSON.stringify(content, null, 2)}\n`] as const),
    ...handbookToRego(handbook).map(({ path: file, text }) => [`rego/${file}`, text] as const),
  ])
  const before = new Set(written(out))
  // Before anything is changed, so it is all or nothing.
  for (const file of [...files.keys(), LIST]) {
    if (existsSync(path.join(out, file)) && !before.has(file) && file !== LIST) throw new NotOursError(file)
  }
  for (const file of before) {
    if (files.has(file)) continue
    rmSync(path.join(out, file), { force: true })
    const folder = path.dirname(path.join(out, file))
    if (folder !== path.resolve(out) && existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder)
  }
  for (const [file, text] of files) {
    mkdirSync(path.dirname(path.join(out, file)), { recursive: true })
    writeFileSync(path.join(out, file), text)
  }
  const list = [...files.keys()].sort()
  writeFileSync(path.join(out, LIST), `${JSON.stringify({ version, files: list }, null, 2)}\n`)
  return list
}
