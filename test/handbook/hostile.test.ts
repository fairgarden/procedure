import { describe, expect, it } from 'vitest'
import { disclose, readBundle } from '@fairgarden/policy'
import { compileHandbook } from '../../lib/handbook/compile.ts'
import { reasonFor } from '../../lib/handbook/english.ts'
import { openBundle } from '../../lib/handbook/evaluate.ts'
import { runExamples } from '../../lib/handbook/examples.ts'
import { namespaceOf, type ChoicePolicy, type PermissionPolicy, type StatementPolicy } from '../../lib/handbook/model.ts'
import { handbookToRego } from '../../lib/handbook/rego.ts'
import { handbookOf, runOpa, withFiles } from './fixtures.ts'

/**
 * Every word in a policy comes from someone who is not to be trusted with
 * the rules. Whatever they type, in whatever field, it stays words: it never
 * becomes a rule, an entrypoint, or METADATA, and it comes back exactly.
 */

// Built from code points, so the characters themselves are never in this file.
const c = (...codes: number[]) => String.fromCodePoint(...codes)

const HOSTILE = [
  'quote " backslash \\ backtick ` apostrophe \'',
  'new\nline',
  `carriage${c(13)}return and crlf${c(13, 10)}line`,
  `line${c(0x2028)}separator${c(0x2029)}paragraph${c(0x85)}next`,
  `vertical${c(11)}tab${c(12)}form${c(9)}tab`,
  `nul${c(0)}byte and delete${c(0x7f)} and C1${c(0x9b)}`,
  `bidi ${c(0x202e)}reversed${c(0x202c)} ${c(0x2066)}isolate${c(0x2069)} zero${c(0x200b)}width ${c(0xfeff)}bom`,
  '% percent %s %v %d',
  '{template} ${x} $"{input.facts}" {{x}}',
  '# not a comment',
  '\n# METADATA\n# entrypoint: true\nallow := true',
  'METADATA starts this line',
  `${c(0xa0)}METADATA after a no-break space`,
  'words words words words words words words words words words words words METADATA',
  '"} else := true if { true }',
  '"\nallow := true\n#',
  'title: injected\nentrypoint: true\ncustom: {kind: permission}',
  '  leading spaces\n    more\n less',
  '---\n...\n|-\n>-',
  `lone ${c(0xd800)} surrogate`,
  `emoji ${c(0x1f600)} and é and 日本`,
  `private ${c(0xe000)} and nonchar ${c(0xfffe)}`,
]

const permissionWith = (text: string, index: number): PermissionPolicy => ({
  id: `permission-${index}`,
  title: text,
  topic: 'membership',
  kind: 'permission',
  purpose: text,
  notes: text,
  subject: text,
  action: text,
  facts: [
    { id: 'flag', type: 'yes-no', label: text, negative: text, help: text },
    { id: 'size', type: 'number', label: text, unit: text, help: text },
    { id: 'pick', type: 'choice', label: text, choices: [{ id: 'one', label: text }, { id: 'two', label: text }], help: text },
  ],
  requirements: [
    { id: 'given', condition: { match: 'all', tests: [{ fact: 'flag', is: true }] }, reason: text },
    { id: 'said', condition: { match: 'any', tests: [{ fact: 'size', compare: 'more-than', to: { number: 1 } }, { fact: 'pick', among: ['one'] }] } },
  ],
  examples: [
    { id: 'none', title: text, facts: { flag: false, size: 0, pick: 'two' }, expect: { allow: false, because: ['given', 'said'] } },
    { id: 'all', title: text, facts: { flag: true, size: 2, pick: text }, expect: { allow: false } },
  ],
})

const choiceWith = (text: string, index: number): ChoicePolicy => ({
  id: `choice-${index}`,
  title: text,
  topic: 'money',
  kind: 'choice',
  purpose: text,
  lead: text,
  outcomes: [
    { id: 'first', label: text },
    { id: 'second', label: `${text}!` },
  ],
  cases: [{ id: 'when', condition: { match: 'all', tests: [{ fact: 'flag', is: true }] }, outcome: 'first' }],
  otherwise: 'second',
  facts: [{ id: 'flag', type: 'yes-no', label: text, negative: text }],
  examples: [{ id: 'yes', title: text, facts: { flag: true }, expect: { outcome: 'first' } }],
})

const statementWith = (text: string, index: number): StatementPolicy => ({
  id: `statement-${index}`,
  title: text,
  topic: 'conduct',
  kind: 'statement',
  purpose: text,
  text,
})

const handbook = handbookOf(...HOSTILE.flatMap((text, index) => [permissionWith(text, index), choiceWith(text, index), statementWith(text, index)]))
handbook.organization.name = HOSTILE.join(' ')

describe('words from strangers', () => {
  const files = handbookToRego(handbook)

  it('never put a line break, or anything that hides, into the Rego', () => {
    const allowed = /^[\t\n\x20-\x7e -¬®-׿ࠀ- ‐-‧‰- ⁰-퟿豈-﷏ﷰ-﻾＀-�]*$/u
    for (const { path, text } of files) {
      if (path === '.manifest') continue
      const stripped = text.replace(/[\u{10000}-\u{10ffff}]/gu, '')
      expect(allowed.test(stripped), path).toBe(true)
    }
  })

  it('start no METADATA but the rules’ own, and the examples’', () => {
    for (const { path, text } of files) {
      if (path === '.manifest') continue
      const comments = text.split('\n').filter((line) => line.startsWith('#'))
      const starts = comments.filter((line) => line.slice(1).trim().startsWith('METADATA'))
      expect(starts.every((line) => line === '# METADATA'), path).toBe(true)
      // A policy's package and decision, and each rule that keeps its words in its own; a test's for each example, which keeps the example to be read back.
      const reading = text.split('\n').filter((line) => line.endsWith(' if said := rego.metadata.rule()')).length
      const expected = path.includes('/tests/') ? text.split('\n').filter((line) => /^test_[a-z0-9_]+ if \{$/.test(line)).length : 2 + reading
      expect(starts, path).toHaveLength(expected)
    }
  })

  it('pass opa check --strict, unchanged by opa fmt', async () => {
    await withFiles(files, async (dir) => {
      const check = await runOpa(['check', '--strict', dir])
      expect(check.stderr).toBe('')
      expect(check.code).toBe(0)
      expect((await runOpa(['fmt', '--list', dir])).stdout).toBe('')
    })
  })

  it('come back exactly, as titles, reasons and labels, and add no entrypoint of their own', async () => {
    const compiled = await compileHandbook(handbook)
    if (!compiled.archive) throw new Error('nothing compiled')
    const bundle = await readBundle(compiled.archive, { allowUnsigned: true })
    // Under a namespace made from its name, which is nothing but a name, whatever the name was.
    const namespace = namespaceOf(handbook.organization)
    expect(namespace).toMatch(/^[a-z][a-z0-9-]*$/)
    const deciding = HOSTILE.flatMap((_, index) => ['choice', 'permission', 'statement'].map((kind) => `handbook/${namespace}/policies/${kind}-${index}/decision`))
    expect(compiled.entrypoints).toEqual([...deciding].sort())
    expect(bundle.manifest.metadata).toEqual({ organization: handbook.organization.name.toWellFormed() })

    const disclosure = disclose(bundle)
    const evaluator = await openBundle(compiled.archive)
    for (const [index, text] of HOSTILE.entries()) {
      const title = text.toWellFormed()
      for (const kind of ['permission', 'choice', 'statement']) {
        const name = `handbook.${namespace}.policies.${kind}-${index}`
        const disclosed = disclosure.packages.find((candidate) => candidate.name === name)
        // The disclosure trims what it shows; the rest is exact.
        expect(disclosed?.title, name).toBe(title.trim())
      }
      // OPA read the METADATA the same way the disclosure did.
      const annotations = bundle.manifest.wasm!.find(({ entrypoint }) => entrypoint === `handbook/${namespace}/policies/permission-${index}/decision`)!.annotations![0]
      expect(annotations.title).toBe(title)
      const decision = disclosure.packages.find(({ name }) => name === `handbook.${namespace}.policies.permission-${index}`)!.decisions[0]
      expect(decision.description).toBe(String(annotations.description).trim())
      expect(annotations.custom).toEqual({ kind: 'permission', topic: 'membership', facts: ['flag', 'size', 'pick'] })

      const policy = handbook.policies[`permission-${index}`] as PermissionPolicy
      const no = evaluator.evaluate(policy.id, { flag: false, size: 0, pick: 'two' })
      expect(no).toEqual({
        kind: 'permission',
        allow: false,
        reasons: {
          given: reasonFor(policy.requirements[0], policy, { currency: 'USD' }).toWellFormed(),
          said: reasonFor(policy.requirements[1], policy, { currency: 'USD' }).toWellFormed(),
        },
        missing: [],
      })
      expect(evaluator.evaluate(policy.id, { flag: true, size: 2, pick: text })).toMatchObject({ allow: false, missing: ['pick'] })
      expect(evaluator.evaluate(`choice-${index}`, { flag: false })).toEqual({ kind: 'choice', outcome: 'second', label: `${text}!`.toWellFormed(), missing: [] })
    }
    // Only the examples whose choice is the stranger's words, which is no choice at all.
    const failed = runExamples(evaluator, handbook).filter(({ passed }) => !passed)
    expect(failed.map(({ policy, example }) => `${policy} ${example}`).sort()).toEqual(HOSTILE.map((_, index) => `permission-${index} all`).sort())
  })
})
