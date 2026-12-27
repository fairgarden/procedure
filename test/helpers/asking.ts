import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { BUILTINS, readBundle } from '@fairgarden/policy'
import { buildBundle } from '@fairgarden/policy/build'
import { memoryFor } from '../../lib/handbook/evaluate.ts'
import { folderOf } from '../../lib/handbook/folder.ts'
import type { Handbook } from '../../lib/handbook/model.ts'
import { packageOfStandard, standardEntrypoint, standardNamed } from '../../lib/handbook/standards.ts'

/** What a decision answers with, whichever kind it is. */
export interface Answer {
  allow?: boolean
  reasons?: Record<string, string>
  /** Of a statement: what it settles. */
  terms?: Record<string, unknown>
  missing: string[]
}

/**
 * Asks some documents what a service would, by a standard's name: of the
 * policy that a distribution builds, with procedure's own rules beneath the
 * documents, by the pinned OPA. Its type checks look at every rule there is,
 * whichever is asked, so whatever it cannot build throws here. A `parent` is
 * the organization it is a part of, whose documents are built in as well.
 */
export const asker = async (handbook: Handbook, parent?: Handbook): Promise<(standard: string, facts: Record<string, unknown>) => Answer> => {
  const root = mkdtempSync(path.join(tmpdir(), 'procedure-asking-'))
  try {
    for (const [folder, documents] of [['policies', handbook], ['parent', parent]] as const) {
      for (const [file, text] of documents ? folderOf(documents) : []) {
        const at = path.join(root, folder, file)
        mkdirSync(path.dirname(at), { recursive: true })
        writeFileSync(at, text)
      }
    }
    const { archive } = await buildBundle({
      layers: [
        { role: 'base', path: 'procedure', dir: path.resolve(import.meta.dirname, '../../policies') },
        ...(parent ? [{ role: 'parent' as const, path: 'parent', dir: path.join(root, 'parent') }] : []),
        { role: 'organization', path: 'policies', dir: path.join(root, 'policies') },
      ],
      out: path.join(root, 'policies.tar.gz'),
      revision: 'test',
    })
    const { wasm } = await readBundle(archive, { allowUnsigned: true })
    const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
    return (name, facts) => {
      const standard = standardNamed(name)
      if (!standard) throw new Error(`There is no standard ${name}: nothing is asked at ${packageOfStandard(name)}`)
      return (policy.evaluate({ facts }, standardEntrypoint(standard)) as { result: Answer }[])[0]?.result
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
