import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { folderOf, handbookFromFolder, MANIFEST } from '../lib/handbook/folder.ts'
import { adoptable } from './helpers/answering.ts'
import { EXAMPLES } from './helpers/examples.ts'

/**
 * What another app shows as an organization's documents is what the checklist
 * writes, and what this app reads. Beside that app in a distribution, its
 * files are compared; `UPDATE_EXAMPLES=1 pnpm test examples` writes them again.
 */

const RULES = path.resolve(import.meta.dirname, '../policies')

const filesIn = (folder: string): Map<string, string> =>
  new Map(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map(({ parentPath, name }) => [path.relative(folder, path.join(parentPath, name)), readFileSync(path.join(parentPath, name), 'utf8')])
  )

describe.each(Object.entries(EXAMPLES))('the example of %s', (app, { folder, documents, rules }) => {
  it('could be adopted as it is, and is read again as it was written', async () => {
    const handbook = documents()
    await adoptable(handbook, app)
    expect(handbookFromFolder(folderOf(handbook)).policies).toEqual(handbook.policies)
  })

  const theirs = path.resolve(import.meta.dirname, `../../${app}/examples`)
  it.skipIf(!existsSync(theirs))('is as it is written here', () => {
    const written: Record<string, Map<string, string>> = {
      [folder]: folderOf(documents(), { manifest: `${JSON.stringify({ metadata: { organization: documents().organization.name, source: 'https://example.org/garden/policies' } }, null, 2)}\n` }),
      ...(rules.length > 0 ? { services: new Map(rules.map((rule) => [`${rule}.rego`, readFileSync(path.join(RULES, `${rule}.rego`), 'utf8')])) } : {}),
    }
    for (const [name, files] of Object.entries(written)) {
      const at = path.join(theirs, name)
      if (process.env.UPDATE_EXAMPLES) {
        rmSync(at, { recursive: true, force: true })
        for (const [file, text] of files) {
          mkdirSync(path.dirname(path.join(at, file)), { recursive: true })
          writeFileSync(path.join(at, file), text)
        }
      }
      expect(Object.fromEntries([...filesIn(at)].sort()), `${app}/examples/${name}: UPDATE_EXAMPLES=1 writes it again`).toEqual(Object.fromEntries([...files].sort()))
    }
  })
})
