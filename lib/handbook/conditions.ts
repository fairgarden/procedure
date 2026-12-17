import type { Condition, DecidingPolicy, Id } from './model.ts'

/** Every condition of a policy, its exceptions too. */
export const conditionsOf = (policy: DecidingPolicy): Condition[] =>
  policy.kind === 'permission'
    ? policy.requirements.flatMap(({ condition, unless }) => (unless ? [condition, unless] : [condition]))
    : policy.cases.map(({ condition }) => condition)

/** Every fact a condition reads: what it is about, and what that is held against. */
export const factsIn = (condition: Condition): Id[] =>
  condition.tests.flatMap((test) => [test.fact, ...('to' in test ? ('fact' in test.to ? [test.to.fact] : 'share' in test.to ? [test.to.share.of] : []) : [])])
