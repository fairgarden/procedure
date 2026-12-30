import { describe, expect, it } from 'vitest'
import { check } from '../../lib/handbook/checks.ts'
import { changesBetween } from '../../lib/handbook/changes.ts'
import { heldTo, withDecided } from '../../lib/handbook/correcting.ts'
import { mergeHandbooks, settledTogether, type Conflict, type Side } from '../../lib/handbook/merge.ts'
import { emptyHandbook, type ChoicePolicy, type Condition, type Handbook } from '../../lib/handbook/model.ts'
import { random, type Random } from './random.ts'
import { referenceAnswer } from './reference.ts'

/**
 * A rule that two changed is one of theirs or the other's, whole, whatever
 * either did to it: held to with many changes made up of what somebody does to
 * a rule, by themselves and together.
 */

const COSTS = [50, 250, 250.01, 400, 900, 900.01, 1000, 1800, 1800.01, 5000]
const condition = (r: Random): Condition => ({
  match: r.chance(0.8) ? 'all' : 'any',
  tests: [{ fact: 'cost', compare: r.pick(['at-most', 'less-than'] as const), to: { number: r.pick(COSTS) } }, ...(r.chance(0.5) ? [{ fact: 'planned', is: r.chance(0.7) }] : [])],
})

/** Who approves spending, with examples that go up to each limit and past it. */
const spending = (): ChoicePolicy =>
  shown({
    id: 'spending',
    title: 'Who approves spending',
    topic: 'money',
    kind: 'choice',
    lead: 'An expense is approved by',
    facts: [
      { id: 'cost', type: 'money', label: 'the cost of it' },
      { id: 'planned', type: 'yes-no', label: 'it is in the budget', negative: 'it is not in the budget' },
    ],
    outcomes: [
      { id: 'treasurer', label: 'the treasurer' },
      { id: 'committee', label: 'the committee' },
      { id: 'membership', label: 'the members' },
    ],
    cases: [
      { id: 'small', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { number: 250 } }] }, outcome: 'treasurer' },
      { id: 'planned', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { number: 1000 } }, { fact: 'planned', is: true }] }, outcome: 'committee' },
    ],
    otherwise: 'membership',
    examples: [],
  })

/** With examples that show what it comes to by now, as somebody who changes a rule leaves it. */
function shown(policy: ChoicePolicy, r?: Random): ChoicePolicy {
  const costs = [...new Set([30, ...policy.cases.flatMap(({ condition: { tests } }) => tests.flatMap((test) => ('to' in test && 'number' in test.to ? [test.to.number, test.to.number + 0.01] : [])))])]
  const examples = costs.flatMap((cost, index) => {
    const facts = { cost, planned: r ? r.chance(0.5) : true }
    const answer = referenceAnswer(policy, facts)
    return answer.kind === 'choice' && answer.outcome !== null ? [{ id: `at-${index}`, title: `Example ${index}`, facts, expect: { outcome: answer.outcome } }] : []
  })
  return { ...policy, examples }
}

/** What somebody does to a rule. */
const EDITS: ((policy: ChoicePolicy, r: Random) => void)[] = [
  (policy, r) => void (r.pick(policy.cases).condition = condition(r)),
  (policy, r) => void (r.pick(policy.cases).outcome = r.pick(policy.outcomes).id),
  (policy, r) => {
    const id = r.pick(['third', 'fourth'])
    if (!policy.cases.some((one) => one.id === id)) policy.cases.push({ id, condition: condition(r), outcome: r.pick(policy.outcomes).id })
  },
  (policy) => void (policy.cases.length > 1 && policy.cases.pop()),
  (policy) => void policy.cases.reverse(),
  (policy, r) => void (policy.otherwise = r.pick(policy.outcomes).id),
  (policy, r) => void (r.pick(policy.outcomes).label = r.pick(['the board', 'the officers'])),
  (policy, r) => void (policy.lead = r.pick(['A purchase is approved by', 'It is approved by'])),
  (policy, r) => void (policy.facts[1].label = r.pick(['it was planned for', 'it is in the budget for the year'])),
  (policy, r) => void (policy.readers = r.pick(['members', 'terms'] as const)),
]
const having = (policy: ChoicePolicy): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  policies: { spending: policy },
  pnp: { changes: { approvals: 1 }, chapters: [{ id: 'money', title: 'Money', policies: ['spending'], procedures: [] }] },
})
const changed = (r: Random): Handbook => {
  const policy = spending()
  for (let left = r.between(1, 3); left > 0; left -= 1) r.pick(EDITS)(policy, r)
  if (r.chance(0.3)) policy.title = r.pick(['Who can spend', 'Approving what we spend'])
  if (r.chance(0.3)) policy.notes = r.pick(['Keep the receipt.', 'Ask early.'])
  return having(shown(policy, r))
}
const BESIDE = ['title', 'purpose', 'notes', 'topic']
const ruleOf = ({ policies }: Handbook) => Object.fromEntries(Object.entries(policies.spending).filter(([key, value]) => !BESIDE.includes(key) && value !== undefined))
const examplesHold = ({ policies }: Handbook) => {
  const policy = policies.spending as ChoicePolicy
  return policy.examples.every(({ facts, expect: { outcome } }) => (referenceAnswer(policy, facts) as { outcome: string | null }).outcome === outcome)
}
const all = (conflicts: readonly Conflict[], side: Side) => Object.fromEntries(conflicts.map(({ at }) => [at, side]))

/** Two changes of one rule that go against each other in it. */
const pairs = (seed: number, count: number) => {
  const r = random(seed)
  const found: { mine: Handbook; theirs: Handbook; conflicts: Conflict[] }[] = []
  for (let tries = 0; found.length < count && tries < count * 10; tries += 1) {
    const [mine, theirs] = [changed(r), changed(r)]
    const { conflicts } = mergeHandbooks(having(spending()), mine, theirs)
    if (settledTogether(conflicts).some(({ inRule }) => inRule)) found.push({ mine, theirs, conflicts })
  }
  expect(found).toHaveLength(count)
  return found
}

describe('a rule that both changed', () => {
  it.each([1, 2, 3])('is exactly the one or exactly the other, as somebody chose, and its examples hold (seed %i)', async (seed) => {
    const some = pairs(seed, 200)
    for (const { mine, theirs, conflicts } of some) {
      for (const [side, chosen] of [['mine', mine], ['theirs', theirs]] as const) {
        const { handbook, conflicts: left } = mergeHandbooks(having(spending()), mine, theirs, all(conflicts, side))
        expect(left).toEqual([])
        expect(ruleOf(handbook)).toEqual(ruleOf(chosen))
        expect(examplesHold(handbook)).toBe(true)
      }
      // Until somebody says, it is the draft's, and as whole.
      const { handbook } = mergeHandbooks(having(spending()), mine, theirs)
      expect(ruleOf(handbook)).toEqual(ruleOf(mine))
    }
    // The checks that a draft has to pass say the same.
    for (const { mine, theirs, conflicts } of some.slice(0, 3)) {
      for (const side of ['mine', 'theirs'] as const) {
        const { report } = await check(mergeHandbooks(having(spending()), mine, theirs, all(conflicts, side)).handbook)
        expect(report.examples.filter(({ passed }) => !passed)).toEqual([])
      }
    }
  })

  it('has its title, its notes and what it is for chosen each by itself', () => {
    const change = (title: string, notes: string, most: number): Handbook => {
      const policy = spending()
      Object.assign(policy, { title, notes })
      policy.cases[1].condition = { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { number: most } }] }
      return having(shown(policy))
    }
    const [mine, theirs] = [change('Who can spend', 'Keep the receipt.', 900), change('Approving what we spend', 'Ask early.', 1800)]
    const { conflicts } = mergeHandbooks(having(spending()), mine, theirs)
    const [rule, ...beside] = settledTogether(conflicts).sort((one) => (one.inRule ? -1 : 1))
    expect(rule).toMatchObject({ at: 'policies/spending.json', inRule: true })
    expect(beside.map(({ at }) => at)).toEqual(['policies/spending.json/title', 'policies/spending.json/notes'])
    const { handbook, conflicts: left } = mergeHandbooks(having(spending()), mine, theirs, { ...all(rule.conflicts, 'theirs'), 'policies/spending.json/title': 'mine', 'policies/spending.json/notes': 'theirs' })
    expect(left).toEqual([])
    expect(handbook.policies.spending).toEqual({ ...theirs.policies.spending, title: 'Who can spend' })
  })

  it('is not settled by an answer that is not about all of it, or that takes a part from each', () => {
    const { mine, theirs, conflicts } = pairs(4, 200).find((pair) => pair.conflicts.filter(({ at }) => !BESIDE.includes(at.split('/')[2])).length > 1)!
    const inRule = settledTogether(conflicts).find((choice) => choice.inRule)!.conflicts
    const [first, ...others] = inRule
    for (const settled of [all([first], 'theirs'), { ...all(others, 'theirs'), [first.at]: 'mine' as const }]) {
      const { handbook, conflicts: left } = mergeHandbooks(having(spending()), mine, theirs, { ...all(conflicts, 'mine'), ...Object.fromEntries(inRule.map(({ at }) => [at, undefined!])), ...settled })
      expect(left.map(({ at }) => at)).toEqual(inRule.map(({ at }) => at))
      expect(ruleOf(handbook)).toEqual(ruleOf(mine))
    }
  })

  it('keeps nothing of what was decided, once somebody chose what is in force', () => {
    for (const { mine, theirs, conflicts } of pairs(5, 100)) {
      const base = having(spending())
      const chosen = mergeHandbooks(base, mine, theirs, all(conflicts, 'theirs')).handbook
      const decided = { before: base, after: mine }
      const held = heldTo(decided, { before: theirs, after: chosen }, { alone: true })
      expect(held.is).toBe(true)
      expect(changesBetween(withDecided(decided, { before: theirs, after: chosen }, { alone: true }), chosen)).toEqual([])
      // What was decided goes back in whole, or not at all.
      expect(ruleOf(withDecided(decided, { before: theirs, after: mine }, { alone: true }))).toEqual(ruleOf(mine))
    }
  })
})
