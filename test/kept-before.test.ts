import { describe, expect, it } from 'vitest'
import { removePolicy } from '../lib/forms/outline.ts'
import { filesOf, handbookOf } from '../lib/handbook/files.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { folderOf, handbookFromFolder } from '../lib/handbook/folder.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { adoptable, answering } from './helpers/answering.ts'

/**
 * Documents that have what a meeting decided once in them, in a chapter of its
 * own, with which meeting that was beside the words. Meetings keeps those with
 * its decisions. What is in the documents already is theirs, and stays until
 * somebody takes it out.
 */

const BENCH = 'a-bench-by-the-gate-1f39ec'
const DECIDED = { uid: 'm1', on: '2027-01-12', minutes: 'https://maple.example/m/1', kind: 'words' }

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  handbook.policies[BENCH] = { id: BENCH, title: 'A bench by the gate', topic: 'other', kind: 'statement', text: 'That we put a bench by the gate.' }
  handbook.pnp.chapters.push({ id: 'decisions-of-the-members', title: 'Decisions of the members', adoptedBy: 'membership', procedures: [], policies: [BENCH] })
  return handbook
}

describe('a decision that is in the documents already', () => {
  it('opens as the policy it is, in the members’ chapter, and can be taken out as any', async () => {
    const files = filesOf(garden())
    const path = `policies/${BENCH}.json`
    const read = handbookOf({ ...files, [path]: { ...(files[path] as object), decided: DECIDED } })
    expect(read).toEqual(garden())
    await adoptable(read, 'with what was decided once')
    removePolicy(read, BENCH)
    expect(read.policies[BENCH]).toBeUndefined()
  })

  it('is read from a repository that has it', () => {
    const folder = new Map(folderOf(garden()))
    const [path] = [...folder.keys()].filter((name) => name.endsWith(`${BENCH}.rego`))
    const lines = Object.entries(DECIDED).map(([key, value]) => `#       ${key === 'on' ? '"on"' : key}: ${JSON.stringify(value)}`)
    const rego = folder.get(path)!.replace(/^(# {5}topic: "other")$/m, ['$1', '#     decided:', ...lines].join('\n'))
    expect(rego).toContain('decided:')
    expect(handbookFromFolder(folder.set(path, rego)).policies[BENCH]).toEqual(garden().policies[BENCH])
  })
})
