import { describe, expect, it } from 'vitest'
import { agree, isAdjustable, knobsIn, takeOut, turn } from '../lib/handbook/adjust.ts'
import { coverage } from '../lib/handbook/examples.ts'
import { decides, emptyHandbook, type DecidingPolicy } from '../lib/handbook/model.ts'
import { STARTERS } from '../lib/handbook/starters.ts'
import { policyProblems } from '../lib/handbook/structure.ts'
import { tryOut } from '../lib/handbook/trial.ts'
import './handbook/fixtures.ts'

/**
 * Changing a rule by the numbers in it, or by taking something out: whatever
 * is changed, and then agreed to, has to leave a rule that can be adopted.
 * Nobody who changes a number should be asked to write an example.
 */

const { organization } = emptyHandbook('Test')
const POLICIES = [...new Map(STARTERS.flatMap(({ policies }) => policies.filter(decides).map((policy) => [policy.id, policy] as const))).values()]
const rules = (policy: DecidingPolicy) => (policy.kind === 'permission' ? policy.requirements : policy.cases)

const agreed = async (policy: DecidingPolicy) => {
  const { evaluator } = await tryOut(policy, organization)
  return agree(policy, (facts) => evaluator.evaluate(policy.id, facts), 'USD')
}

const sound = async (policy: DecidingPolicy, what: string) => {
  expect(policyProblems(policy).filter(({ level }) => level === 'error'), what).toEqual([])
  const { examples } = await tryOut(policy, organization)
  expect(examples.filter(({ passed }) => !passed), what).toEqual([])
}

describe('changing a rule without taking it apart', () => {
  it.each(POLICIES.filter(isAdjustable).map((policy) => [policy.id, policy] as const))('leaves one that can be adopted: %s', async (_, policy) => {
    for (const [index, { id }] of rules(policy).entries()) {
      for (const { at, value } of knobsIn(policy, index)) {
        for (const number of [value * 3 + 1, Math.max(1, Math.floor(value / 4))]) {
          const turned = turn(policy, new Map([[at, number]]))
          expect(knobsIn(turned, index).find((knob) => knob.at === at)?.value).toBe(number)
          const after = await agreed(turned)
          // As little as somebody else may say yes to already: there is nothing left for this one, and it says so.
          const idle = policyProblems(after).some(({ code }) => code === 'examples-need-outcome')
          if (idle) expect(['who-approves-spending', 'how-much-is-given-back', 'who-signs-a-contract']).toContain(policy.id)
          await sound(idle ? await agreed(takeOut(after, id)) : after, `${at} = ${number}`)
        }
      }
      await sound(await agreed(takeOut(policy, id)), `without ${id}`)
    }
  }, 60_000)

  it('shows what a smaller limit does, and finds an example of what is left of it', async () => {
    const spending = POLICIES.find(({ id }) => id === 'who-approves-spending')!
    const turned = turn(spending, new Map([['0.condition.0', 40]]))
    const { examples } = await tryOut(turned, organization)
    expect(examples.filter(({ passed }) => !passed).map(({ example }) => example)).toEqual(['well-under', 'at-the-limit'])
    expect(coverage(await agreed(turned))).toMatchObject({ complete: true })
  })

  it('never leaves a rule that asks nothing, or takes a number that is none', () => {
    const tool = POLICIES.find(({ id }) => id === 'borrowing-a-tool')!
    const one = rules(tool).slice(1).reduce((policy, { id }) => takeOut(policy, id), tool)
    expect(rules(one)).toHaveLength(1)
    expect(takeOut(one, rules(one)[0].id)).toBe(one)
    // What was only asked for the sake of a rule goes with it.
    expect(one.facts.map(({ id }) => id)).toEqual(['in-good-standing'])
    expect(Object.keys(one.examples[0].facts)).toEqual(['in-good-standing'])
    expect(turn(tool, new Map([['1.condition.0', Number.NaN], ['9.condition.0', 4]]))).toEqual(tool)
  })
})
