import type { Comparison, DecidingPolicy, Fact, Id } from './model.ts'
import { conditionsOf } from './conditions.ts'

/**
 * What a share comes to, in people or votes. "A third of the members" is easy
 * to agree to and hard to picture: of 14 it is 5, and two thirds of those 5 is
 * 4. Shown beside a rule that has one, so whoever weighs a smaller quorum
 * against a larger majority sees what each would really ask.
 */

export interface Share {
  numerator: number
  denominator: number
  /** What it is a share of. */
  of: Fact
  /** What is held against it. */
  fact: Fact
  compare: Comparison
}

/** Sizes a group is likely to be, or to have turn out. */
export const SIZES = [5, 10, 14, 20, 30, 50, 100] as const

/**
 * The fewest whole ones that will do; or for a share not to go past, the most
 * that may. Undefined where no whole number can: exactly half of 5.
 */
export const wholeFor = ({ numerator, denominator, compare }: Pick<Share, 'numerator' | 'denominator' | 'compare'>, of: number): number | undefined => {
  // In whole numbers throughout: two thirds of 9 is 6, and not a hair over.
  const [quotient, remainder] = [Math.floor((of * numerator) / denominator), (of * numerator) % denominator]
  switch (compare) {
    case 'at_least':
      return remainder === 0 ? quotient : quotient + 1
    case 'more_than':
      return quotient + 1
    case 'at_most':
      return quotient
    case 'less_than':
      return remainder === 0 ? quotient - 1 : quotient
    case 'equals':
      return remainder === 0 ? quotient : undefined
  }
}

/** Every share a policy asks for of something counted, once each. Of money there is nothing to count. */
export const sharesIn = (policy: DecidingPolicy): Share[] => {
  const facts = new Map<Id, Fact>(policy.facts.map((fact) => [fact.id, fact]))
  const seen = new Set<string>()
  return conditionsOf(policy).flatMap(({ tests }) =>
    tests.flatMap((test) => {
      if (!('to' in test) || !('share' in test.to)) return []
      const { numerator, denominator, of } = test.to.share
      const [whole, fact] = [facts.get(of), facts.get(test.fact)]
      const key = [test.fact, test.compare, numerator, denominator, of].join()
      if (!whole || fact?.type !== 'number' || seen.has(key)) return []
      seen.add(key)
      return [{ numerator, denominator, of: whole, fact, compare: test.compare }]
    })
  )
}
