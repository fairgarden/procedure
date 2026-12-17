import { describe, expect, it } from 'vitest'
import { compileHandbook } from '../../lib/handbook/compile.ts'
import { openBundle } from '../../lib/handbook/evaluate.ts'
import { coverage, runExamples, suggestExamples } from '../../lib/handbook/examples.ts'
import type { ChoicePolicy, Handbook, PermissionPolicy } from '../../lib/handbook/model.ts'
import { handbookToRego } from '../../lib/handbook/rego.ts'
import { election, handbookOf, membership, purchases, runOpa, statement, withFiles } from './fixtures.ts'
import { referenceAnswer } from './reference.ts'

const adult = { age: 30, lives_nearby: true, works_nearby: false, student: false, dues: 20 }

/** Examples that pass, and examples that do not, each for its own reason. */
const tried = (): Handbook => {
  const member = membership()
  member.examples.push(
    { id: 'wrong_yes', title: 'Too young, said to be fine', facts: { ...adult, age: 16 }, expect: { allow: true } },
    { id: 'wrong_no', title: 'Fine, said not to be', facts: adult, expect: { allow: false } },
    { id: 'wrong_reason', title: 'Too young, said to be too far', facts: { ...adult, age: 16 }, expect: { allow: false, because: ['nearby'] } },
    { id: 'too_many', title: 'Too young, said to be far too', facts: { ...adult, age: 16 }, expect: { allow: false, because: ['old_enough', 'nearby'] } },
    { id: 'both', title: 'Young and far', facts: { ...adult, age: 16, lives_nearby: false }, expect: { allow: false, because: ['nearby', 'old_enough'] } },
    { id: 'unsaid', title: 'Nobody said how old', facts: { ...adult, age: undefined as never }, expect: { allow: false } }
  )
  const buy = purchases()
  buy.examples.push(
    { id: 'big', title: 'A big one', facts: { cost: 9000, budgeted: true }, expect: { outcome: 'board' } },
    { id: 'budgeted', title: 'In the budget', facts: { cost: 600, budgeted: true }, expect: { outcome: 'board' } }
  )
  const none: ChoicePolicy = { ...purchases(), id: 'unanswered', otherwise: undefined, examples: [{ id: 'huge', title: 'Huge', facts: { cost: 9000, budgeted: false }, expect: { outcome: 'members' } }] }
  return handbookOf(member, buy, none, statement())
}

describe('running examples', () => {
  it('passes each that gets the answer it expects, and says how the rest differ', async () => {
    const handbook = tried()
    const compiled = await compileHandbook(handbook)
    if (!compiled.archive) throw new Error('nothing compiled')
    const results = runExamples(await openBundle(compiled.archive), handbook)
    expect(results.map(({ policy, example, passed, difference }) => ({ policy, example, passed, difference }))).toEqual([
      { policy: 'becoming_a_member', example: 'adult_neighbor', passed: true, difference: undefined },
      { policy: 'becoming_a_member', example: 'teen', passed: true, difference: undefined },
      { policy: 'becoming_a_member', example: 'wrong_yes', passed: false, difference: 'It says no, where the example says yes: (a) stands in the way.' },
      { policy: 'becoming_a_member', example: 'wrong_no', passed: false, difference: 'It says yes, where the example says no.' },
      { policy: 'becoming_a_member', example: 'wrong_reason', passed: false, difference: 'It says no because of (a), where the example says because of (b).' },
      { policy: 'becoming_a_member', example: 'too_many', passed: false, difference: 'It says no because of (a), where the example says because of (a) and (b).' },
      { policy: 'becoming_a_member', example: 'both', passed: true, difference: undefined },
      { policy: 'becoming_a_member', example: 'unsaid', passed: false, difference: "It cannot decide without knowing the applicant's age." },
      { policy: 'purchases', example: 'small_one', passed: true, difference: undefined },
      { policy: 'purchases', example: 'big', passed: false, difference: 'It answers the members, where the example expects the board.' },
      { policy: 'purchases', example: 'budgeted', passed: true, difference: undefined },
      { policy: 'unanswered', example: 'huge', passed: false, difference: 'It gives no answer, where the example expects the members.' },
    ])
    expect(results[0].answer).toEqual({ kind: 'permission', allow: true, reasons: {}, missing: [] })
  })

  it('agrees with opa test on the same examples', async () => {
    const handbook = tried()
    const compiled = await compileHandbook(handbook)
    if (!compiled.archive) throw new Error('nothing compiled')
    const passed = new Map(runExamples(await openBundle(compiled.archive), handbook).map(({ policy, example, passed }) => [`${policy} ${example}`, passed]))
    const tested = await withFiles(handbookToRego(handbook), async (dir) => {
      const run = await runOpa(['test', '--format', 'json', dir])
      return JSON.parse(run.stdout) as Array<{ package: string; name: string; fail?: boolean; error?: unknown }>
    })
    const verdicts = new Map(
      tested.map((test) => [`${test.package.replace(/^data\.handbook\.tests\.(.*)_test$/, '$1')} ${test.name.replace(/^test_/, '')}`, !test.fail && !test.error])
    )
    // The one that was put together has examples of its own, which nobody wrote.
    for (const key of verdicts.keys()) if (key.startsWith('who_does_what ')) verdicts.delete(key)
    expect(verdicts).toEqual(passed)
  })

  it('cannot ask a policy the bundle does not have', async () => {
    const compiled = await compileHandbook(handbookOf(purchases()))
    if (!compiled.archive) throw new Error('nothing compiled')
    const [result] = runExamples(await openBundle(compiled.archive), handbookOf(membership()))
    expect(result).toMatchObject({ passed: false, answer: null, difference: 'It could not be asked: There is no becoming_a_member policy to ask.' })
  })
})

describe('coverage', () => {
  it('lists the answers and requirements no example shows yet', () => {
    expect(coverage(membership())).toEqual({ kind: 'permission', answers: [], requirements: ['nearby', 'paid'], complete: false })
    expect(coverage({ ...membership(), examples: [] })).toEqual({
      kind: 'permission',
      answers: ['allow', 'deny'],
      requirements: ['old_enough', 'nearby', 'paid'],
      complete: false,
    })
    // Shown alone by its facts, though the example does not name it.
    const shown = membership()
    shown.examples.push(
      { id: 'far', title: 'Far', facts: { ...adult, lives_nearby: false }, expect: { allow: false } },
      { id: 'poor', title: 'Poor', facts: { ...adult, dues: 1 }, expect: { allow: false, because: ['paid'] } }
    )
    expect(coverage(shown)).toEqual({ kind: 'permission', answers: [], requirements: [], complete: true })
    expect(coverage(purchases())).toEqual({ kind: 'choice', outcomes: ['board', 'members'], complete: false })
    expect(coverage(statement())).toEqual({ kind: 'statement', complete: true })
  })
})

describe('suggestions', () => {
  const values = (suggestions: ReturnType<typeof suggestExamples>, id: string) => suggestions.map(({ facts }) => facts[id])

  it('try everything met, each requirement alone, and the edges of each comparison, with no answer', () => {
    const policy: PermissionPolicy = { ...membership(), examples: [] }
    const suggestions = suggestExamples(policy)
    expect(suggestions.length).toBeGreaterThan(5)
    expect(suggestions.length).toBeLessThanOrEqual(12)
    for (const suggestion of suggestions) {
      expect(Object.keys(suggestion)).toEqual(['title', 'facts'])
      expect(Object.keys(suggestion.facts)).toEqual(policy.facts.map(({ id }) => id))
      expect(suggestion.title.length).toBeGreaterThan(0)
      expect(suggestion.title.length).toBeLessThanOrEqual(200)
    }
    const [first] = suggestions
    expect(referenceAnswer(policy, first.facts)).toMatchObject({ allow: true })
    expect(values(suggestions, 'age')).toEqual(expect.arrayContaining([17, 18]))
    expect(values(suggestions, 'dues')).toEqual(expect.arrayContaining([12.49, 12.5]))
    expect(suggestions.find(({ facts }) => facts.age === 17)!.title).toBe("The applicant's age is 17 years")
    // Only (b) in the way: neither lives nor works nearby.
    const far = suggestions.find(({ facts }) => !facts.lives_nearby && !facts.works_nearby)!
    expect(referenceAnswer(policy, far.facts)).toMatchObject({ allow: false, reasons: { nearby: expect.any(String) } })
    expect(Object.keys((referenceAnswer(policy, far.facts) as { reasons: object }).reasons)).toEqual(['nearby'])
    // (c) excused: a student who paid too little.
    expect(suggestions.some(({ facts }) => facts.student === true && (facts.dues as number) < 12.5)).toBe(true)
    expect(suggestExamples(policy)).toEqual(suggestions)
  })

  it('try a share at and just under a round number of votes', () => {
    const suggestions = suggestExamples(election())
    const tried = suggestions.filter(({ facts }) => facts.votes_cast === 30).map(({ facts }) => facts.votes_for)
    expect(tried).toEqual(expect.arrayContaining([19, 20]))
  })

  it('try each case, the otherwise, and the edges of each amount', () => {
    const policy = { ...purchases(), examples: [] }
    const suggestions = suggestExamples(policy)
    const outcomes = suggestions.map(({ facts }) => (referenceAnswer(policy, facts) as { outcome: string }).outcome)
    expect(outcomes.slice(0, 3)).toEqual(['treasurer', 'board', 'members'])
    expect(values(suggestions, 'cost')).toEqual(expect.arrayContaining([500, 500.01, 5000, 5000.01]))
    expect(suggestions.find(({ facts }) => facts.cost === 500.01)!.title).toMatch(/\$500\.01/)
  })

  it('leave out what an example already shows', () => {
    const before = suggestExamples({ ...membership(), examples: [] })
    const after = suggestExamples(membership())
    // An adult neighbor shows everything met; a 17-year-old, the edge below 18.
    expect(after.some(({ facts }) => facts.age === 17)).toBe(false)
    expect(after.map(({ facts }) => JSON.stringify(facts))).not.toContain(JSON.stringify(before[0].facts))
    expect(after.map(({ facts }) => facts.age)).toContain(18)
    const keys = new Set(membership().examples.map(({ facts }) => JSON.stringify(facts)))
    expect(after.some(({ facts }) => keys.has(JSON.stringify(facts)))).toBe(false)
  })

  it('are never more than twelve, and none for a statement', () => {
    const many: PermissionPolicy = {
      ...membership(),
      examples: [],
      requirements: Array.from({ length: 30 }, (_, index) => ({
        id: `r${index}`,
        condition: { match: 'all' as const, tests: [{ fact: 'age', compare: 'at_least' as const, to: { number: index } }] },
      })),
    }
    expect(suggestExamples(many)).toHaveLength(12)
    expect(suggestExamples(statement())).toEqual([])
  })
})
