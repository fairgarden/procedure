import { reasonFor } from '../../lib/handbook/english.ts'
import type { Answer, Comparison, Condition, DecidingPolicy, Fact, Id, Test } from '../../lib/handbook/model.ts'

/**
 * What the model says a policy answers, read straight from the data in
 * exact arithmetic, written apart from the Rego and from `examples.ts`: the
 * property test holds the compiled WebAssembly to it.
 *
 * Numbers are exact decimals, as JSON writes them and OPA reads them. A share
 * compares hundredths, rounded half away from zero, cross-multiplied.
 */

/** A JavaScript number as the exact decimal its shortest form says: [numerator, power of ten below it]. */
const decimal = (value: number): [bigint, bigint] => {
  const text = String(value)
  const [mantissa, exponentText] = text.toLowerCase().split('e')
  const exponent = Number(exponentText ?? 0)
  const negative = mantissa.startsWith('-')
  const [whole, fraction = ''] = mantissa.replace('-', '').split('.')
  let numerator = BigInt(`${whole}${fraction}`)
  let places = fraction.length - exponent
  if (places < 0) {
    numerator *= BigInt(10) ** BigInt(-places)
    places = 0
  }
  return [negative ? -numerator : numerator, BigInt(10) ** BigInt(places)]
}

const order = (a: number, b: number) => {
  const [an, ad] = decimal(a)
  const [bn, bd] = decimal(b)
  const left = an * bd
  const right = bn * ad
  return left < right ? -1 : left > right ? 1 : 0
}

const byOrder = (sign: number, comparison: Comparison) =>
  ({ 'at-least': sign >= 0, 'more-than': sign > 0, 'at-most': sign <= 0, 'less-than': sign < 0, equals: sign === 0 })[comparison]

const hundredths = (value: number) => {
  const [numerator, denominator] = decimal(value)
  const scaled = numerator * BigInt(100)
  const negative = scaled < BigInt(0)
  const size = negative ? -scaled : scaled
  let whole = size / denominator
  if ((size % denominator) * BigInt(2) >= denominator) whole += BigInt(1)
  return negative ? -whole : whole
}

const valid = (fact: Fact, value: unknown) => {
  switch (fact.type) {
    case 'yes-no':
      return typeof value === 'boolean'
    case 'number':
    case 'money':
      return typeof value === 'number' && Number.isFinite(value)
    case 'choice':
      return typeof value === 'string' && fact.choices.map(({ id }) => id).includes(value)
  }
}

const passes = (test: Test, facts: Record<string, unknown>): boolean => {
  const value = facts[test.fact]
  if ('is' in test) return value === test.is
  if ('among' in test) {
    const inside = test.among.includes(value as string)
    return test.not ? !inside : inside
  }
  const to = test.to
  if ('number' in to) return byOrder(order(value as number, to.number), test.compare)
  if ('fact' in to) return byOrder(order(value as number, facts[to.fact] as number), test.compare)
  if ('less' in to) {
    const [left, right] = [hundredths(value as number), hundredths(to.less.number) - hundredths(facts[to.less.fact] as number)]
    return byOrder(left < right ? -1 : left > right ? 1 : 0, test.compare)
  }
  const left = hundredths(value as number) * BigInt(to.share.denominator)
  const right = BigInt(to.share.numerator) * hundredths(facts[to.share.of] as number)
  return byOrder(left < right ? -1 : left > right ? 1 : 0, test.compare)
}

const satisfied = (condition: Condition, facts: Record<string, unknown>) => {
  const results = condition.tests.map((test) => passes(test, facts))
  return condition.match === 'all' ? !results.includes(false) : results.includes(true)
}

const referenced = (policy: DecidingPolicy): Id[] => {
  const conditions =
    policy.kind === 'permission'
      ? policy.requirements.flatMap((requirement) => [requirement.condition, ...(requirement.unless ? [requirement.unless] : [])])
      : policy.cases.map((item) => item.condition)
  const ids = new Set<Id>()
  for (const condition of conditions) {
    for (const test of condition.tests) {
      ids.add(test.fact)
      if ('to' in test && 'fact' in test.to) ids.add(test.to.fact)
      if ('to' in test && 'share' in test.to) ids.add(test.to.share.of)
    }
  }
  return policy.facts.map(({ id }) => id).filter((id) => ids.has(id))
}

export const referenceAnswer = (policy: DecidingPolicy, facts: Record<string, unknown>, currency = 'USD'): Answer => {
  const byId = new Map(policy.facts.map((fact) => [fact.id, fact]))
  const missing = referenced(policy).filter((id) => !(Object.hasOwn(facts, id) && valid(byId.get(id)!, facts[id])))
  if (policy.kind === 'permission') {
    if (missing.length > 0) return { kind: 'permission', allow: false, reasons: {}, missing }
    const reasons: Record<string, string> = {}
    for (const requirement of policy.requirements) {
      if (satisfied(requirement.condition, facts)) continue
      if (requirement.unless && satisfied(requirement.unless, facts)) continue
      reasons[requirement.id] = reasonFor(requirement, policy, { currency })
    }
    return { kind: 'permission', allow: Object.keys(reasons).length === 0, reasons, missing: [] }
  }
  if (missing.length > 0) return { kind: 'choice', outcome: null, label: null, missing }
  const fitting = policy.cases.find((item) => satisfied(item.condition, facts))
  const outcome = fitting ? fitting.outcome : (policy.otherwise ?? null)
  const label = outcome === null ? null : (policy.outcomes.find(({ id }) => id === outcome)?.label ?? null)
  return { kind: 'choice', outcome, label, missing: [] }
}
