import { isPlaced, placedIn } from '../handbook/english.ts'
import {
  COMPARISONS,
  factOfQuantity,
  Id,
  idFrom,
  TOPICS,
  type Condition,
  type DecidingPolicy,
  type Example,
  type Fact,
  type FactType,
  type FactValue,
  type Policy,
  type PolicyKind,
  type Quantity,
  type Test,
} from '../handbook/model.ts'
import { list, nextId, number, oneOf, optional, rearrange, row, rows, text, type Fields, type FieldValue, type Intent, readShare } from './fields.ts'

/**
 * The policy editor's form, as a policy. What is half written stays: the
 * checks say what is missing, and nothing typed is lost for it.
 */

const FACT_TYPES: readonly FactType[] = ['yes-no', 'number', 'money', 'choice']

/** Names given as a row is added, until it has words to take a better one from. */
const PLACEHOLDER = /^(fact|choice|outcome)-\d+$/

export const newPolicy = (id: Id, title: string, kind: PolicyKind, topic: Policy['topic'] = 'other'): Policy => {
  const described = { id, title, topic }
  if (kind === 'statement') return { ...described, kind, text: '' }
  if (kind === 'choice') {
    return {
      ...described,
      kind,
      lead: '',
      outcomes: [{ id: 'outcome-1', label: '' }, { id: 'outcome-2', label: '' }],
      cases: [],
      otherwise: 'outcome-2',
      facts: [],
      examples: [],
    }
  }
  return { ...described, kind, subject: '', action: '', facts: [], requirements: [], examples: [] }
}

/** The plainest thing to ask of a fact. Undefined for a choice with nothing to choose from yet. */
export const firstTest = (fact: Fact): Test | undefined => {
  if (fact.type === 'yes-no') return { fact: fact.id, is: true }
  if (fact.type === 'choice') return fact.choices[0] && { fact: fact.id, among: [fact.choices[0].id] }
  return { fact: fact.id, compare: 'at-least', to: { number: 0 } }
}

const readFact = (fields: Fields, index: number): Fact => {
  const described = { id: text(fields.id) || `fact-${index + 1}`, label: text(fields.label), help: optional(fields.help) }
  const type = oneOf(fields.type, FACT_TYPES, 'yes-no')
  if (type === 'yes-no') {
    const policy = Id.safeParse(text(fields.policy))
    return { ...described, type, negative: text(fields.negative), ...(policy.success ? { policy: policy.data } : {}) }
  }
  if (type === 'number') return { ...described, type, unit: optional(fields.unit) }
  if (type === 'money') return { ...described, type }
  return {
    ...described,
    type,
    choices: rows(fields.choices).map((choice, at) => ({ id: text(choice.id) || `choice-${at + 1}`, label: text(choice.label) })),
  }
}

const readQuantity = (fields: Fields, fact: Fact, facts: Fact[]): Quantity => {
  const others = facts.filter(({ id, type }) => id !== fact.id && type === fact.type)
  const other = others.find(({ id }) => id === text(fields.of)) ?? others[0]
  const kind = text(fields.kind)
  if (other && kind === 'fact') return { fact: other.id }
  if (other && kind === 'share') {
    const half = { numerator: 1, denominator: 2 }
    // Of a number there can be more than all: three times as many.
    return { share: { ...(readShare(fields, half, 100) ?? half), of: other.id } }
  }
  return { number: number(fields.number) ?? 0 }
}

const readTest = (fields: Fields, facts: Fact[]): Test | undefined => {
  const fact = facts.find(({ id }) => id === text(fields.fact))
  if (!fact) return undefined
  // As it was when the page was drawn: another fact, or one of another type, starts over.
  if (text(fields.was) !== `${fact.id}:${fact.type}`) return firstTest(fact)
  if (fact.type === 'yes-no') return { fact: fact.id, is: text(fields.is) !== 'no' }
  if (fact.type === 'choice') {
    const among = list(fields.among).filter((id) => fact.choices.some((choice) => choice.id === id))
    if (among.length === 0) return firstTest(fact)
    return { fact: fact.id, among, ...(text(fields.not) === 'yes' ? { not: true } : {}) }
  }
  return {
    fact: fact.id,
    compare: oneOf(fields.compare, COMPARISONS, 'at-least'),
    to: readQuantity(row(fields.to), fact, facts),
  }
}

const readCondition = (fields: Fields, facts: Fact[]): Condition => ({
  match: oneOf(fields.match, ['all', 'any'], 'all'),
  tests: rows(fields.tests).flatMap((test) => readTest(test, facts) ?? []),
})

/** Every place a policy names one of its facts or choices, with the name changed. */
const rename = (policy: DecidingPolicy, from: Id, to: Id): void => {
  const of = (id: Id) => (id === from ? to : id)
  const inCondition = (condition: Condition): Condition => ({
    ...condition,
    tests: condition.tests.map((test) => {
      if (!('to' in test)) return { ...test, fact: of(test.fact) }
      const quantity: Quantity =
        'fact' in test.to
          ? { fact: of(test.to.fact) }
          : 'share' in test.to
            ? { share: { ...test.to.share, of: of(test.to.share.of) } }
            : 'less' in test.to
              ? { less: { ...test.to.less, fact: of(test.to.less.fact) } }
              : test.to
      return { ...test, fact: of(test.fact), to: quantity }
    }),
  })
  policy.facts = policy.facts.map((fact) => ({ ...fact, id: of(fact.id) }))
  if (policy.kind === 'permission') {
    policy.requirements = policy.requirements.map(({ condition, unless, ...rest }) => ({
      ...rest,
      condition: inCondition(condition),
      ...(unless ? { unless: inCondition(unless) } : {}),
    }))
  } else {
    policy.cases = policy.cases.map((given) => ({ ...given, condition: inCondition(given.condition) }))
  }
  for (const example of policy.examples) {
    example.facts = Object.fromEntries(Object.entries(example.facts).map(([id, value]) => [of(id), value]))
  }
}

/** "the applicant's age" is `applicants-age`. */
const nameFor = (label: string, taken: Iterable<Id>, fallback: string) =>
  idFrom(label.replace(/^(the|a|an)\s+/i, ''), taken, fallback)

/**
 * Give what now has words a name made from them, once: it is what services
 * ask by, and what the Rego says, so from then on it stays as the words change.
 */
const settleNames = (policy: DecidingPolicy): void => {
  for (const { id, label } of [...policy.facts]) {
    if (PLACEHOLDER.test(id) && label) rename(policy, id, nameFor(label, policy.facts.map((fact) => fact.id), 'fact'))
  }
  for (const fact of policy.facts) {
    if (fact.type !== 'choice') continue
    for (const choice of fact.choices) {
      if (!PLACEHOLDER.test(choice.id) || !choice.label) continue
      const [from, to] = [choice.id, nameFor(choice.label, fact.choices.map(({ id }) => id), 'choice')]
      choice.id = to
      const conditions =
        policy.kind === 'permission'
          ? policy.requirements.flatMap(({ condition, unless }) => (unless ? [condition, unless] : [condition]))
          : policy.cases.map(({ condition }) => condition)
      for (const test of conditions.flatMap(({ tests }) => tests)) {
        if ('among' in test && test.fact === fact.id) test.among = test.among.map((id) => (id === from ? to : id))
      }
      for (const example of policy.examples) if (example.facts[fact.id] === from) example.facts[fact.id] = to
    }
  }
  if (policy.kind === 'choice') {
    for (const outcome of policy.outcomes) {
      if (!PLACEHOLDER.test(outcome.id) || !outcome.label) continue
      const [from, to] = [outcome.id, nameFor(outcome.label, policy.outcomes.map(({ id }) => id), 'outcome')]
      outcome.id = to
      for (const given of policy.cases) if (given.outcome === from) given.outcome = to
      if (policy.otherwise === from) policy.otherwise = to
      for (const example of policy.examples) if (example.expect.outcome === from) example.expect.outcome = to
    }
  }
}

/** Without the tests of facts there no longer are. */
const withoutFact = (condition: Condition, gone: Id): Condition => ({
  ...condition,
  tests: condition.tests.filter(
    (test) =>
      test.fact !== gone &&
      !('to' in test && factOfQuantity(test.to) === gone)
  ),
})

/** What a button does, to a policy just read from the form it was on. */
const apply = (policy: DecidingPolicy, { verb, path }: Intent): void => {
  const [name, index, inner, at] = [path[0], Number(path[1]), path[2], Number(path[3])]

  if (name === 'facts') {
    const fact = policy.facts[index]
    if (inner === 'choices' && fact?.type === 'choice') {
      if (verb === 'add') fact.choices.push({ id: nextId('choice', fact.choices), label: '' })
      else fact.choices = rearrange(fact.choices, verb, at)
      return
    }
    if (verb === 'add') {
      const type = oneOf(path[1], FACT_TYPES, 'yes-no')
      const described = { id: nextId('fact', policy.facts), label: '' }
      policy.facts.push(
        type === 'yes-no'
          ? { ...described, type, negative: '' }
          : type === 'choice'
            ? { ...described, type, choices: [{ id: 'choice-1', label: '' }, { id: 'choice-2', label: '' }] }
            : { ...described, type }
      )
      return
    }
    policy.facts = rearrange(policy.facts, verb, index)
    if (verb === 'remove' && fact) {
      if (policy.kind === 'permission') {
        policy.requirements = policy.requirements.map(({ condition, unless, ...rest }) => ({
          ...rest,
          condition: withoutFact(condition, fact.id),
          ...(unless && withoutFact(unless, fact.id).tests.length > 0 ? { unless: withoutFact(unless, fact.id) } : {}),
        }))
      } else {
        policy.cases = policy.cases.map((given) => ({ ...given, condition: withoutFact(given.condition, fact.id) }))
      }
      for (const example of policy.examples) delete example.facts[fact.id]
    }
    return
  }

  const start = policy.facts.flatMap((fact) => firstTest(fact) ?? []).slice(0, 1)

  if (policy.kind === 'choice' && name === 'outcomes') {
    if (verb === 'add') policy.outcomes.push({ id: nextId('outcome', policy.outcomes), label: '' })
    else policy.outcomes = rearrange(policy.outcomes, verb, index)
    return
  }

  const rules = policy.kind === 'permission' ? policy.requirements : policy.cases
  if (name !== 'rules') return
  const rule = rules[index]
  if (path.length === 1 && verb === 'add') {
    const condition: Condition = { match: 'all', tests: start }
    if (policy.kind === 'permission') policy.requirements.push({ id: nextId('requirement', policy.requirements), condition })
    else if (policy.outcomes[0]) policy.cases.push({ id: nextId('case', policy.cases), condition, outcome: policy.outcomes[0].id })
    return
  }
  if (!rule) return
  if (inner === 'unless' && 'condition' in rule && policy.kind === 'permission') {
    const requirement = policy.requirements[index]
    if (path.length === 3) {
      if (verb === 'add') requirement.unless = { match: 'all', tests: start }
      else delete requirement.unless
    } else if (requirement.unless) {
      const test = Number(path[4])
      requirement.unless.tests = verb === 'add' ? [...requirement.unless.tests, ...start] : rearrange(requirement.unless.tests, verb, test)
      if (requirement.unless.tests.length === 0) delete requirement.unless
    }
    return
  }
  if (inner === 'tests') {
    rule.condition.tests = verb === 'add' ? [...rule.condition.tests, ...start] : rearrange(rule.condition.tests, verb, at)
    return
  }
  if (policy.kind === 'permission') {
    policy.requirements = rearrange(policy.requirements, verb, index)
    if (verb === 'remove') {
      for (const { expect } of policy.examples) if (expect.because) expect.because = expect.because.filter((id) => id !== rule.id)
    }
  } else policy.cases = rearrange(policy.cases, verb, index)
}

/**
 * The policy the form describes, after what its button does. Its examples are
 * forms of their own, so they come from the policy as it was.
 */
export const readPolicy = (before: Policy, fields: Fields, intent: Intent): Policy => {
  const described = {
    id: before.id,
    title: text(fields.title),
    topic: oneOf(fields.topic, TOPICS, before.topic),
    purpose: optional(fields.purpose),
    notes: optional(fields.notes),
    // Where it came from, and what it settles, are not on the form, and are not for it to lose.
    ...(before.from ? { from: before.from } : {}),
    ...(before.covers ? { covers: before.covers } : {}),
    // Nor is what else it says of itself: the standard it fills, whom it binds, who can read it, who sets what it leaves open, and whose spending it is for.
    ...(before.standard ? { standard: before.standard } : {}),
    ...(before.bindsFollowers ? { bindsFollowers: before.bindsFollowers } : {}),
    ...(before.readers ? { readers: before.readers } : {}),
    ...(before.setBy ? { setBy: before.setBy } : {}),
    ...(before.spendingOf ? { spendingOf: before.spendingOf } : {}),
  }
  // A value that no words say any more is not settled any more: a program is told what people read.
  const placed = new Set([...placedIn(before.kind === 'statement' ? text(fields.text) : undefined), ...placedIn(described.notes)])
  const terms = before.terms?.filter((term) => isPlaced(term, placed))
  const settled = terms?.length ? { terms } : {}
  if (before.kind === 'statement') return { ...described, ...settled, kind: 'statement', text: text(fields.text), ...(before.binds ? { binds: before.binds } : {}) }

  const facts = rows(fields.facts).map(readFact)
  const rules = rows(fields.rules)
  const policy: DecidingPolicy =
    before.kind === 'permission'
      ? {
          ...described,
          ...settled,
          kind: 'permission',
          subject: text(fields.subject),
          ...(text(fields.verb) === 'is' || text(fields.verb) === 'are' ? { verb: text(fields.verb) as 'is' | 'are' } : {}),
          action: text(fields.action),
          facts,
          requirements: rules.map((rule, index) => {
            const unless = rule.unless === undefined ? undefined : readCondition(row(rule.unless), facts)
            return {
              id: text(rule.id) || `requirement-${index + 1}`,
              condition: readCondition(row(rule.condition), facts),
              ...(unless && unless.tests.length > 0 ? { unless } : {}),
              reason: optional(rule.reason),
            }
          }),
          examples: structuredClone(before.examples),
        }
      : {
          ...described,
          ...settled,
          kind: 'choice',
          lead: text(fields.lead),
          outcomes: rows(fields.outcomes).map((outcome, index) => ({
            id: text(outcome.id) || `outcome-${index + 1}`,
            label: text(outcome.label),
          })),
          cases: rules.map((rule, index) => ({
            id: text(rule.id) || `case-${index + 1}`,
            condition: readCondition(row(rule.condition), facts),
            outcome: text(rule.outcome),
          })),
          otherwise: optional(fields.otherwise),
          facts,
          examples: structuredClone(before.examples),
        }
  apply(policy, intent)
  // It asked nothing and was meant to, until something is asked.
  if (before.kind === 'permission' && before.always && policy.kind === 'permission' && policy.requirements.length === 0) policy.always = true
  settleNames(policy)
  return policy
}

/** What somebody says a fact is, in a form: undefined until they do. */
export const readFactValue = (fact: Fact, value: FieldValue | undefined): FactValue | undefined => {
  if (fact.type === 'yes-no') return text(value) === 'yes' ? true : text(value) === 'no' ? false : undefined
  if (fact.type === 'choice') return fact.choices.find(({ id }) => id === text(value))?.id
  return number(value)
}

export const readFacts = (policy: DecidingPolicy, fields: Fields): Record<Id, FactValue> =>
  Object.fromEntries(
    policy.facts.flatMap((fact) => {
      const value = readFactValue(fact, fields[fact.id])
      return value === undefined ? [] : [[fact.id, value] as const]
    })
  )

/**
 * An example, with the answer whoever wrote it expects. Undefined without
 * one: what should happen is never filled in for them.
 */
export const readExample = (policy: DecidingPolicy, id: Id, fields: Fields): Example | undefined => {
  const described = { id, title: text(fields.title), facts: readFacts(policy, row(fields.facts)) }
  const answer = text(fields.answer)
  if (policy.kind === 'choice') {
    return policy.outcomes.some((outcome) => outcome.id === answer) ? { ...described, expect: { outcome: answer } } : undefined
  }
  if (answer !== 'yes' && answer !== 'no') return undefined
  const because = list(fields.because).filter((reason) => policy.requirements.some((requirement) => requirement.id === reason))
  return { ...described, expect: { allow: answer === 'yes', ...(answer === 'no' && because.length > 0 ? { because } : {}) } }
}

/** Put an example in, over the one with its id if there is one. */
export const putExample = (policy: DecidingPolicy, example: Example): void => {
  const examples = policy.examples as Example[]
  const index = examples.findIndex(({ id }) => id === example.id)
  if (index < 0) examples.push(example)
  else examples[index] = example
}
