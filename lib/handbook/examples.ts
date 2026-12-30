import { conditionsOf, factsIn } from './conditions.ts'
import { capitalize, factLabel, factValueInEnglish, letterFor, listInEnglish, situationInEnglish, type EnglishOptions } from './english.ts'
import type { Evaluator } from './evaluate.ts'
import {
  decides,
  type Answer,
  type ChoiceExample,
  type ChoicePolicy,
  type Comparison,
  type Condition,
  type DecidingPolicy,
  type Fact,
  type FactValue,
  type Handbook,
  type Id,
  type PermissionExample,
  type PermissionPolicy,
  type Policy,
  type Requirement,
  type Test,
} from './model.ts'

/**
 * Examples: situations, and what the organization says should happen in
 * them. They are how a policy is tested before it is saved — asked of the
 * compiled policy itself — and how its authors find out what they meant.
 *
 * Suggestions are situations worth trying, at the edges of what a policy
 * says. They never come with an answer: people have to say what should happen
 * themselves, or the examples would only check the policy against itself.
 *
 * Only `runExamples` asks the compiled policy; the rest is plain reading of
 * the model, with no WebAssembly.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface ExampleResult {
  policy: Id
  example: Id
  passed: boolean
  /** What the compiled policy answered; null when it could not be asked. */
  answer: Answer | null
  /** How the answer differs from the example's, in English. */
  difference?: string
}

/** What no example shows yet: each list is what is left to show. */
export type Coverage =
  | {
      kind: 'permission'
      /** Yes, no, or both, when no example expects them. */
      answers: Array<'allow' | 'deny'>
      /** Requirements no example has standing in the way alone. */
      requirements: Id[]
      complete: boolean
    }
  | {
      kind: 'choice'
      /** Outcomes the policy can give that no example expects. */
      outcomes: Id[]
      complete: boolean
    }
  | { kind: 'statement'; complete: true }

export interface Suggestion {
  /** What is tried, in English: never what should happen. */
  title: string
  /** Every fact the policy asks for. */
  facts: Record<Id, FactValue>
}

const DEFAULT_OPTIONS: EnglishOptions = { currency: 'USD' }

/*
 * A plain reading of a policy, for finding situations: not what decides.
 */

type Known = Record<Id, FactValue>
type Status = 'met' | 'waived' | 'unmet'

const factsUsed = (policy: DecidingPolicy): Fact[] => {
  const used = new Set(conditionsOf(policy).flatMap(factsIn))
  return policy.facts.filter((fact) => used.has(fact.id))
}

const usable = (fact: Fact, value: unknown): value is FactValue => {
  if (fact.type === 'yes-no') return typeof value === 'boolean'
  if (fact.type === 'number' || fact.type === 'money') return typeof value === 'number' && Number.isFinite(value)
  return typeof value === 'string' && fact.choices.some((choice) => choice.id === value)
}

/** A number in hundredths, exactly, rounded half away from zero, as the Rego does. */
const hundredths = (value: number): bigint => {
  const [, sign, whole, fraction = '', exponent = '0'] = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value))!
  const digits = BigInt(whole + fraction)
  const scale = Number(exponent) - fraction.length + 2
  let result: bigint
  if (scale >= 0) {
    result = digits * BigInt(10) ** BigInt(scale)
  } else {
    const divisor = BigInt(10) ** BigInt(-scale)
    result = digits / divisor
    if ((digits % divisor) * BigInt(2) >= divisor) result += BigInt(1)
  }
  return sign ? -result : result
}

const compare = <T extends number | bigint>(left: T, comparison: Comparison, right: T) =>
  comparison === 'at-least'
    ? left >= right
    : comparison === 'more-than'
      ? left > right
      : comparison === 'at-most'
        ? left <= right
        : comparison === 'less-than'
          ? left < right
          : left === right

const testHolds = (test: Test, known: Known): boolean => {
  const value = known[test.fact]
  if ('is' in test) return value === test.is
  if ('among' in test) return test.among.includes(value as Id) !== Boolean(test.not)
  const to = test.to
  if ('share' in to) {
    const { numerator, denominator, of } = to.share
    return compare(hundredths(value as number) * BigInt(denominator), test.compare, BigInt(numerator) * hundredths(known[of] as number))
  }
  if ('less' in to) return compare(hundredths(value as number), test.compare, hundredths(to.less.number) - hundredths(known[to.less.fact] as number))
  return compare(value as number, test.compare, ('number' in to ? to.number : known[to.fact]) as number)
}

/** Whether a condition holds for what is known, every fact it goes by among it. */
export const conditionHolds = (condition: Condition, known: Known) =>
  condition.match === 'all' ? condition.tests.every((test) => testHolds(test, known)) : condition.tests.some((test) => testHolds(test, known))

const statusOf = (requirement: Requirement, known: Known): Status =>
  conditionHolds(requirement.condition, known) ? 'met' : requirement.unless && conditionHolds(requirement.unless, known) ? 'waived' : 'unmet'

interface Reading {
  missing: Id[]
  /** Permission: each requirement's status. Empty while anything is missing. */
  statuses: Map<Id, Status>
  /** Choice: the first case that fits, or -1. */
  fit: number
}

const read = (policy: DecidingPolicy, facts: Record<string, unknown>): Reading => {
  const known: Known = {}
  const missing: Id[] = []
  for (const fact of factsUsed(policy)) {
    const value = Object.hasOwn(facts, fact.id) ? facts[fact.id] : undefined
    if (usable(fact, value)) known[fact.id] = value
    else missing.push(fact.id)
  }
  if (missing.length > 0) return { missing, statuses: new Map(), fit: -1 }
  if (policy.kind === 'permission') {
    return { missing, statuses: new Map(policy.requirements.map((requirement) => [requirement.id, statusOf(requirement, known)])), fit: -1 }
  }
  return { missing, statuses: new Map(), fit: policy.cases.findIndex(({ condition }) => conditionHolds(condition, known)) }
}

/** What an example of a situation would expect by a plain reading of the policy, before anybody has asked it. Undefined, where too little is known of it. */
export const readsAs = (policy: DecidingPolicy, facts: Readonly<Record<Id, FactValue>>): PermissionExample['expect'] | ChoiceExample['expect'] | undefined => {
  const reading = read(policy, facts)
  if (reading.missing.length > 0) return undefined
  if (policy.kind === 'choice') {
    const outcome = policy.cases[reading.fit]?.outcome ?? policy.otherwise
    return outcome ? { outcome } : undefined
  }
  const because = unmetIn(reading)
  return because.length === 0 ? { allow: true } : { allow: false, because }
}

const unmetIn = (reading: Reading) => [...reading.statuses].filter(([, status]) => status === 'unmet').map(([id]) => id)

const always = (condition: Condition | undefined) => condition !== undefined && condition.match === 'all' && condition.tests.length === 0
const never = (condition: Condition) => condition.match === 'any' && condition.tests.length === 0

/** Whether a requirement can ever stand in anyone's way. */
const canStand = (requirement: Requirement) => !always(requirement.condition) && !always(requirement.unless)

/*
 * Running them.
 */

const sameSet = (a: string[], b: string[]) => {
  const left = new Set(a)
  const right = new Set(b)
  return left.size === right.size && [...left].every((item) => right.has(item))
}

const lettersOf = (policy: PermissionPolicy, ids: string[]) => {
  // A rule with one requirement does not letter it.
  if (policy.requirements.length === 1 && ids.length === 1 && ids[0] === policy.requirements[0].id) return 'its one requirement'
  const letters = ids.map((id) => {
    const index = policy.requirements.findIndex((requirement) => requirement.id === id)
    return index >= 0 ? `(${letterFor(index)})` : `“${id}”`
  })
  return letters.length > 0 ? listInEnglish(letters, 'and') : 'nothing'
}

const missingInEnglish = (policy: DecidingPolicy, missing: Id[]) => {
  const facts = missing.map((id) => {
    const fact = policy.facts.find((candidate) => candidate.id === id)
    if (!fact) return `“${id}”`
    return fact.type === 'yes-no' ? `whether ${factLabel(fact)}` : factLabel(fact)
  })
  return `It cannot decide without knowing ${listInEnglish(facts, 'and')}.`
}

const permissionDifference = (policy: PermissionPolicy, example: PermissionExample, answer: Answer): string | undefined => {
  if (answer.kind !== 'permission') return 'It answers with a choice, not a yes or a no.'
  if (answer.missing.length > 0) return missingInEnglish(policy, answer.missing)
  const reasons = Object.keys(answer.reasons)
  const { allow, because } = example.expect
  if (allow && !answer.allow) {
    return `It says no, where the example says yes: ${lettersOf(policy, reasons)} ${reasons.length === 1 ? 'stands' : 'stand'} in the way.`
  }
  if (!allow && answer.allow) return 'It says yes, where the example says no.'
  if (!allow && because && !sameSet(because, reasons)) {
    return `It says no because of ${lettersOf(policy, reasons)}, where the example says because of ${lettersOf(policy, because)}.`
  }
  return undefined
}

const choiceDifference = (policy: ChoicePolicy, example: ChoiceExample, answer: Answer): string | undefined => {
  if (answer.kind !== 'choice') return 'It answers with a yes or a no, not a choice.'
  if (answer.missing.length > 0) return missingInEnglish(policy, answer.missing)
  const expected = policy.outcomes.find(({ id }) => id === example.expect.outcome)?.label || `“${example.expect.outcome}”`
  if (answer.outcome === null) return `It gives no answer, where the example expects ${expected}.`
  if (answer.outcome !== example.expect.outcome) return `It answers ${answer.label}, where the example expects ${expected}.`
  return undefined
}

/**
 * Ask the compiled policies each example, in order of the policies' ids. An
 * example passes when the answer is the one it expects; for a no that names
 * the requirements in the way, exactly those, and an answer with facts
 * missing never passes.
 */
export const runExamples = (evaluator: Evaluator, handbook: Handbook): ExampleResult[] => {
  const results: ExampleResult[] = []
  for (const key of Object.keys(handbook.policies).sort()) {
    const policy = handbook.policies[key]
    if (!decides(policy)) continue
    for (const example of policy.examples) {
      let answer: Answer
      try {
        answer = evaluator.evaluate(policy.id, example.facts)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        results.push({ policy: policy.id, example: example.id, passed: false, answer: null, difference: `It could not be asked: ${message}` })
        continue
      }
      const difference =
        policy.kind === 'permission'
          ? permissionDifference(policy, example as PermissionExample, answer)
          : choiceDifference(policy, example as ChoiceExample, answer)
      results.push({ policy: policy.id, example: example.id, passed: difference === undefined, answer, ...(difference ? { difference } : {}) })
    }
  }
  return results
}

/*
 * What is shown, and what is not yet.
 */

/** Outcomes a choice can come to, in its order. */
const reachableOutcomes = (policy: ChoicePolicy): Id[] => {
  const reached = new Set<Id>()
  let ended = false
  for (const item of policy.cases) {
    if (never(item.condition)) continue
    reached.add(item.outcome)
    if (always(item.condition)) {
      ended = true
      break
    }
  }
  if (!ended && policy.otherwise) reached.add(policy.otherwise)
  return policy.outcomes.map(({ id }) => id).filter((id) => reached.has(id))
}

/**
 * What no example shows yet. An answer is shown when an example expects it;
 * a requirement, when an example expects a no with it alone in the way — by
 * naming it, or by facts that leave only it unmet.
 */
export const coverage = (policy: Policy): Coverage => {
  if (policy.kind === 'statement') return { kind: 'statement', complete: true }
  if (policy.kind === 'choice') {
    const expected = new Set(policy.examples.map(({ expect }) => expect.outcome))
    const outcomes = reachableOutcomes(policy).filter((id) => !expected.has(id))
    return { kind: 'choice', outcomes, complete: outcomes.length === 0 }
  }
  const standing = policy.requirements.filter(canStand)
  const answers: Array<'allow' | 'deny'> = []
  if (!policy.examples.some(({ expect }) => expect.allow)) answers.push('allow')
  if (standing.length > 0 && !policy.examples.some(({ expect }) => !expect.allow)) answers.push('deny')
  const alone = new Set<Id>()
  for (const { facts, expect } of policy.examples) {
    if (expect.allow) continue
    if (expect.because) {
      if (new Set(expect.because).size === 1) alone.add(expect.because[0])
      continue
    }
    const unmet = unmetIn(read(policy, facts))
    if (unmet.length === 1) alone.add(unmet[0])
  }
  const requirements = standing.map(({ id }) => id).filter((id) => !alone.has(id))
  return { kind: 'permission', answers, requirements, complete: answers.length === 0 && requirements.length === 0 }
}

/*
 * Suggestions.
 */

const decimalsOf = (value: number) => {
  const [mantissa, exponent = '0'] = String(value).split('e')
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent))
}

/** The smallest step that matters for a fact near a number: a cent, a whole one, or the number's own last digit. */
const stepFor = (fact: Fact, near?: number) =>
  fact.type === 'money' ? 0.01 : near === undefined || Number.isInteger(near) ? 1 : 10 ** -Math.min(decimalsOf(near), 10)

const plus = (value: number, by: number, step: number) => Number((value + by).toFixed(Math.min(decimalsOf(step), 20)))

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** A round number a share of comes out whole: 30 for thirds, 10 for halves, 100 for percentages. */
const roundFor = (denominator: number) => (denominator * 10) / gcd(denominator, 10)

/** Two values at a comparison's edge: just on the side that fails, and just on the side that holds, in order. */
const edge = (comparison: Comparison, at: number, step: number): [number, number] =>
  comparison === 'at-least' || comparison === 'less-than' ? [plus(at, -step, step), at] : [at, plus(at, step, step)]

/** A value comfortably inside a comparison, away from its edge. */
const comfortable = (comparison: Comparison, at: number, step: number) => {
  if (comparison === 'equals') return at
  if (comparison === 'at-least' || comparison === 'more-than') return plus(at, Math.max(step * 10, Math.abs(at)), step)
  return at > 0 ? Number((at / 2).toFixed(Math.min(decimalsOf(step), 20))) : plus(at, -step * 10, step)
}

/** Nothing counted here goes below nothing: an age, a cost, a number of days. A value that would is no situation anybody is in, and is not suggested. */
const real = (value: number) => value >= 0

interface Edge {
  /** The facts it sets: the one compared, and for a share, what it is a share of. */
  values: Array<Record<Id, number>>
  requirement?: Id
  item?: number
}

/** Small and deterministic, so the same policy is always offered the same suggestions. */
const random = (seed: string) => {
  let state = 0
  for (const character of seed) state = (Math.imul(state, 31) + character.charCodeAt(0)) | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

interface Search {
  policy: DecidingPolicy
  candidates: Map<Id, FactValue[]>
  start: Known
  /** How many more situations may be weighed, so a policy with many facts still answers at once. */
  budget: { left: number }
}

/** Enough for any policy of a usual size many times over. */
const BUDGET = 25_000

/**
 * Facts that make `hard` nothing, found by changing one fact at a time from
 * `from`, and among those the ones with the least `soft`: by default, the
 * fewest changed. Null when none is found.
 */
const find = (
  { policy, candidates, budget }: Search,
  from: Known,
  hard: (known: Known) => number,
  seed: string,
  soft: (known: Known) => number = (known) => Object.keys(known).filter((id) => known[id] !== from[id]).length
): Known | null => {
  const order = factsUsed(policy).map(({ id }) => id)
  // What must be so outweighs any number of what would be nice.
  const cost = (known: Known) => {
    budget.left -= 1
    return hard(known) * 1000 + soft(known)
  }
  const descend = (start: Known): Known => {
    let current = start
    let least = cost(current)
    for (let pass = 0; pass < 6; pass += 1) {
      let improved = false
      for (const id of order) {
        for (const value of candidates.get(id) ?? []) {
          if (budget.left <= 0) return current
          if (value === current[id]) continue
          const next = { ...current, [id]: value }
          const nextCost = cost(next)
          if (nextCost < least) {
            current = next
            least = nextCost
            improved = true
          }
        }
      }
      if (!improved) break
    }
    return current
  }
  const found = descend(from)
  if (hard(found) === 0) return found
  const next = random(seed)
  for (let restart = 0; restart < 8 && budget.left > 0; restart += 1) {
    const start: Known = { ...from }
    for (const id of order) {
      const values = candidates.get(id) ?? []
      if (values.length > 0) start[id] = values[Math.floor(next() * values.length)]
    }
    const again = descend(start)
    if (hard(again) === 0) return again
  }
  return null
}

/*
 * How far facts are from making a condition so, or not so: the number of
 * tests to change, roughly. A search follows these down, where a plain yes or
 * no would leave it nowhere to go.
 */
const untrue = (condition: Condition, known: Known) =>
  condition.match === 'all'
    ? condition.tests.filter((test) => !testHolds(test, known)).length
    : Number(!condition.tests.some((test) => testHolds(test, known)))

const unfalse = (condition: Condition, known: Known) =>
  condition.match === 'all'
    ? Number(condition.tests.every((test) => testHolds(test, known)))
    : condition.tests.filter((test) => testHolds(test, known)).length

type Want = 'met' | 'allowed' | 'unmet' | 'waived'

/** How far a requirement is from what is wanted of it: met with no exception, met or excused, in the way, or excused. */
const distance = (requirement: Requirement, want: Want, known: Known) => {
  const { condition, unless } = requirement
  if (want === 'met') return untrue(condition, known) + (unless ? unfalse(unless, known) : 0)
  if (want === 'allowed') return Math.min(untrue(condition, known), unless ? untrue(unless, known) : Infinity)
  if (want === 'unmet') return unfalse(condition, known) + (unless ? unfalse(unless, known) : 0)
  return unfalse(condition, known) + (unless ? untrue(unless, known) : Infinity)
}

/** Every requirement as wanted, the one at `index` as `wanted` and the rest as `others`. */
const wanting = (policy: PermissionPolicy, others: Want, index = -1, wanted: Want = others) => (known: Known) =>
  policy.requirements.reduce((sum, requirement, at) => sum + distance(requirement, at === index ? wanted : others, known), 0)

/** Values worth trying for each fact the policy reads, and a starting point inside every comparison. */
const prepare = (policy: DecidingPolicy): { search: Search; edges: Edge[] } => {
  const used = factsUsed(policy)
  const facts = new Map(used.map((fact) => [fact.id, fact]))
  const candidates = new Map<Id, FactValue[]>()
  const start: Known = {}
  const add = (id: Id, value: FactValue) => {
    const values = candidates.get(id) ?? []
    if (!values.includes(value)) values.push(value)
    candidates.set(id, values)
  }
  const edges: Edge[] = []
  const tests: Array<{ test: Test; requirement?: Id; item?: number }> =
    policy.kind === 'permission'
      ? policy.requirements.flatMap(({ id, condition, unless }) => [...condition.tests, ...(unless?.tests ?? [])].map((test) => ({ test, requirement: id })))
      : policy.cases.flatMap(({ condition }, item) => condition.tests.map((test) => ({ test, item })))

  for (const { test, requirement, item } of tests) {
    const fact = facts.get(test.fact)
    if (!fact || !('compare' in test)) continue
    const to = test.to
    if ('number' in to) {
      const step = stepFor(fact, to.number)
      const inside = Math.max(0, comfortable(test.compare, to.number, step))
      start[fact.id] ??= inside
      add(fact.id, inside)
      const sides = edge(test.compare, to.number, step).filter(real)
      for (const side of sides) add(fact.id, side)
      edges.push({ values: sides.map((side) => ({ [fact.id]: side })), requirement, item })
    } else if ('share' in to) {
      const { numerator, denominator, of } = to.share
      const whole = roundFor(denominator)
      const at = (numerator * whole) / denominator
      const step = stepFor(fact)
      start[of] ??= whole
      add(of, whole)
      const inside = test.compare === 'at-least' || test.compare === 'more-than' ? Math.max(whole, plus(at, step, step)) : 0
      start[fact.id] ??= inside
      add(fact.id, inside)
      const sides = edge(test.compare, at, step).filter(real)
      for (const side of sides) add(fact.id, side)
      edges.push({ values: sides.map((side) => ({ [fact.id]: side, [of]: whole })), requirement, item })
    } else if ('less' in to) {
      // With nothing taken from it yet: the edge is the number itself.
      const { number, fact: taken } = to.less
      start[taken] ??= 0
      add(taken, 0)
      const step = stepFor(fact, number)
      const inside = Math.max(0, comfortable(test.compare, number, step))
      start[fact.id] ??= inside
      add(fact.id, inside)
      const sides = edge(test.compare, number, step).filter(real)
      for (const side of sides) add(fact.id, side)
      edges.push({ values: sides.map((side) => ({ [fact.id]: side, [taken]: 0 })), requirement, item })
    }
  }
  for (const fact of used) {
    if (fact.type === 'yes-no') {
      add(fact.id, true)
      add(fact.id, false)
      start[fact.id] ??= true
    } else if (fact.type === 'choice') {
      for (const { id } of fact.choices) add(fact.id, id)
      if (fact.choices[0]) start[fact.id] ??= fact.choices[0].id
    } else if (!candidates.has(fact.id)) {
      const value = fact.type === 'money' ? 100 : 10
      add(fact.id, value)
      add(fact.id, 0)
      start[fact.id] ??= value
    }
  }
  // A fact compared with another can be the same as it, or a step either side.
  for (const { test } of tests) {
    if (!('compare' in test) || !('fact' in test.to)) continue
    const [left, right] = [facts.get(test.fact), facts.get(test.to.fact)]
    if (!left || !right) continue
    for (const value of [...(candidates.get(right.id) ?? [])]) {
      const step = stepFor(left, value as number)
      for (const shifted of [plus(value as number, -step, step), value as number, plus(value as number, step, step)]) if (real(shifted)) add(left.id, shifted)
    }
  }
  return { search: { policy, candidates, start, budget: { left: BUDGET } }, edges }
}

/** Every fact the policy asks for: those it reads as found, the rest as something plain. */
const complete = (policy: DecidingPolicy, known: Known): Record<Id, FactValue> => {
  const facts: Record<Id, FactValue> = {}
  for (const fact of policy.facts) {
    if (Object.hasOwn(known, fact.id)) facts[fact.id] = known[fact.id]
    else if (fact.type === 'yes-no') facts[fact.id] = false
    else if (fact.type === 'choice') {
      if (fact.choices[0]) facts[fact.id] = fact.choices[0].id
    } else facts[fact.id] = fact.type === 'money' ? 100 : 10
  }
  return facts
}

const TITLE = 200

const shorten = (text: string) => {
  if (text.length <= TITLE) return text
  const cut = text.lastIndexOf(' ', TITLE - 1)
  return `${text.slice(0, cut > 0 ? cut : TITLE - 1)}…`
}

const titleOf = (policy: DecidingPolicy, facts: Record<Id, FactValue>, base: Record<Id, FactValue> | undefined, options: EnglishOptions) => {
  const changed = base ? policy.facts.filter((fact) => facts[fact.id] !== base[fact.id]) : []
  if (changed.length === 0) return shorten(situationInEnglish(policy, facts, options).replace(/\.$/, ''))
  return shorten(capitalize(listInEnglish(changed.map((fact) => factValueInEnglish(fact, facts[fact.id], options)), 'and')))
}

interface Candidate {
  facts: Record<Id, FactValue>
  base?: Record<Id, FactValue>
  /** Whether an example already shows what it would. */
  shown: (readings: Array<{ facts: Record<string, unknown>; reading: Reading }>) => boolean
}

const keyOf = (policy: DecidingPolicy, facts: Record<string, unknown>) =>
  JSON.stringify(factsUsed(policy).map(({ id }) => (Object.hasOwn(facts, id) ? facts[id] : null)))

const permissionCandidates = (policy: PermissionPolicy, search: Search, edges: Edge[]): Candidate[] => {
  const candidates: Candidate[] = []
  const standing = policy.requirements.filter(canStand)
  // Nothing in the way, and as few exceptions applying as can be, so each one can then be tried alone.
  const allowed = find(search, search.start, wanting(policy, 'allowed'), `${policy.id} allowed`, wanting(policy, 'met'))
  const baseline = allowed ?? search.start
  const base = complete(policy, baseline)
  if (allowed) {
    candidates.push({ facts: base, shown: (readings) => readings.some(({ reading }) => reading.missing.length === 0 && unmetIn(reading).length === 0) })
  }
  const fromEdge = (values: Record<Id, number>) => complete(policy, { ...baseline, ...values })
  const usedEdges = new Set<Edge>()
  for (const requirement of standing) {
    const index = policy.requirements.indexOf(requirement)
    const first = edges.find((candidate) => candidate.requirement === requirement.id)
    if (first) {
      usedEdges.add(first)
      for (const values of first.values) {
        candidates.push({ facts: fromEdge(values), base, shown: (readings) => readings.some(({ facts }) => Object.entries(values).every(([id, value]) => facts[id] === value)) })
      }
    } else {
      const alone = find(
        search,
        baseline,
        wanting(policy, 'allowed', index, 'unmet'),
        `${policy.id} ${requirement.id} alone`
      )
      if (alone) {
        candidates.push({
          facts: complete(policy, alone),
          base,
          shown: (readings) => readings.some(({ reading }) => sameSet(unmetIn(reading), [requirement.id])),
        })
      }
    }
    if (requirement.unless && requirement.unless.tests.length > 0) {
      const waived = find(
        search,
        baseline,
        wanting(policy, 'allowed', index, 'waived'),
        `${policy.id} ${requirement.id} waived`
      )
      if (waived) {
        candidates.push({ facts: complete(policy, waived), base, shown: (readings) => readings.some(({ reading }) => reading.statuses.get(requirement.id) === 'waived') })
      }
    }
  }
  for (const rest of edges.filter((candidate) => !usedEdges.has(candidate))) {
    for (const values of rest.values) {
      candidates.push({ facts: fromEdge(values), base, shown: (readings) => readings.some(({ facts }) => Object.entries(values).every(([id, value]) => facts[id] === value)) })
    }
  }
  return candidates
}

const choiceCandidates = (policy: ChoicePolicy, search: Search, edges: Edge[]): Candidate[] => {
  const candidates: Candidate[] = []
  const found = new Map<number, Known>()
  let from = search.start
  policy.cases.forEach(({ condition }, index) => {
    if (never(condition)) return
    // Nothing before it fits, and it does.
    const cost = (known: Known) =>
      policy.cases.slice(0, index).reduce((sum, item) => sum + unfalse(item.condition, known), 0) + untrue(condition, known)
    const fits = find(search, from, cost, `${policy.id} case ${index}`)
    if (!fits) return
    found.set(index, fits)
    from = fits
    candidates.push({ facts: complete(policy, fits), shown: (readings) => readings.some(({ reading }) => reading.missing.length === 0 && reading.fit === index) })
  })
  if (policy.otherwise && !policy.cases.some(({ condition }) => always(condition))) {
    const none = find(search, from, (known) => policy.cases.reduce((sum, { condition }) => sum + unfalse(condition, known), 0), `${policy.id} otherwise`)
    if (none) candidates.push({ facts: complete(policy, none), shown: (readings) => readings.some(({ reading }) => reading.missing.length === 0 && reading.fit === -1) })
  }
  for (const { values, item } of edges) {
    const baseline = (item !== undefined && found.get(item)) || search.start
    const base = complete(policy, baseline)
    for (const set of values) {
      candidates.push({
        facts: complete(policy, { ...baseline, ...set }),
        base,
        shown: (readings) => readings.some(({ facts }) => Object.entries(set).every(([id, value]) => facts[id] === value)),
      })
    }
  }
  return candidates
}

/**
 * Situations worth trying, the most telling first, and at most 12: one where
 * everything asked is so, and one where only each requirement is not; the
 * edges of every comparison (17 and 18 for at least 18; $500 and $500.01 for
 * more than $500); one for each case and one for none. Never with an answer,
 * and none an example already shows.
 */
export const suggestExamples = (policy: Policy, options: EnglishOptions = DEFAULT_OPTIONS): Suggestion[] => {
  if (!decides(policy) || factsUsed(policy).length === 0) return []
  const { search, edges } = prepare(policy)
  const candidates = policy.kind === 'permission' ? permissionCandidates(policy, search, edges) : choiceCandidates(policy, search, edges)
  const readings = policy.examples.map(({ facts }) => ({ facts, reading: read(policy, facts) }))
  const seen = new Set(policy.examples.map(({ facts }) => keyOf(policy, facts)))
  const suggestions: Suggestion[] = []
  for (const candidate of candidates) {
    const key = keyOf(policy, candidate.facts)
    if (seen.has(key) || candidate.shown(readings)) continue
    seen.add(key)
    suggestions.push({ title: titleOf(policy, candidate.facts, candidate.base, options), facts: candidate.facts })
    if (suggestions.length === 12) break
  }
  return suggestions
}
