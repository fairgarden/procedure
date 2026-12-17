import { describe, expect, it } from 'vitest'
import { compileHandbook } from '../../lib/handbook/compile.ts'
import { openBundle } from '../../lib/handbook/evaluate.ts'
import type { ChoicePolicy, Comparison, Condition, DecidingPolicy, Fact, PermissionPolicy, Quantity, Test } from '../../lib/handbook/model.ts'
import { handbookToRego, regoProblems } from '../../lib/handbook/rego.ts'
import { handbookOf, runOpa, withFiles } from './fixtures.ts'
import { referenceAnswer } from './reference.ts'

/**
 * Many random policies, each asked many random situations: the compiled
 * WebAssembly has to answer exactly as the reference reading of the model
 * does, and opa's own evaluator has to agree when the answers are examples.
 * Whatever the policy, opa fmt has nothing to change in its Rego.
 */

const random = (seed: number) => {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]
  const chance = (p: number) => next() < p
  const between = (low: number, high: number) => low + Math.floor(next() * (high - low + 1))
  return { next, pick, chance, between }
}

type Random = ReturnType<typeof random>

const COMPARISONS: Comparison[] = ['at_least', 'more_than', 'at_most', 'less_than', 'equals']
const CONSTANTS = [0, 1, 2, 3, 10, 18, 0.5, 12.5, 99.99, 500, -1, 1e15, 0.01]
const SHARES = [
  [1, 2],
  [2, 3],
  [1, 3],
  [3, 4],
  [50, 100],
  [3, 1],
  [7, 12],
  [1, 1],
  [4, 6],
] as const

const makeFacts = (r: Random): Fact[] => {
  const count = r.between(1, 6)
  return Array.from({ length: count }, (_, index): Fact => {
    const id = `f${index}`
    switch (r.pick(['yes_no', 'number', 'money', 'choice'] as const)) {
      case 'yes_no':
        return { id, type: 'yes_no', label: `${id} holds`, negative: `${id} does not hold` }
      case 'number':
        return { id, type: 'number', label: `the ${id}`, unit: r.chance(0.5) ? 'days' : undefined }
      case 'money':
        return { id, type: 'money', label: `the ${id}` }
      case 'choice':
        return { id, type: 'choice', label: `the ${id}`, choices: Array.from({ length: r.between(2, 4) }, (_, n) => ({ id: `c${n}`, label: `choice ${n}` })) }
    }
  })
}

const numeric = (facts: Fact[]) => facts.filter((fact) => fact.type === 'number' || fact.type === 'money')

const makeTest = (r: Random, facts: Fact[]): Test => {
  const fact = r.pick(facts)
  if (fact.type === 'yes_no') return { fact: fact.id, is: r.chance(0.5) }
  if (fact.type === 'choice') {
    const among = fact.choices.filter(() => r.chance(0.5)).map(({ id }) => id)
    return { fact: fact.id, among: among.length > 0 ? among : [fact.choices[0].id], ...(r.chance(0.4) ? { not: true } : {}) }
  }
  const others = numeric(facts)
  const kind = r.next()
  let to: Quantity
  if (kind < 0.5) to = { number: r.pick(CONSTANTS) }
  else if (kind < 0.7) to = { fact: r.pick(others).id }
  else {
    const [numerator, denominator] = r.pick(SHARES)
    to = { share: { numerator, denominator, of: r.pick(others).id } }
  }
  return { fact: fact.id, compare: r.pick(COMPARISONS), to }
}

const makeCondition = (r: Random, facts: Fact[]): Condition => ({
  match: r.chance(0.5) ? 'all' : 'any',
  tests: Array.from({ length: r.chance(0.08) ? 0 : r.between(1, 3) }, () => makeTest(r, facts)),
})

const makePolicy = (r: Random, index: number): DecidingPolicy => {
  const facts = makeFacts(r)
  const base = { id: `p${index}`, title: `Policy ${index}`, topic: 'other' as const, facts, examples: [] }
  if (r.chance(0.5)) {
    const policy: PermissionPolicy = {
      ...base,
      kind: 'permission',
      subject: 'Someone',
      action: 'do it',
      requirements: Array.from({ length: r.between(0, 5) }, (_, n) => ({
        id: `r${n}`,
        condition: makeCondition(r, facts),
        ...(r.chance(0.3) ? { unless: makeCondition(r, facts) } : {}),
        ...(r.chance(0.3) ? { reason: `Reason ${n}` } : {}),
      })),
    }
    return policy
  }
  const outcomes = Array.from({ length: r.between(1, 3) }, (_, n) => ({ id: `o${n}`, label: `outcome ${n}` }))
  const policy: ChoicePolicy = {
    ...base,
    kind: 'choice',
    lead: 'The answer is',
    outcomes,
    cases: Array.from({ length: r.between(0, 4) }, (_, n) => ({ id: `k${n}`, condition: makeCondition(r, facts), outcome: r.pick(outcomes).id })),
    ...(r.chance(0.7) ? { otherwise: r.pick(outcomes).id } : {}),
  }
  return policy
}

/** The numbers a policy compares with, and either side of them, so boundaries are hit often. */
const interesting = (policy: DecidingPolicy): number[] => {
  const values = new Set<number>([0, 1, 30, 7.5, 1000])
  const conditions =
    policy.kind === 'permission'
      ? policy.requirements.flatMap(({ condition, unless }) => [condition, ...(unless ? [unless] : [])])
      : policy.cases.map(({ condition }) => condition)
  for (const { tests } of conditions) {
    for (const test of tests) {
      if (!('to' in test)) continue
      if ('number' in test.to) for (const delta of [-0.01, 0, 0.01, -1, 1]) values.add(Number((test.to.number + delta).toFixed(2)))
      if ('share' in test.to) {
        const { numerator, denominator } = test.to.share
        for (const whole of [denominator, denominator * 10, 30, 300.03, 0.03]) {
          values.add(whole)
          const at = (numerator * whole) / denominator
          for (const delta of [-0.01, 0, 0.01]) values.add(Number((at + delta).toFixed(2)))
        }
      }
    }
  }
  return [...values]
}

const makeFactsFor = (r: Random, policy: DecidingPolicy): Record<string, unknown> => {
  const numbers = interesting(policy)
  const facts: Record<string, unknown> = {}
  for (const fact of policy.facts) {
    const roll = r.next()
    if (roll < 0.04) continue
    if (roll < 0.1) {
      facts[fact.id] = r.pick([null, '5', 'true', true, 3, [1], { a: 1 }, 'c9', '', 'x'.repeat(300)])
      continue
    }
    if (fact.type === 'yes_no') facts[fact.id] = r.chance(0.5)
    else if (fact.type === 'choice') facts[fact.id] = r.pick(fact.choices).id
    else facts[fact.id] = r.chance(0.8) ? r.pick(numbers) : Number((r.next() * 2000 - 500).toFixed(r.pick([0, 1, 2])))
  }
  return facts
}

const POLICIES = 40
const SITUATIONS = 60

describe('compiled policies, against a plain reading of the model', () => {
  it.each([1, 2, 3])('answer alike for random policies and facts (seed %i)', async (seed) => {
    const r = random(seed)
    const policies = Array.from({ length: POLICIES }, (_, index) => makePolicy(r, index))
    for (const policy of policies) expect(regoProblems(policy), policy.id).toEqual([])
    const compiled = await compileHandbook(handbookOf(...policies))
    if (!compiled.archive) throw new Error('nothing compiled')
    const evaluator = await openBundle(compiled.archive)
    let asked = 0
    for (const policy of policies) {
      for (let n = 0; n < SITUATIONS; n += 1) {
        const facts = makeFactsFor(r, policy)
        const expected = referenceAnswer(policy, facts)
        const answer = evaluator.evaluate(policy.id, facts)
        if (JSON.stringify(answer) !== JSON.stringify(expected)) {
          expect({ answer, policy, facts }).toEqual({ answer: expected, policy, facts })
        }
        asked += 1
      }
    }
    expect(asked).toBe(POLICIES * SITUATIONS)
  })

  it('and opa test agrees, with those answers as examples', async () => {
    const r = random(99)
    const policies = Array.from({ length: POLICIES }, (_, index) => makePolicy(r, index))
    for (const policy of policies) {
      for (let n = 0; n < 15; n += 1) {
        const facts = makeFactsFor(r, policy)
        const answer = referenceAnswer(policy, facts)
        if (answer.missing.length > 0) continue
        if (answer.kind === 'permission') {
          ;(policy as PermissionPolicy).examples.push({
            id: `e${n}`,
            title: `Situation ${n}`,
            facts: facts as Record<string, never>,
            expect: answer.allow ? { allow: true } : { allow: false, because: Object.keys(answer.reasons) },
          })
        } else if (answer.kind === 'choice' && answer.outcome !== null) {
          ;(policy as ChoicePolicy).examples.push({ id: `e${n}`, title: `Situation ${n}`, facts: facts as Record<string, never>, expect: { outcome: answer.outcome } })
        }
      }
    }
    const results = await withFiles(handbookToRego(handbookOf(...policies)), async (dir) => {
      expect((await runOpa(['fmt', '--list', dir])).stdout).toBe('')
      const run = await runOpa(['test', '--format', 'json', dir])
      return JSON.parse(run.stdout) as Array<{ package: string; name: string; fail?: boolean; error?: unknown }>
    })
    const examples = policies.reduce((sum, policy) => sum + policy.examples.length, 0)
    expect(examples).toBeGreaterThan(200)
    expect(results).toHaveLength(examples)
    expect(results.filter((result) => result.fail || result.error)).toEqual([])
  })
})
