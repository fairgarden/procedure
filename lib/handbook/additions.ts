import { capitalize, clause } from './basics/write.ts'
import { decides, factOfQuantity, idFrom, type ChoicePolicy, type DecidingPolicy, type Fact, type FactValue, type Id, type PermissionPolicy, type Policy } from './model.ts'

/**
 * What a group adds to a rule, over the years: one more thing it takes, or
 * one more case. Said in a line, it has the situations that show it from the
 * start; and it is the group's, so that answering the questions the rule was
 * written from again leaves it there.
 */

/** What a group's own additions start with, and what its editor names one that has no name: no template has either. */
const OWN = /^(also-|requirement-\d+$|case-\d+$)/

type Facts = Record<Id, FactValue>
type Rule = PermissionPolicy['requirements'][number] | ChoicePolicy['cases'][number]
const rulesOf = (policy: DecidingPolicy): readonly Rule[] => (policy.kind === 'permission' ? policy.requirements : policy.cases)
const factsOf = (rules: readonly Rule[]): Set<Id> =>
  new Set(rules.flatMap((rule) => [rule.condition, 'unless' in rule ? rule.unless : undefined].flatMap((half) => (half?.tests ?? []).flatMap((test) => ['compare' in test ? (factOfQuantity(test.to) ?? test.fact) : test.fact, test.fact]))))

const additionsIn = (policy: DecidingPolicy): Rule[] => rulesOf(policy).filter(({ id }) => OWN.test(id))

/** The facts only its group's own additions go by. */
export const addedFacts = (policy: Policy): Set<Id> => {
  if (!decides(policy)) return new Set()
  const others = factsOf(rulesOf(policy).filter(({ id }) => !OWN.test(id)))
  return new Set([...factsOf(additionsIn(policy))].filter((fact) => !others.has(fact)))
}

const MOST = 170

/** What was typed, as it reads after "only if", and the fact it is. */
const factFrom = (typed: string, policy: DecidingPolicy): Fact => {
  const so = clause(typed).slice(0, MOST)
  return { id: idFrom(so.slice(0, 40), policy.facts.map(({ id }) => id), 'thing'), type: 'yes-no', label: so, negative: `it is not so that ${so}` }
}

/** It also takes this: `typed`, as "they have signed the waiver"; and, for whoever it is not so for, what they are told. */
export const alsoTakes = (policy: PermissionPolicy, typed: string, told = ''): PermissionPolicy => {
  const fact = factFrom(typed, policy)
  const id = idFrom(`also ${fact.id}`, policy.requirements.map((each) => each.id), 'also-this')
  const { always: _always, ...rest } = structuredClone(policy)
  const examples = rest.examples.map((example) => ({ ...example, facts: { ...example.facts, [fact.id]: true } }))
  const allowed = examples.find(({ expect }) => expect.allow) ?? { id: 'all-so', title: 'Everything it takes is so', facts: { [fact.id]: true }, expect: { allow: true } }
  return {
    ...rest,
    facts: [...rest.facts, fact],
    requirements: [...rest.requirements, { id, condition: { match: 'all', tests: [{ fact: fact.id, is: true }] }, ...(told.trim() ? { reason: told.trim().slice(0, 400) } : {}) }],
    examples: [
      ...(examples.includes(allowed) ? examples : [...examples, allowed]),
      { id: idFrom(`not ${fact.id}`, examples.map((example) => example.id), 'not-this'), title: `Everything but this: ${fact.label}`.slice(0, 200), facts: { ...allowed.facts, [fact.id]: false }, expect: { allow: false, because: [id] } },
    ],
  }
}

/** One more case, which comes before the others: where `typed` is so, it is `outcome`, one there is already or one of its own. */
export const alsoWhen = (policy: ChoicePolicy, typed: string, outcome: string): ChoicePolicy => {
  const fact = factFrom(typed, policy)
  const label = outcome.trim().replace(/[.]+$/, '').slice(0, 200)
  const there = policy.outcomes.find((each) => each.id === outcome || each.label.toLowerCase() === label.toLowerCase())
  const to = there ?? { id: idFrom(label.slice(0, 40), policy.outcomes.map(({ id }) => id), 'outcome'), label }
  const id = idFrom(`also ${fact.id}`, policy.cases.map((each) => each.id), 'also-this')
  const examples = policy.examples.map((example) => ({ ...example, facts: { ...example.facts, [fact.id]: false } }))
  return {
    ...structuredClone(policy),
    facts: [...policy.facts, fact],
    outcomes: there ? policy.outcomes : [...policy.outcomes, to],
    cases: [{ id, condition: { match: 'all', tests: [{ fact: fact.id, is: true }] }, outcome: to.id }, ...policy.cases],
    examples: [...examples, { id: idFrom(`when ${fact.id}`, examples.map((example) => example.id), 'when-this'), title: capitalize(fact.label).slice(0, 200), facts: { ...(examples[0]?.facts ?? {}), [fact.id]: true }, expect: { outcome: to.id } }],
  }
}

/** What a situation has for the facts of what was added, where nothing that was added stands in its way. */
const settledFacts = (policy: DecidingPolicy, added: ReadonlySet<Id>, rules: readonly Rule[]): Facts | undefined => {
  const plain = policy.kind === 'permission' ? policy.examples.find(({ expect }) => expect.allow) : policy.examples.find(({ expect }) => !rules.some((rule) => 'outcome' in rule && rule.outcome === expect.outcome))
  if (!plain) return undefined
  return Object.fromEntries(Object.entries(plain.facts).filter(([fact]) => added.has(fact)))
}

/**
 * A rule written again, from a template's questions, with what the group had
 * added to it before: each thing it also takes, or case, what it goes by, and
 * the situations that show it. Where the two are no longer the same kind of
 * rule, or it cannot be told how to show it, only what is written is left.
 */
export const carryOver = (before: Policy | undefined, written: Policy): Policy => {
  if (!before || before.kind !== written.kind || !decides(before) || !decides(written)) return written
  const has = new Set(rulesOf(written).map(({ id }) => id))
  const rules = additionsIn(before).filter(({ id }) => !has.has(id))
  if (rules.length === 0) return written
  const known = new Set(written.facts.map(({ id }) => id))
  const added = new Set([...factsOf(rules)].filter((fact) => !known.has(fact)))
  const settled = settledFacts(before, added, rules)
  if (!settled) return written
  const facts = [...written.facts, ...before.facts.filter(({ id }) => added.has(id))]
  const taken = new Set(written.examples.map(({ id }) => id))
  const ids = new Set(rules.map(({ id }) => id))
  if (written.kind === 'permission' && before.kind === 'permission') {
    const { always: _always, ...rest } = written
    const examples = rest.examples.map((example) => ({ ...example, facts: { ...settled, ...example.facts } }))
    const allowed = examples.find(({ expect }) => expect.allow) ?? { id: 'all-so', title: 'Everything it takes is so', facts: settled, expect: { allow: true as const } }
    const shown = before.examples
      .filter(({ id, expect }) => !taken.has(id) && !expect.allow && (expect.because ?? []).length > 0 && expect.because!.every((because) => ids.has(because)))
      .map((example) => ({ ...example, facts: { ...allowed.facts, ...Object.fromEntries(Object.entries(example.facts).filter(([fact]) => added.has(fact))) } }))
    return { ...rest, facts, requirements: [...rest.requirements, ...(rules as PermissionPolicy['requirements'])], examples: [...(examples.includes(allowed) ? examples : [allowed, ...examples]), ...shown] }
  }
  if (written.kind === 'choice' && before.kind === 'choice') {
    const cases = rules as ChoicePolicy['cases']
    const outcomes = new Set(written.outcomes.map(({ id }) => id))
    const examples = written.examples.map((example) => ({ ...example, facts: { ...settled, ...example.facts } }))
    const shown = before.examples
      .filter(({ id, facts: situation, expect }) => !taken.has(id) && cases.some(({ outcome }) => outcome === expect.outcome) && Object.entries(settled).some(([fact, value]) => situation[fact] !== value))
      .map((example) => ({ ...example, facts: { ...(examples[0]?.facts ?? {}), ...Object.fromEntries(Object.entries(example.facts).filter(([fact]) => added.has(fact))) } }))
    return { ...written, facts, outcomes: [...written.outcomes, ...before.outcomes.filter(({ id }) => !outcomes.has(id) && cases.some(({ outcome }) => outcome === id))], cases: [...cases, ...written.cases], examples: [...examples, ...shown] }
  }
  return written
}
