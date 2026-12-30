import { readNumber } from '../forms/fields.ts'
import { limitInEnglish } from './english.ts'
import { coverage, suggestExamples } from './examples.ts'
import { decides, factOfQuantity, idFrom, type Answer, type Condition, type DecidingPolicy, type Example, type Fact, type FactValue, type Id, type Policy, type Term, TimeOfDay, type Test } from './model.ts'

/**
 * Changing a rule without taking it apart: the numbers in it, each a box to
 * type in, and the things it asks, each of which can be taken out. Anything
 * past that takes the whole editor, which hardly anybody should need.
 */

/** A number in a rule, and where it is. */
export interface Knob {
  /** `requirements.2.condition.0`: which rule, which half of it, and which test. */
  at: string
  fact: Extract<Fact, { type: 'number' | 'money' }>
  compare: Extract<Test, { compare: unknown }>['compare']
  value: number
}

const rulesOf = (policy: DecidingPolicy): { id: Id; condition: Condition; unless?: Condition }[] => (policy.kind === 'permission' ? policy.requirements : policy.cases)

/** The numbers one of its rules holds. Not the shares: those have words of their own. */
export const knobsIn = (policy: DecidingPolicy, index: number): Knob[] => {
  const rule = rulesOf(policy)[index]
  const facts = new Map(policy.facts.map((fact) => [fact.id, fact]))
  return (['condition', 'unless'] as const).flatMap((half) =>
    (rule[half]?.tests ?? []).flatMap((test, at): Knob[] => {
      const fact = facts.get(test.fact)
      return 'compare' in test && 'number' in test.to && fact && (fact.type === 'number' || fact.type === 'money')
        ? [{ at: `${index}.${half}.${at}`, fact, compare: test.compare, value: test.to.number }]
        : []
    })
  )
}

/** The same rule, with other numbers in it: each by where it is. One that is not there any more is passed over. */
export const turn = <P extends DecidingPolicy>(policy: P, numbers: ReadonlyMap<string, number>): P => {
  const turned = structuredClone(policy)
  rulesOf(turned).forEach((_, index) => {
    for (const { at } of knobsIn(turned, index)) {
      const number = numbers.get(at)
      if (number === undefined || !Number.isFinite(number) || number < 0) continue
      const [, half, test] = at.split('.') as [string, 'condition' | 'unless', string]
      const found = rulesOf(turned)[index][half]!.tests[Number(test)]
      if ('compare' in found) found.to = { number }
    }
  })
  return turned
}

const usedIn = (policy: DecidingPolicy): Set<Id> =>
  new Set(
    rulesOf(policy).flatMap(({ condition, unless }) =>
      [condition, unless].flatMap((half) => (half?.tests ?? []).flatMap((test) => [test.fact, ...('compare' in test ? [factOfQuantity(test.to) ?? []].flat() : [])]))
    )
  )

/**
 * Without one of its rules, and without what was only asked for its sake. Not
 * the last one: a rule that asks nothing is no rule.
 */
export const takeOut = <P extends DecidingPolicy>(policy: P, id: Id): P => {
  if (rulesOf(policy).length < 2) return policy
  const before = usedIn(policy)
  const left = structuredClone(policy)
  if (left.kind === 'permission') left.requirements = left.requirements.filter((requirement) => requirement.id !== id)
  else left.cases = left.cases.filter((each) => each.id !== id)
  const now = usedIn(left)
  const gone = new Set([...before].filter((fact) => !now.has(fact)))
  left.facts = left.facts.filter((fact) => !gone.has(fact.id))
  for (const example of left.examples) for (const fact of gone) delete example.facts[fact]
  // It was what stood in the way: with it gone, nothing may.
  if (left.kind === 'permission') {
    for (const { expect } of left.examples) if (expect.because) expect.because = expect.because.filter((reason) => reason !== id)
  }
  return left
}

/** Ask the policy itself, as it is compiled: see `trial.ts`. */
export type Ask = (facts: Readonly<Record<Id, FactValue>>) => Answer

/** What an example of this situation expects, if it expects what the policy says. Nothing, where the policy cannot say. */
const said = (answer: Answer): Example['expect'] | undefined => {
  if (answer.missing.length > 0 || answer.kind === 'statement') return undefined
  if (answer.kind === 'choice') return answer.outcome ? { outcome: answer.outcome } : undefined
  return answer.allow ? { allow: true } : { allow: false, because: Object.keys(answer.reasons) }
}

/** What no example shows any more. */
const gapsIn = (policy: DecidingPolicy): string[] => {
  const left = coverage(policy)
  return left.kind === 'permission' ? [...left.answers, ...left.requirements] : left.kind === 'choice' ? left.outcomes : []
}

/**
 * Its examples, saying what it does now: for somebody who has looked at each
 * that came out another way, and meant it. Where that leaves something with no
 * example, such as a smaller limit that nothing is under any more, one is
 * found for it: they have said what the rule is, and have no reason to know
 * that it wants another.
 */
export const agree = <P extends DecidingPolicy>(policy: P, ask: Ask, currency: string): P => agreeing(policy, (facts) => said(ask(facts)), currency)

/** The same, by whatever tells what an example expects. What stands in the way is in the order that the policy asks for it, whoever tells it. */
export const agreeing = <P extends DecidingPolicy>(policy: P, tells: (facts: Example['facts']) => Example['expect'] | undefined, currency: string): P => {
  const agreed = structuredClone(policy)
  const expects = (facts: Example['facts']): Example['expect'] | undefined => {
    const expect = tells(facts)
    return expect && 'because' in expect && expect.because ? { ...expect, because: rulesOf(policy).flatMap(({ id }) => (expect.because!.includes(id) ? [id] : [])) } : expect
  }
  const examples: Example[] = agreed.examples
  for (const example of examples) example.expect = expects(example.facts) ?? example.expect
  for (let gaps = gapsIn(agreed); gaps.length > 0; ) {
    const added = suggestExamples(agreed, { currency }).some(({ title, facts }) => {
      const expect = expects(facts)
      if (!expect) return false
      examples.push({ id: idFrom('shown', examples.map(({ id }) => id)), title: title.slice(0, 200), facts, expect } as Example)
      const left = gapsIn(agreed)
      if (left.length < gaps.length) {
        gaps = left
        return true
      }
      examples.pop()
      return false
    })
    if (!added) break
  }
  return agreed
}

/**
 * The values its words are written with, changed: each by its name. One that
 * is not one of those there are, or is no value of its kind, stays as it was.
 */
export const setTerms = <P extends Policy>(policy: P, values: ReadonlyMap<Id, string>): P => {
  if (!policy.terms) return policy
  return {
    ...policy,
    terms: policy.terms.map((term): Term => {
      const value = values.get(term.id)?.trim()
      if (value === undefined) return term
      switch (term.type) {
        case 'number':
        case 'money':
        case 'budget-line': {
          const number = readNumber(value)
          return number !== undefined && number >= 0 ? { ...term, value: number } : term
        }
        case 'yes-no':
          return value === 'yes' || value === 'no' ? { ...term, value: value === 'yes' } : term
        case 'choice':
          return term.choices.some(({ id }) => id === value) ? { ...term, value } : term
        case 'text':
          return value ? { ...term, value } : term
        case 'time':
          return TimeOfDay.safeParse(value).success ? { ...term, value } : term
        case 'share':
        case 'list':
        case 'schedule':
        case 'fiscal-year':
        case 'months':
        case 'question':
          return term
      }
    }),
  }
}

const isAmount = (typed: string) => (readNumber(typed) ?? -1) >= 0

/**
 * The boxes where something was typed that is no number a rule can hold, by
 * their labels: its numbers, and the values its words are written with. A form
 * with any of these is refused whole, rather than that box left as it was
 * without a word.
 */
export const unreadIn = (policy: Policy, turned: ReadonlyMap<string, string>, values: ReadonlyMap<Id, string>): string[] => {
  const labels: string[] = []
  if (decides(policy)) {
    rulesOf(policy).forEach((_, index) => {
      for (const { at, fact, compare } of knobsIn(policy, index)) {
        const typed = turned.get(at)
        if (typed !== undefined && !isAmount(typed)) labels.push(limitInEnglish(fact, compare))
      }
    })
  }
  for (const term of policy.terms ?? []) {
    const typed = values.get(term.id)
    if ((term.type === 'number' || term.type === 'money' || term.type === 'budget-line') && typed !== undefined && !isAmount(typed)) labels.push(term.label)
    if (term.type === 'time' && typed !== undefined && !TimeOfDay.safeParse(typed.trim()).success) labels.push(term.label)
  }
  return labels
}

/** The values there are to change by themselves: not a list, nor one with nothing else to pick. */
export const settable = (policy: Policy): Term[] => (policy.terms ?? []).filter((term) => term.type !== 'share' && term.type !== 'list' && term.type !== 'question' && (term.type !== 'choice' || term.choices.length > 1))

/** Whether there is anything to change this way. */
export const isAdjustable = (policy: Policy): policy is DecidingPolicy =>
  decides(policy) && rulesOf(policy).length > 0 && (rulesOf(policy).length > 1 || rulesOf(policy).some((_, index) => knobsIn(policy, index).length > 0))
