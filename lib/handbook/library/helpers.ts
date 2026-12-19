import type { ChoiceExample, Comparison, Condition, Fact, FactValue, Id, PermissionExample, Test } from '../model.ts'

/**
 * The few shapes the starters are written in, so each one reads close to
 * what it says. Nothing here is a rule of its own.
 */

export const all = (...tests: Test[]): Condition => ({ match: 'all', tests })
export const any = (...tests: Test[]): Condition => ({ match: 'any', tests })

export const holds = (fact: Id): Test => ({ fact, is: true })
export const fails = (fact: Id): Test => ({ fact, is: false })
export const among = (fact: Id, ...choices: Id[]): Test => ({ fact, among: choices })

const compare = (comparison: Comparison) => (fact: Id, number: number): Test => ({ fact, compare: comparison, to: { number } })
export const atLeast = compare('at-least')
export const atMost = compare('at-most')
export const lessThan = compare('less-than')

export const moreThanFact = (fact: Id, other: Id): Test => ({ fact, compare: 'more-than', to: { fact: other } })

/** "at least two-thirds of the votes cast". */
export const share = (fact: Id, comparison: Comparison, numerator: number, denominator: number, of: Id): Test => ({
  fact,
  compare: comparison,
  to: { share: { numerator, denominator, of } },
})

export const yesNo = (id: Id, label: string, negative: string, help?: string): Fact => ({
  id,
  type: 'yes-no',
  label,
  negative,
  ...(help ? { help } : {}),
})

/** The same, where another policy says whether it is so: what has to be known for that is asked instead. */
export const answeredBy = (policy: Id, fact: Fact): Fact => (fact.type === 'yes-no' ? { ...fact, policy } : fact)

/** A count of people or things: its label already says what it counts. */
export const count = (id: Id, label: string, help?: string): Fact => ({ id, type: 'number', label, ...(help ? { help } : {}) })

/** A length of time, said with its unit: "the time since the member joined is at least 30 days". */
export const duration = (id: Id, label: string, unit: string, help?: string): Fact => ({
  id,
  type: 'number',
  label,
  unit,
  ...(help ? { help } : {}),
})

export const amount = (id: Id, label: string, help?: string): Fact => ({ id, type: 'money', label, ...(help ? { help } : {}) })

export const choice = (id: Id, label: string, choices: Record<Id, string>): Fact => ({
  id,
  type: 'choice',
  label,
  choices: Object.entries(choices).map(([choiceId, choiceLabel]) => ({ id: choiceId, label: choiceLabel })),
})

type Facts = Record<Id, FactValue>

export const yes = (id: Id, title: string, facts: Facts): PermissionExample => ({ id, title, facts, expect: { allow: true } })

/** A no, with the one requirement that stands in the way. */
export const no = (id: Id, title: string, because: Id, facts: Facts): PermissionExample => ({
  id,
  title,
  facts,
  expect: { allow: false, because: [because] },
})

export const answer = (id: Id, title: string, outcome: Id, facts: Facts): ChoiceExample => ({ id, title, facts, expect: { outcome } })
