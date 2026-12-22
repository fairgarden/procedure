import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { compileHandbook } from '../../lib/handbook/compile.ts'
import { EvaluationError, openBundle, type Evaluator } from '../../lib/handbook/evaluate.ts'
import type { ChoicePolicy, PermissionPolicy } from '../../lib/handbook/model.ts'
import { election, handbookOf, membership, purchases, runOpa, withFiles } from './fixtures.ts'
import { referenceAnswer } from './reference.ts'

/** Shares, with every way of comparing. */
const shares = (): PermissionPolicy => ({
  ...election(),
  id: 'shares',
  facts: [
    { id: 'part', type: 'number', label: 'the part' },
    { id: 'whole', type: 'number', label: 'the whole' },
    { id: 'spent', type: 'money', label: 'the amount spent' },
    { id: 'budget', type: 'money', label: 'the budget' },
  ],
  requirements: [
    { id: 'majority', condition: { match: 'all', tests: [{ fact: 'part', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'whole' } } }] } },
    { id: 'two-thirds', condition: { match: 'all', tests: [{ fact: 'part', compare: 'at-least', to: { share: { numerator: 2, denominator: 3, of: 'whole' } } }] } },
    { id: 'exactly', condition: { match: 'all', tests: [{ fact: 'part', compare: 'equals', to: { share: { numerator: 2, denominator: 3, of: 'whole' } } }] } },
    { id: 'third', condition: { match: 'all', tests: [{ fact: 'spent', compare: 'at-most', to: { share: { numerator: 1, denominator: 3, of: 'budget' } } }] } },
    { id: 'under', condition: { match: 'all', tests: [{ fact: 'spent', compare: 'less-than', to: { fact: 'budget' } }] } },
  ],
})

const unanswered = (): ChoicePolicy => ({ ...purchases(), id: 'unanswered', otherwise: undefined })

let evaluator: Evaluator
const ask = (policy: string, facts: Record<string, unknown>) => evaluator.evaluate(policy, facts)
const unmet = (policy: string, facts: Record<string, unknown>) => Object.keys((ask(policy, facts) as { reasons: object }).reasons)

beforeAll(async () => {
  const compiled = await compileHandbook(handbookOf(membership(), purchases(), election(), shares(), unanswered()))
  if (!compiled.archive) throw new Error('nothing compiled')
  evaluator = await openBundle(compiled.archive)
})

const adult = { age: 30, 'lives-nearby': true, 'works-nearby': false, student: false, dues: 20 }

describe('a compiled policy', () => {
  it('says which policies it has, and which revision it is', () => {
    expect(evaluator.policies).toEqual(['amending', 'becoming-a-member', 'purchases', 'shares', 'unanswered', 'who-does-what'])
    expect(evaluator.revision).toMatch(/^[0-9a-f]{12}$/)
    expect(evaluator.disclosure.revision).toBe(evaluator.revision)
  })

  it('answers as the model says', () => {
    expect(ask('becoming-a-member', adult)).toEqual({ kind: 'permission', allow: true, reasons: {}, missing: [] })
    expect(ask('becoming-a-member', { ...adult, age: 17, 'lives-nearby': false })).toEqual({
      kind: 'permission',
      allow: false,
      reasons: { 'old-enough': "The applicant's age must be at least 18 years.", nearby: 'Only neighbors may join.' },
      missing: [],
    })
    expect(ask('purchases', { cost: 600, budgeted: true })).toEqual({ kind: 'choice', outcome: 'board', label: 'the board', missing: [], authority: null })
  })
})

describe('facts it cannot use', () => {
  it('are missing when absent, and then the answer is no', () => {
    expect(ask('becoming-a-member', {})).toEqual({
      kind: 'permission',
      allow: false,
      reasons: {},
      missing: ['age', 'lives-nearby', 'works-nearby', 'student', 'dues'],
    })
    expect(ask('purchases', {})).toEqual({ kind: 'choice', outcome: null, label: null, missing: ['cost', 'budgeted'], authority: null })
  })

  it('are missing when of the wrong type, though Rego would compare a string with a number', () => {
    // In Rego a string is greater than every number: "18" >= 18 holds.
    for (const age of ['18', '100', true, null, [18], { years: 18 }]) {
      expect(ask('becoming-a-member', { ...adult, age }), JSON.stringify(age)).toMatchObject({ allow: false, missing: ['age'] })
    }
    for (const yes of ['true', 1, 0, null, 'yes']) {
      expect(ask('becoming-a-member', { ...adult, 'lives-nearby': yes }), JSON.stringify(yes)).toMatchObject({ allow: false, missing: ['lives-nearby'] })
    }
    // "abc" > 500, so without the check it would pass the treasurer by and land on the members.
    expect(ask('purchases', { cost: 'abc', budgeted: false })).toEqual({ kind: 'choice', outcome: null, label: null, missing: ['cost'], authority: null })
  })

  it('are missing when a choice is not one of the choices', () => {
    for (const kind of ['gala', 'Board', '', 7, true]) {
      expect(ask('amending', { 'votes-for': 30, 'votes-cast': 30, kind }), JSON.stringify(kind)).toMatchObject({ allow: false, missing: ['kind'] })
    }
  })

  it('never meet a requirement through a not over nothing', () => {
    // "the kind of meeting is not a board meeting": with no kind, `not kind in {...}` would hold.
    expect(ask('amending', { 'votes-for': 30, 'votes-cast': 30 })).toEqual({ kind: 'permission', allow: false, reasons: {}, missing: ['kind'] })
    expect(ask('amending', { 'votes-for': 30, 'votes-cast': 30, kind: 'board' })).toMatchObject({ allow: false, reasons: { 'members-meeting': expect.any(String) } })
  })

  it('never excuse a requirement', () => {
    // Paid too little, and whether a student is not known: no.
    expect(ask('becoming-a-member', { ...adult, dues: 5, student: undefined })).toMatchObject({ allow: false, missing: ['student'] })
    expect(ask('becoming-a-member', { ...adult, dues: 5, student: 'true' })).toMatchObject({ allow: false, missing: ['student'] })
    expect(ask('becoming-a-member', { ...adult, dues: 5, student: true })).toMatchObject({ allow: true })
    expect(ask('becoming-a-member', { ...adult, dues: 5, student: false })).toMatchObject({ allow: false, reasons: { paid: expect.any(String) } })
  })

  it('are ignored when they are not facts of the policy at all', () => {
    const tricky = JSON.parse('{"__proto__": {"age": 30}, "constructor": 1, "age": 30, "lives-nearby": true, "works-nearby": false, "student": false, "dues": 20, "extra": {"deep": [1,2,3]}}')
    expect(ask('becoming-a-member', tricky)).toMatchObject({ allow: true })
    expect(ask('becoming-a-member', { ...adult, age: 'x'.repeat(100_000) })).toMatchObject({ missing: ['age'] })
  })
})

describe('shares', () => {
  const cases: Array<[number, number, string[]]> = [
    // part, whole, and which of majority, two-thirds, exactly are not met
    [20, 30, []],
    [19.99, 30, ['two-thirds', 'exactly']],
    [20.01, 30, ['exactly']],
    [200.02, 300.03, []],
    [200.01, 300.03, ['two-thirds', 'exactly']],
    [0.02, 0.03, []],
    [2, 3, []],
    [1.99, 3, ['two-thirds', 'exactly']],
    [5, 10, ['majority', 'two-thirds', 'exactly']],
    [5.01, 10, ['two-thirds', 'exactly']],
    [5, 10.01, ['majority', 'two-thirds', 'exactly']],
    [6, 10, ['two-thirds', 'exactly']],
    [2e15, 3e15, []],
    [2e15 - 1, 3e15, ['two-thirds', 'exactly']],
    [0, 0, ['majority']],
    [-2, -3, ['majority']],
  ]

  it.each(cases)('are exact on the boundary: %s of %s', (part, whole, expected) => {
    const facts = { part, whole, spent: 1, budget: 3 }
    expect(unmet('shares', facts).sort()).toEqual([...expected].sort())
    expect(ask('shares', facts)).toEqual(referenceAnswer(shares(), facts))
  })

  it('of money, to the cent', () => {
    expect(unmet('shares', { part: 20, whole: 30, spent: 33.33, budget: 100 })).toEqual([])
    expect(unmet('shares', { part: 20, whole: 30, spent: 33.34, budget: 100 })).toEqual(['third'])
    expect(unmet('shares', { part: 20, whole: 30, spent: 100, budget: 100 })).toEqual(['third', 'under'])
    expect(unmet('shares', { part: 20, whole: 30, spent: 99.99, budget: 100 })).toEqual(['third'])
  })
})

describe('a choice', () => {
  it('takes the first case that fits', () => {
    expect(ask('purchases', { cost: 100, budgeted: true })).toMatchObject({ outcome: 'treasurer', label: 'the treasurer' })
    expect(ask('purchases', { cost: 500, budgeted: false })).toMatchObject({ outcome: 'treasurer' })
    expect(ask('purchases', { cost: 500.01, budgeted: false })).toMatchObject({ outcome: 'members' })
    expect(ask('purchases', { cost: 5000, budgeted: true })).toMatchObject({ outcome: 'board' })
    expect(ask('purchases', { cost: 5000.01, budgeted: true })).toMatchObject({ outcome: 'members', label: 'the members' })
  })

  it('has no answer when none fits and there is no otherwise, or a fact is missing', () => {
    expect(ask('unanswered', { cost: 6000, budgeted: true })).toMatchObject({ kind: 'choice', outcome: null, label: null, missing: [] })
    // The first case would fit whatever the budget, but nothing is decided without every fact.
    expect(ask('purchases', { cost: 100 })).toEqual({ kind: 'choice', outcome: null, label: null, missing: ['budgeted'], authority: null })
  })
})

describe('asking', () => {
  it('a policy it does not have, or with facts that are not an object, is an error', () => {
    for (const policy of ['nobody', '__proto__', 'constructor', 'toString', '']) {
      expect(() => ask(policy, {}), policy).toThrow(EvaluationError)
    }
    for (const facts of [null, [], 'age', 18]) {
      expect(() => evaluator.evaluate('purchases', facts as never)).toThrow(EvaluationError)
    }
  })

  it('many at once gives each its own answer', async () => {
    const asked = Array.from({ length: 400 }, (_, index) => ({
      policy: index % 2 ? 'becoming-a-member' : 'purchases',
      facts: index % 2 ? { ...adult, age: index % 40, dues: index % 25 } : { cost: index * 13.37, budgeted: index % 3 === 0 },
    }))
    const alone = asked.map(({ policy, facts }) => ask(policy, facts))
    const together = await Promise.all(
      asked.map(async ({ policy, facts }, index) => {
        await new Promise((resolve) => setTimeout(resolve, index % 7))
        return ask(policy, facts)
      })
    )
    expect(together).toEqual(alone)
  })

  it('a bundle that is not one is an error', async () => {
    await expect(openBundle(new Uint8Array([1, 2, 3]))).rejects.toThrow(EvaluationError)
  })
})

describe('an answer that is not one', () => {
  it('is an error, never a yes', async () => {
    const liars = {
      'yes-with-reasons': '{"allow": true, "reasons": {"x": "no"}, "missing": []}',
      'yes-with-missing': '{"allow": true, "reasons": {}, "missing": ["x"]}',
      'yes-as-text': '{"allow": "yes", "reasons": {}, "missing": []}',
      'more-than-an-answer': '{"allow": true, "reasons": {}, "missing": [], "admin": true}',
      'reasons-not-words': '{"allow": false, "reasons": {"x": 1}, "missing": []}',
      nothing: '{"allow": true, "reasons": {}, "missing": []} if input.never',
    }
    const files = [
      { path: '.manifest', text: '{"roots": ["handbook"]}' },
      ...Object.entries(liars).map(([id, value]) => ({
        path: `handbook/policies/${id}.rego`,
        text: `package handbook.policies["${id}"]\n\n# METADATA\n# entrypoint: true\n# custom:\n#   kind: permission\ndecision := ${value}\n`,
      })),
      {
        path: 'handbook/policies/choice-with-missing.rego',
        text: 'package handbook.policies["choice-with-missing"]\n\n# METADATA\n# entrypoint: true\n# custom:\n#   kind: choice\ndecision := {"outcome": "x", "label": "X", "missing": ["a"]}\n',
      },
      {
        path: 'handbook/policies/choice-as-permission.rego',
        text: 'package handbook.policies["choice-as-permission"]\n\n# METADATA\n# entrypoint: true\n# custom:\n#   kind: choice\ndecision := {"allow": true, "reasons": {}, "missing": []}\n',
      },
    ]
    const archive = await withFiles(files, async (dir) => {
      const built = await runOpa(['build', '--bundle', '--target', 'wasm', '--output', 'bundle.tar.gz', '.'], dir)
      expect(built.stderr).toBe('')
      return readFile(path.join(dir, 'bundle.tar.gz'))
    })
    const liar = await openBundle(archive)
    expect(liar.policies).toHaveLength(Object.keys(liars).length + 2)
    for (const id of liar.policies) expect(() => liar.evaluate(id, {}), id).toThrow(EvaluationError)
  })
})

describe('documents with a great deal to say', () => {
  it('open, and answer, however many words they have', async () => {
    // Past what a small memory holds, as an organization's with a parent's beside it are.
    const words = 'Everybody who comes is welcome. '.repeat(200).trim()
    const statements = Array.from({ length: 70 }, (_, index) => ({ id: `saying-${index}`, title: `Saying ${index}`, topic: 'other' as const, kind: 'statement' as const, text: `${words} ${index}.` }))
    const { archive } = await compileHandbook(handbookOf(...statements))
    const evaluator = await openBundle(archive!)
    for (const { id, text } of [statements[0], statements.at(-1)!]) expect(evaluator.evaluate(id, {})).toMatchObject({ kind: 'statement', statement: text })
  }, 60_000)
})

