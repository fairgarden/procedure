import type { Part } from '../basics/write.ts'
import type { Condition, Fact, Id, Procedure, Step } from '../model.ts'
import { all, atLeast, atMost, fails, holds, yesNo } from './helpers.ts'

/**
 * The requirements most rules are made of, each with somebody who falls short
 * of it alone: something is so, or is not; a number is enough, or not too
 * much. And the steps of a procedure, with the policy each goes by.
 */

type Shown = [id: Id, title: string]
type More = { unless?: Condition; also?: Fact[]; met?: Part['met']; yes?: Part['yes'] }

const part = (requirement: Part['requirement'], fact: Fact, met: Part['met'][string], short: Part['met'][string], [id, title]: Shown, { unless, also = [], met: others = {}, yes }: More): Part => ({
  requirement: { ...requirement, ...(unless ? { unless } : {}) },
  facts: [fact, ...also],
  met: { [fact.id]: met, ...others },
  no: [{ id, title, facts: { [fact.id]: short } }],
  ...(yes ? { yes } : {}),
})

/** It is so. */
export const must = (id: Id, fact: [id: Id, label: string, negative: string], reason: string, shown: Shown, more: More = {}): Part =>
  part({ id, condition: all(holds(fact[0])), reason }, yesNo(...fact), true, false, shown, more)
/** It is not. */
export const mustNot = (id: Id, fact: [id: Id, label: string, negative: string], reason: string, shown: Shown, more: More = {}): Part =>
  part({ id, condition: all(fails(fact[0])), reason }, yesNo(...fact), false, true, shown, more)
/** There is enough of it: shown one short. */
export const enoughOf = (id: Id, fact: Fact, least: number, reason: string, shown: Shown, more: More = {}): Part =>
  part({ id, condition: all(atLeast(fact.id, least)), reason }, fact, least, least - 1, shown, more)
/** There is not too much of it: shown one over. */
export const noMoreThan = (id: Id, fact: Fact, most: number, reason: string, shown: Shown, more: More = {}): Part =>
  part({ id, condition: all(atMost(fact.id, most)), reason }, fact, most, most + 1, shown, more)

/** A step, and the policy it goes by, with what to do where that says no. */
export const step = (id: Id, actor: string, action: string, policy?: [policy: Id, otherwise?: string], details?: string): Step => ({
  id,
  actor,
  action,
  ...(details ? { details } : {}),
  policies: policy ? [{ policy: policy[0], ...(policy[1] ? { otherwise: policy[1] } : {}) }] : [],
})
export const procedure = (id: Id, title: string, purpose: string, trigger: string, outcome: string, steps: Step[]): Procedure => ({ id, title, purpose, trigger, outcome, steps })
