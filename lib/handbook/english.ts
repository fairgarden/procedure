import { moneyInEnglish } from './amounts.ts'
import { MONTHS, saysWhatIs, yearEnding } from './model.ts'
import type {
  ChoicePolicy,
  Comparison,
  Condition,
  Fact,
  FactValue,
  Id,
  Month,
  PermissionPolicy,
  Policy,
  Quantity,
  Schedule,
  Requirement,
  Term,
  Test,
} from './model.ts'

/**
 * A policy in plain English: the words people read, vote on and print. The
 * Rego a service runs is written from the same data (`rego.ts`), with these
 * words over each rule, so the two cannot say different things.
 *
 * Precision comes before elegance: whether all or any of something is asked,
 * and what an exception covers, must never be left to the reader to guess. So
 * two or more tests are always a numbered list under "all of these are true"
 * or "at least one of these is true", never a run of "and"s and "or"s.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface EnglishOptions {
  /** The organization's currency, ISO 4217, for amounts of money. */
  currency: string
}

/** A condition, both on one line and laid out. */
export interface ConditionInEnglish {
  match: 'all' | 'any'
  /** Before two or more tests: "all of these are true:" or "at least one of these is true:". Null for one test, or none. */
  lead: string | null
  /** Each test, unlettered. */
  tests: string[]
  /** On one line: the test itself, or the lead and the tests as (i), (ii)… */
  text: string
}

export interface RequirementInEnglish {
  id: Id
  /** "a", "b", … "z", "aa", "bb". */
  letter: string
  /** The condition on one line. */
  text: string
  condition: ConditionInEnglish
  /** When it is not asked after all, on one line. */
  unless?: string
  exception?: ConditionInEnglish
  /** That is said once, after the items, for each that shares it. */
  waived?: true
  /** What someone is told when it stands in their way. */
  reason: string
}

export interface PermissionInEnglish {
  kind: 'permission'
  /**
   * "An applicant may become a member only if all of these are true:", and
   * the items follow. With one requirement it ends "only if", and the one
   * item finishes the sentence. With none it is the whole sentence: "An
   * applicant may become a member."
   */
  lead: string
  items: RequirementInEnglish[]
  /**
   * What lets somebody off every one of them, or most of them, where they
   * share it: said once after the items, "None of this is asked when …", or
   * "(b) to (d) are not asked when …", rather than in each. Those say so.
   */
  waived?: string
}

export interface CaseInEnglish {
  id: Id
  letter: string
  /** The outcome's label: "the treasurer". */
  outcome: string
  outcomeId: Id
  /** When it applies, on one line. */
  when: string
  condition: ConditionInEnglish
}

export interface ChoiceInEnglish {
  kind: 'choice'
  /**
   * "A purchase is approved by the first of these that applies:", and the
   * items follow, then `otherwise`. With no cases it is the whole sentence:
   * "A purchase is approved by the board."
   */
  lead: string
  items: CaseInEnglish[]
  /** The outcome's label when none of the items applies, lettered after them. */
  otherwise?: string
  /** Said instead, when there is no `otherwise`: that none applying leaves no answer. */
  unanswered?: string
}

export interface StatementInEnglish {
  kind: 'statement'
  text: string
}

export type PolicyInEnglish = PermissionInEnglish | ChoiceInEnglish | StatementInEnglish

/*
 * Words.
 */

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const ORDINALS: Record<number, [string, string]> = {
  3: ['third', 'thirds'],
  4: ['quarter', 'quarters'],
  5: ['fifth', 'fifths'],
  6: ['sixth', 'sixths'],
  7: ['seventh', 'sevenths'],
  8: ['eighth', 'eighths'],
  9: ['ninth', 'ninths'],
  10: ['tenth', 'tenths'],
}

/** (a) to (z), then (aa), (bb), as legal documents letter them. */
export const letterFor = (index: number): string => {
  const letter = String.fromCharCode(97 + (index % 26))
  return letter.repeat(Math.floor(index / 26) + 1)
}

/** (i), (ii), … for tests within an item. */
export const romanFor = (index: number): string => {
  const numerals: Array<[number, string]> = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
    [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ]
  let rest = index + 1
  let roman = ''
  for (const [value, numeral] of numerals) {
    while (rest >= value) {
      roman += numeral
      rest -= value
    }
  }
  return roman
}

/** "a", "a or b", "a, b, or c". */
export const listInEnglish = (items: string[], conjunction: 'and' | 'or'): string => {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, ${conjunction} ${items.at(-1)}`
}

/** The first letter a capital, as a sentence starts. */
export const capitalize = (text: string): string => {
  const first = text.codePointAt(0)
  if (first === undefined) return text
  const character = String.fromCodePoint(first)
  return character.toLocaleUpperCase('en') + text.slice(character.length)
}

/**
 * The first letter small, as words go in the middle of a sentence: "the
 * Treasurer", "events". A first word in capitals, as "MLT" or "MLT’s", is a
 * name, and stays as it is.
 */
export const lowerFirst = (text: string): string => {
  if (/^\p{Lu}[\p{Lu}\d]+(?:[’']s)?(?![\p{Ll}])/u.test(text)) return text
  const first = text.codePointAt(0)
  if (first === undefined) return text
  const character = String.fromCodePoint(first)
  return character.toLocaleLowerCase('en') + text.slice(character.length)
}

const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 20 })

/** Every digit it has, and no more: 1,000, 12.5, 0.07. */
export const numberInEnglish = (value: number): string => numberFormat.format(value)

export { moneyInEnglish }

const IRREGULAR: Record<string, string> = {
  people: 'person',
  persons: 'person',
  children: 'child',
  men: 'man',
  women: 'woman',
  feet: 'foot',
  teeth: 'tooth',
  mice: 'mouse',
  geese: 'goose',
  movies: 'movie',
  cookies: 'cookie',
  series: 'series',
  species: 'species',
}

const singularWord = (word: string): string => {
  const lower = word.toLowerCase()
  if (IRREGULAR[lower]) return word === lower ? IRREGULAR[lower] : capitalize(IRREGULAR[lower])
  if (/(ss|us|is)$/i.test(word)) return word
  if (/[^aeiou]ies$/i.test(word)) return `${word.slice(0, -3)}y`
  if (/(ches|shes|xes|sses|zzes)$/i.test(word)) return word.slice(0, -2)
  if (/s$/i.test(word)) return word.slice(0, -1)
  return word
}

/** A unit, given in the plural, for one of it: "days" → "day", "hours of service" → "hour of service". */
export const singularUnit = (unit: string): string => {
  const of = unit.search(/\s+of\s+/i)
  if (of > 0) {
    const head = unit.slice(0, of)
    const words = head.split(/(\s+)/)
    words[words.length - 1] = singularWord(words[words.length - 1])
    return words.join('') + unit.slice(of)
  }
  const words = unit.split(/(\s+)/)
  words[words.length - 1] = singularWord(words[words.length - 1])
  return words.join('')
}

/** "18 years", "1 day", or the number alone without a unit. */
export const quantityInEnglish = (value: number, unit?: string): string => {
  const number = numberInEnglish(value)
  const words = unit?.trim()
  if (!words) return number
  if (words === '%') return `${number}%`
  return `${number} ${Math.abs(value) === 1 ? singularUnit(words) : words}`
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/**
 * A share by itself: "50%", "two-thirds". A percentage wherever one says it
 * exactly, since that is how a group talks about its votes; a third has none,
 * and 33% is a different rule.
 */
export const shareName = (numerator: number, denominator: number): string => {
  if ((numerator * 1000) % denominator === 0) return `${numberInEnglish((numerator * 100) / denominator)}%`
  const divisor = gcd(numerator, denominator)
  const [n, d] = [numerator / divisor, denominator / divisor]
  if (n < d && ORDINALS[d] && SMALL[n]) return `${SMALL[n]}-${ORDINALS[d][n === 1 ? 0 : 1]}`
  return `${numberInEnglish(n)}/${numberInEnglish(d)}`
}

/** A share, as it comes before what it is of: "50% of", "two-thirds of", "twice". */
export const shareInEnglish = (numerator: number, denominator: number): string => {
  const times = numerator / denominator
  if (times === 1) return 'all of'
  if (Number.isInteger(times) && denominator !== 100) return times === 2 ? 'twice' : `${SMALL[times] ?? numberInEnglish(times)} times`
  return `${shareName(numerator, denominator)} of`
}

/** What a share is of, after "of": "the number of votes cast" is "the votes cast", as anyone would say it. */
const wholeOf = (share: string, label: string): string => {
  const counted = share.endsWith(' of') ? /^the (?:total )?number of (?=\S)/i.exec(label) : null
  if (!counted) return label
  // "50% of the members", but "50% of its members": words that already say whose they are need no "the".
  const rest = label.slice(counted[0].length)
  return /^(?:the|a|an|its|their|his|her|our|your|my|this|that|these|those|each|every|all)\s|^\S+[’']s\s/i.test(rest) ? rest : `the ${rest}`
}

/*
 * Facts and tests.
 */

const factsOf = (policy: Policy): Fact[] => (policy.kind === 'statement' ? [] : policy.facts)

const findFact = (policy: Policy, id: Id): Fact | undefined => factsOf(policy).find((fact) => fact.id === id)

/** What a fact is called; its id, spaced, until it has a label. */
export const factLabel = (fact: Fact): string => fact.label.trim() || fact.id.replace(/-/g, ' ')

const negativeOf = (fact: Extract<Fact, { type: 'yes-no' }>) =>
  fact.negative.trim() || `it is not so that ${factLabel(fact)}`

/** A fact a test names that the policy no longer has. */
const unknownFact = (id: Id) => `“${id.replace(/-/g, ' ')}” (a fact this policy does not ask for)`

const subjectOf = (policy: Policy, id: Id) => {
  const fact = findFact(policy, id)
  return fact ? factLabel(fact) : unknownFact(id)
}

const choiceLabel = (fact: Fact | undefined, id: Id) => {
  const choice = fact?.type === 'choice' ? fact.choices.find((candidate) => candidate.id === id) : undefined
  return choice?.label.trim() || `“${id.replace(/-/g, ' ')}”`
}

const COMPARE: Record<Comparison, string> = {
  'at-least': 'at least',
  'more-than': 'more than',
  'at-most': 'at most',
  'less-than': 'less than',
  equals: 'exactly',
}

/** "More than 50% of the votes cast", to head a column with. */
export const shareOfInEnglish = ({ numerator, denominator, compare, of }: { numerator: number; denominator: number; compare: Comparison; of: Fact }): string =>
  capitalize(`${COMPARE[compare]} ${shareInEnglish(numerator, denominator)} ${wholeOf(shareInEnglish(numerator, denominator), factLabel(of))}`)

const amountInEnglish = (value: number, fact: Fact | undefined, options: EnglishOptions) =>
  fact?.type === 'money' ? moneyInEnglish(value, options.currency) : quantityInEnglish(value, fact?.type === 'number' ? fact.unit : undefined)

const quantityTo = (to: Quantity, fact: Fact | undefined, policy: Policy, options: EnglishOptions) => {
  if ('number' in to) return amountInEnglish(to.number, fact, options)
  if ('fact' in to) return subjectOf(policy, to.fact)
  if ('less' in to) return `${amountInEnglish(to.less.number, fact, options)} less ${subjectOf(policy, to.less.fact)}`
  const share = shareInEnglish(to.share.numerator, to.share.denominator)
  return `${share} ${wholeOf(share, subjectOf(policy, to.share.of))}`
}

/** What a test asks, with the verb: "is at least 18 years", "is a public event or a private gathering". */
const predicate = (test: Test, policy: Policy, options: EnglishOptions, verb: 'is' | 'must be'): string => {
  const fact = findFact(policy, test.fact)
  if ('among' in test) {
    const names = test.among.map((id) => choiceLabel(fact, id))
    if (!test.not) return `${verb} ${listInEnglish(names, 'or')}`
    const not = verb === 'is' ? 'is not' : 'must not be'
    if (names.length === 1) return `${not} ${names[0]}`
    return `${verb} neither ${names.slice(0, -1).join(', ')}${names.length > 2 ? ',' : ''} nor ${names.at(-1)}`
  }
  if ('compare' in test) {
    // Fewer people, and less time: what is counted one by one says so in its name.
    const counted = fact?.type === 'number' && /^(?:the )?number of\b/i.test(factLabel(fact))
    const compare = test.compare === 'less-than' && counted ? 'fewer than' : COMPARE[test.compare]
    return `${verb} ${compare} ${quantityTo(test.to, fact, policy, options)}`
  }
  return `${verb} ${test.is ? 'so' : 'not so'}`
}

/** One test, as a clause: "the applicant's age is at least 18 years". */
/** What a number in a rule is about, for a field that holds only the number: "The cost of the expense is at most". */
export const limitInEnglish = (fact: Fact, compare: Comparison): string => capitalize(`${factLabel(fact)} is ${COMPARE[compare]}`)

export const testInEnglish = (test: Test, policy: Policy, options: EnglishOptions): string => {
  const fact = findFact(policy, test.fact)
  if ('is' in test && fact?.type === 'yes-no') return test.is ? factLabel(fact) : negativeOf(fact)
  if ('is' in test) return `${test.is ? '' : 'it is not so that '}${subjectOf(policy, test.fact)}`
  return `${subjectOf(policy, test.fact)} ${predicate(test, policy, options, 'is')}`
}

/** A condition, both on one line and laid out. */
export const conditionParts = (condition: Condition, policy: Policy, options: EnglishOptions): ConditionInEnglish => {
  const tests = condition.tests.map((test) => testInEnglish(test, policy, options))
  if (tests.length === 0) return { match: condition.match, lead: null, tests, text: condition.match === 'all' ? 'always' : 'never' }
  if (tests.length === 1) return { match: condition.match, lead: null, tests, text: tests[0] }
  const lead = condition.match === 'all' ? 'all of these are true:' : 'at least one of these is true:'
  return {
    match: condition.match,
    lead,
    tests,
    text: `${lead} ${tests.map((test, index) => `(${romanFor(index)}) ${test}`).join('; ')}`,
  }
}

/** A condition on one line: "the applicant's age is at least 18 years", or "at least one of these is true: (i) …; (ii) …". */
export const conditionInEnglish = (condition: Condition, policy: Policy, options: EnglishOptions): string =>
  conditionParts(condition, policy, options).text

/** What someone is told when a requirement stands in their way: its own reason, or one said from its condition. */
export const reasonFor = (requirement: Requirement, policy: Policy, options: EnglishOptions): string => {
  const given = requirement.reason?.trim()
  if (given) return given
  const { condition, unless } = requirement
  let reason: string
  if (condition.tests.length === 0) {
    reason = condition.match === 'all' ? 'Nothing is asked here yet.' : 'This cannot be met: it asks nothing yet.'
  } else if (condition.tests.length === 1) {
    const [test] = condition.tests
    const fact = findFact(policy, test.fact)
    reason =
      'is' in test
        ? `It must be true that ${testInEnglish(test, policy, options)}.`
        : `${capitalize(fact ? factLabel(fact) : unknownFact(test.fact))} ${predicate(test, policy, options, 'must be')}.`
  } else {
    const tests = condition.tests.map((test, index) => `(${romanFor(index)}) ${testInEnglish(test, policy, options)}`)
    reason = `${condition.match === 'all' ? 'All' : 'At least one'} of these must be true: ${tests.join('; ')}.`
  }
  if (unless && unless.tests.length > 0) reason += ` This is not asked when ${conditionInEnglish(unless, policy, options)}.`
  return reason
}

/*
 * Policies.
 */

const sentenceStart = (text: string, fallback: string) => capitalize(text.trim() || fallback)

const permissionLead = (policy: PermissionPolicy, count: number) => {
  const opening = `${sentenceStart(policy.subject, 'Someone')} ${saysWhatIs(policy) ? policy.verb : 'may'} ${policy.action.trim() || (saysWhatIs(policy) ? 'so' : 'do this')}`
  if (count === 0) return `${opening}.`
  if (count === 1) return `${opening} only if`
  return `${opening} only if all of these are true:`
}

const choiceLead = (policy: ChoicePolicy) => sentenceStart(policy.lead, 'The answer is')

const outcomeLabel = (policy: ChoicePolicy, id: Id) =>
  policy.outcomes.find((outcome) => outcome.id === id)?.label.trim() || `“${id.replace(/-/g, ' ')}”`

const UNANSWERED = 'If none of these applies, this policy gives no answer.'

/*
 * Terms.
 */

/** A term, as it goes in a policy's words. */
export const monthName = (month: Month) => month.charAt(0).toUpperCase() + month.slice(1)

/** The months, in words: "from May to October" where they run on, else "in May, June and September". */
const monthsInEnglish = (months: readonly Month[]): string => {
  const at = months.map((month) => MONTHS.indexOf(month)).sort((a, b) => a - b)
  const runs = at.every((month, index) => index === 0 || month === at[index - 1] + 1)
  if (at.length > 2 && runs) return `from ${monthName(MONTHS[at[0]])} to ${monthName(MONTHS[at.at(-1)!])}`
  return `in ${listInEnglish(at.map((month) => monthName(MONTHS[month])), 'and')}`
}

/** Every month of a season, or every second one, in a row round the year: from which to which. Three make a row, or the `least` that do. */
export const seasonOf = (months: readonly Month[], step = 1, least = 3): readonly [Month, Month] | undefined => {
  const at = [...new Set(months)].map((month) => MONTHS.indexOf(month)).sort((a, b) => a - b)
  if (at.length < least || at.length === MONTHS.length) return undefined
  // One over the winter starts in the fall.
  for (const [first] of at.entries()) {
    const row = [...at.slice(first), ...at.slice(0, first)]
    if (row.every((month, index) => index === 0 || (month - row[index - 1] + MONTHS.length) % MONTHS.length === step)) return [MONTHS[row[0]], MONTHS[row.at(-1)!]]
  }
  return undefined
}

/** "from March to October", after how often it is in them; else each of them, "March, June, and September", from the first. */
export const seasonInEnglish = (months: readonly Month[], step = 1, least?: number): { row: true; words: string } | { row: false; words: string } => {
  const season = seasonOf(months, step, least)
  return season ? { row: true, words: `from ${monthName(season[0])} to ${monthName(season[1])}` } : { row: false, words: listInEnglish([...new Set(months)].map(monthName), 'and') }
}

/** The months a policy names, in its words: every second one is "from March to September" too, after "of every other month". */
const monthsOfTerm = (months: readonly Month[], among: readonly Term[]): string => {
  if (new Set(months).size === MONTHS.length) return 'all year'
  const often = among.find(({ id }) => id === 'often')
  // After "of every month", two are a row as well: "from March to April".
  const { row, words } = seasonInEnglish(months, often?.type === 'choice' && often.value === 'every-two-months' ? 2 : 1, often ? 2 : 3)
  return row ? words : `in ${words}`
}

/** A schedule in words: "every day", "every 3 days from May to October", "every week in June and July". Every month of one month alone is once a year. */
export const scheduleInEnglish = (schedule: Schedule): string => {
  const once = schedule.unit === 'month' && schedule.months?.length === 1
  const every = schedule.every === 1 ? `every ${once ? 'year' : schedule.unit}` : `every ${schedule.every} ${schedule.unit}s`
  return schedule.months && schedule.months.length < 12 ? `${every} ${monthsInEnglish(schedule.months)}` : every
}

export const termInEnglish = (term: Term, options: EnglishOptions, /** The policy's others, for one that goes by another's answer. */ among: readonly Term[] = []): string => {
  switch (term.type) {
    case 'number':
      return quantityInEnglish(term.value, term.unit)
    case 'money':
      return moneyInEnglish(term.value, options.currency)
    case 'share':
      return `${term.value.atLeast ? 'at least' : 'more than'} ${shareName(term.value.numerator, term.value.denominator)}`
    case 'yes-no':
      return term.value ? term.yes : term.no
    case 'choice':
      return term.choices.find(({ id }) => id === term.value)?.label ?? ''
    case 'text':
      return term.value
    case 'list':
      // Whole sentences stay as they are.
      if (term.value.length > 0 && term.value.every(({ label }) => /[.!?]$/.test(label))) return term.value.map(({ label }) => label).join(' ')
      // Something with a comma in it, such as what an officer does, is set apart by more than another.
      return term.value.some(({ label }) => label.includes(','))
        ? term.value.map(({ label }) => label).join('; ').replace(/; ([^;]*)$/, '; and $1')
        : listInEnglish(term.value.map(({ label }) => label), 'and')
    case 'schedule':
      return scheduleInEnglish(term.value)
    case 'budget-line':
      return budgetLineInEnglish(term, options)
    case 'fiscal-year':
      return fiscalYearInEnglish(term.value)
    case 'time':
      return timeInEnglish(term.value)
    case 'months':
      return monthsOfTerm(term.value, among)
    case 'question':
      return questionInEnglish(term, among)
  }
}

type QuestionTerm = Extract<Term, { type: 'question' }>

/** What there is to answer a question with, where that is not whatever somebody writes: "yes or no", "any of Gardening, Events and Construction". */
const answersInEnglish = ({ value, options = [] }: QuestionTerm): string | undefined => {
  const labels = options.map(({ label }) => label)
  // One with a comma in it is set apart by more than a comma.
  const listed = (word: 'and' | 'or') => (labels.some((label) => label.includes(',')) ? labels.join('; ') : listInEnglish(labels, word))
  switch (value) {
    case 'yes-no':
      return 'yes or no'
    case 'one':
      return listed('or')
    case 'several':
      return `any of ${listed('and')}`
    case 'agree':
      return 'has to be agreed to'
    default:
      return undefined
  }
}

/** When a question is asked, where it is not always: "asked only after “yes” to “Did somebody refer you?”". */
export const whenAsked = ({ when }: QuestionTerm, among: readonly Term[]): string | undefined => {
  const other = when && among.find((term): term is QuestionTerm => term.id === when.question && term.type === 'question')
  if (!when || !other) return undefined
  const said = when.is.map((id) => `“${other.options?.find((option) => option.id === id)?.label ?? id}”`)
  return `asked only after ${listInEnglish(said, 'or')} to “${other.label}”`
}

/** A question of a form, with what there is to answer it with: "Have you been in a garden before? (yes or no) It is alright to say no." */
export const questionInEnglish = (term: QuestionTerm, among: readonly Term[] = []): string => {
  const how = [term.value === 'agree' && term.optional ? 'can be agreed to' : answersInEnglish(term), term.optional && term.value !== 'agree' ? 'can be left empty' : undefined, whenAsked(term, among)].filter(Boolean)
  const help = term.help?.trim()
  // What helps with one that ends as no sentence does, as "Address", is a sentence after it.
  const ends = help && !/[.!?:…]$/.test(term.label) ? '.' : ''
  return [how.length > 0 ? `${term.label} (${how.join('; ')})${ends}` : `${term.label}${ends}`, help].filter(Boolean).join(' ')
}

/** A time of day in words: "6:30 p.m.", "7 p.m.", "noon". */
export const timeInEnglish = (time: string): string => {
  const [hour, minute] = time.split(':').map(Number)
  if (minute === 0 && hour % 12 === 0) return hour === 12 ? 'noon' : 'midnight'
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'a.m.' : 'p.m.'}`
}

/** What a full stop comes after: one that ends in a point of its own, as "7:30 p.m." does, gives it up, since no sentence ends in two. */
export const beforePoint = (words: string): string => words.replace(/\.$/, '')

/** A day in words: "May 1, 2024". */
export const dayInEnglish = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number)
  return `${monthName(MONTHS[month - 1])} ${date}, ${year}`
}

/** A fiscal year in words, by its first day: "from May 1, 2024 to April 30, 2025". */
export const fiscalYearInEnglish = (starts: string): string => `from ${dayInEnglish(starts)} to ${dayInEnglish(yearEnding(starts))}`

/** A line of a budget, as an item of its list: "The spring fair, for events: $400, which the Events Committee may spend. The fair pays for itself." */
export const budgetLineInEnglish = (line: Extract<Term, { type: 'budget-line' }>, options: EnglishOptions): string =>
  [
    `${line.label}${line.category ? `, for ${lowerFirst(line.category)}` : ''}: ${moneyInEnglish(line.value, options.currency)}`,
    line.spentBy ? `, which ${lowerFirst(line.spentBy)} may spend` : '',
    // A sentence of its own after it, where it says why.
    line.reason?.trim() ? `. ${line.reason.trim()}` : '',
  ].join('')

const PLACE = /\{([a-z][a-z0-9-]*)\}/g

/** The terms that some words are written with, and the lines of an agenda. */
export const placedIn = (text: string | undefined): Set<Id> => new Set([...(text ?? '').matchAll(PLACE)].map(([, id]) => id))

/** The terms that a policy's own words and notes are written with. */
export const placedInPolicy = (policy: Policy): Set<Id> => new Set([...placedIn(policy.kind === 'statement' ? policy.text : undefined), ...placedIn(policy.notes)])

/** The lines of a routine's agenda that are in some of its months alone, by their ids: words can say each by itself. */
const partsOfYear = (term: Term): Map<Id, readonly Month[]> => new Map(term.type === 'schedule' ? (term.agenda ?? []).flatMap(({ id, months }) => (months && id !== term.id ? [[id, months] as const] : [])) : [])

/** Everything that words can name in braces: each term, and such a line of a routine's agenda. */
export const placesIn = (terms: readonly Term[] = []): Set<Id> => new Set(terms.flatMap((term) => [term.id, ...partsOfYear(term).keys()]))

/** Whether some words are written with a term, or with a line of its agenda. */
export const isPlaced = (term: Term, placed: ReadonlySet<Id>): boolean => [...placesIn([term])].some((id) => placed.has(id))

/** Words, with every term in its place. A term that says nothing leaves no gap where it was. Months that are said by themselves, "in January" for a line of a routine's agenda, are not said again as those of the routine. */
export const fillIn = (text: string, terms: readonly Term[] | undefined, options: EnglishOptions): string => {
  if (!terms?.length) return text
  const placed = placedIn(text)
  const parts = new Map(terms.flatMap((term) => [...partsOfYear(term)]))
  const known = new Map(terms.map((term) => [term.id, term]))
  const without = (term: Term): Term => {
    if (term.type !== 'schedule' || !term.value.months) return term
    const apart = [...partsOfYear(term)].flatMap(([id, months]) => (placed.has(id) && !known.has(id) ? months : []))
    const months = term.value.months.filter((month) => !apart.includes(month))
    return apart.length > 0 && months.length > 0 ? { ...term, value: { ...term.value, months } } : term
  }
  return text
    .replace(PLACE, (place, id: Id, at: number) => {
      const term = known.get(id)
      if (!term) return parts.has(id) ? monthsInEnglish(parts.get(id)!) : place
      const said = termInEnglish(without(term), options, terms)
      return term.type === 'time' && text[at + place.length] === '.' ? beforePoint(said) : said
    })
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/[ \t]{2,}/g, ' ').replace(/ ([.,;])/g, '$1').trim())
    .filter(Boolean)
    .join('\n\n')
}

/** Anything that goes with a policy, in full. */
export const notesInEnglish = (policy: Policy, options: EnglishOptions): string | undefined =>
  policy.notes && (fillIn(policy.notes, policy.terms, options) || undefined)

/** How many have to share an exception, for it to be said once where some others do not. */
const SHARED = 3
/** Those that have the same exception: all of them, or so many one after another, "(b) to (f)". Here and there among the others, each says its own. */
const sharedBy = (exceptions: readonly (string | undefined)[]): number[] => {
  for (const [first, exception] of exceptions.entries()) {
    if (exception === undefined) continue
    const sharing = exceptions.flatMap((other, index) => (other === exception ? [index] : []))
    const together = sharing.at(-1)! - first === sharing.length - 1
    if (sharing[0] === first && together && sharing.length >= (sharing.length === exceptions.length ? 2 : SHARED)) return sharing
  }
  return []
}

/** A policy, in parts for a page to lay out. */
export const policyInEnglish = (policy: Policy, options: EnglishOptions): PolicyInEnglish => {
  if (policy.kind === 'statement') return { kind: 'statement', text: fillIn(policy.text, policy.terms, options) }
  if (policy.kind === 'permission') {
    const exceptions = policy.requirements.map(({ unless }) => (unless?.tests.length ? conditionInEnglish(unless, policy, options) : undefined))
    const sharing = sharedBy(exceptions)
    const shared = exceptions[sharing[0]]
    return {
      kind: 'permission',
      lead: permissionLead(policy, policy.requirements.length),
      ...(shared === undefined ? {} : { waived: sharing.length === exceptions.length ? `None of this is asked when ${shared}.` : `(${letterFor(sharing[0])}) to (${letterFor(sharing.at(-1)!)}) are not asked when ${shared}.` }),
      items: policy.requirements.map((requirement, index) => {
        const condition = conditionParts(requirement.condition, policy, options)
        const exception = requirement.unless && conditionParts(requirement.unless, policy, options)
        return {
          id: requirement.id,
          letter: letterFor(index),
          text: condition.text,
          condition,
          ...(exception ? { unless: exception.text, exception } : {}),
          ...(sharing.includes(index) ? { waived: true as const } : {}),
          reason: reasonFor(requirement, policy, options),
        }
      }),
    }
  }
  const lead = choiceLead(policy)
  if (policy.cases.length === 0) {
    return {
      kind: 'choice',
      lead: policy.otherwise ? `${lead} ${outcomeLabel(policy, policy.otherwise)}.` : `${lead} (no answer yet).`,
      items: [],
    }
  }
  return {
    kind: 'choice',
    lead: `${lead} the first of these that applies:`,
    items: policy.cases.map((item, index) => {
      const condition = conditionParts(item.condition, policy, options)
      return {
        id: item.id,
        letter: letterFor(index),
        outcome: outcomeLabel(policy, item.outcome),
        outcomeId: item.outcome,
        when: condition.text,
        condition,
      }
    }),
    ...(policy.otherwise ? { otherwise: outcomeLabel(policy, policy.otherwise) } : { unanswered: UNANSWERED }),
  }
}

interface Line {
  text: string
  /** A test in a list, which takes a semicolon when another line follows. */
  test?: boolean
}

const HANG = '    '

const testLines = (condition: ConditionInEnglish, indent: string): Line[] =>
  condition.tests.map((test, index) => ({ text: `${indent}(${romanFor(index)}) ${test}`, test: true }))

/**
 * One item's lines, without its last punctuation: its marker, the condition,
 * and what it does not apply to. Tests are indented under it, and an
 * exception after a list of tests starts a line of its own at the item's
 * indent, so it cannot be read as part of the last test.
 */
const itemLines = (head: string, condition: ConditionInEnglish, exception?: ConditionInEnglish): Line[] => {
  const lines: Line[] = []
  const indent = head ? HANG : ''
  if (condition.lead === null) {
    if (!exception) return [{ text: `${head}${condition.text}` }]
    if (exception.lead === null) return [{ text: `${head}${condition.text}, unless ${exception.text}` }]
    return [{ text: `${head}${condition.text}, unless ${exception.lead}` }, ...testLines(exception, `${indent}  `)]
  }
  lines.push({ text: `${head}${condition.lead}` }, ...testLines(condition, `${indent}  `))
  if (exception) {
    if (exception.lead === null) lines.push({ text: `${indent}unless ${exception.text}` })
    else lines.push({ text: `${indent}unless ${exception.lead}` }, ...testLines(exception, `${indent}  `))
  }
  return lines
}

/** Lines punctuated: a semicolon after each test that another line follows, and `end` after the last. */
const punctuate = (lines: Line[], end: string): string[] =>
  lines.map((line, index) => (index === lines.length - 1 ? `${line.text}${end}` : line.test ? `${line.text};` : line.text))

/**
 * The lines of a requirement or case as plain text, without the final
 * punctuation, for a comment over its rule: "(b) the applicant lives in the
 * neighborhood, unless …".
 */
export const itemText = (policy: Policy, id: Id, options: EnglishOptions): string[] => {
  const english = policyInEnglish(policy, options)
  if (english.kind === 'permission') {
    const item = english.items.find((candidate) => candidate.id === id)
    return item ? punctuate(itemLines(`(${item.letter}) `, item.condition, item.exception), '') : []
  }
  if (english.kind === 'choice') {
    const item = english.items.find((candidate) => candidate.id === id)
    return item ? punctuate(itemLines(`(${item.letter}) ${item.outcome}, if `, item.condition), '') : []
  }
  return []
}

/** The policy as plain text, with (a), (b), (c): for print, and for the Rego it becomes. */
export const policyText = (policy: Policy, options: EnglishOptions): string => {
  const english = policyInEnglish(policy, options)
  if (english.kind === 'statement') return english.text
  if (english.kind === 'permission') {
    if (english.items.length === 0) return english.lead
    if (english.items.length === 1) {
      // One requirement finishes the lead's sentence: "… only if the applicant's age is at least 18 years."
      const [first, ...rest] = punctuate(itemLines('', english.items[0].condition, english.items[0].exception), '.')
      return [`${english.lead} ${first}`, ...rest].join('\n')
    }
    const lines = english.items.flatMap((item, index) =>
      punctuate(itemLines(`(${item.letter}) `, item.condition, item.waived ? undefined : item.exception), index === english.items.length - 1 ? '.' : ';')
    )
    return [english.lead, ...lines, ...(english.waived ? [english.waived] : [])].join('\n')
  }
  if (english.items.length === 0) return english.lead
  const last = english.items.length - 1
  const lines = english.items.flatMap((item, index) =>
    punctuate(itemLines(`(${item.letter}) ${item.outcome}, if `, item.condition), index === last && !english.otherwise ? '.' : ';')
  )
  if (english.otherwise) lines.push(`(${letterFor(english.items.length)}) ${english.otherwise}, in any other case.`)
  return [english.lead, ...lines, ...(english.unanswered ? [english.unanswered] : [])].join('\n')
}

/*
 * Situations: the facts of an example.
 */

const isValue = (fact: Fact, value: unknown): value is FactValue => {
  if (fact.type === 'yes-no') return typeof value === 'boolean'
  if (fact.type === 'number' || fact.type === 'money') return typeof value === 'number' && Number.isFinite(value)
  return typeof value === 'string' && fact.choices.some((choice) => choice.id === value)
}

const shown = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? String(value)
  return `“${text.length > 60 ? `${text.slice(0, 60)}…` : text}”`
}

/**
 * One fact, as a clause: "the applicant's age is 17 years", or for a yes or
 * no its statement either way. Said plainly when it is not known, or not in a
 * form the policy can use.
 */
export const factValueInEnglish = (fact: Fact, value: unknown, options: EnglishOptions): string => {
  const label = factLabel(fact)
  if (value === undefined || value === null) return fact.type === 'yes-no' ? `it is not known whether ${label}` : `${label} is not known`
  if (!isValue(fact, value)) {
    const wanted =
      fact.type === 'yes-no' ? 'yes or no' : fact.type === 'choice' ? 'one of the choices' : fact.type === 'money' ? 'an amount' : 'a number'
    return `${label} is given as ${shown(value)}, which is not ${wanted}`
  }
  if (fact.type === 'yes-no') return value ? label : negativeOf(fact)
  if (fact.type === 'choice') return `${label} is ${choiceLabel(fact, value as Id)}`
  return `${label} is ${amountInEnglish(value as number, fact, options)}`
}

/** What a policy holds each fact against a share of: the votes for, against the votes cast. */
const wholesIn = (policy: Policy): Map<Id, Id> => {
  if (policy.kind === 'statement') return new Map()
  const conditions = policy.kind === 'permission' ? policy.requirements.flatMap(({ condition, unless }) => (unless ? [condition, unless] : [condition])) : policy.cases.map(({ condition }) => condition)
  return new Map(
    conditions.flatMap(({ tests }) => tests.flatMap((test) => ('to' in test && 'share' in test.to ? [[test.fact, test.to.share.of] as const] : [])))
  )
}

/** " (64%)", beside a count the policy reads as a share: to a tenth, so that just over half never reads as half. */
const asShare = (value: unknown, whole: unknown): string =>
  typeof value === 'number' && typeof whole === 'number' && whole > 0 ? ` (${numberInEnglish(Math.round((value * 1000) / whole) / 10)}%)` : ''

/**
 * What an example's facts say, in a sentence or two: "The applicant's age is
 * 17 years, and the applicant lives in the neighborhood. It is not known what
 * the cost is."
 */
export const situationInEnglish = (policy: Policy, facts: Record<string, unknown>, options: EnglishOptions): string => {
  const known: string[] = []
  const unknown: string[] = []
  const wholes = wholesIn(policy)
  for (const fact of factsOf(policy)) {
    const value = Object.hasOwn(facts, fact.id) ? facts[fact.id] : undefined
    if (value === undefined || value === null) {
      unknown.push(fact.type === 'yes-no' ? `whether ${factLabel(fact)}` : `what ${factLabel(fact)} is`)
    } else {
      const of = wholes.get(fact.id)
      known.push(factValueInEnglish(fact, value, options) + (of && Object.hasOwn(facts, of) ? asShare(value, facts[of]) : ''))
    }
  }
  const sentences: string[] = []
  if (known.length > 0) sentences.push(`${capitalize(listInEnglish(known, 'and'))}.`)
  if (unknown.length > 0) sentences.push(`It is not known ${listInEnglish(unknown, 'or')}.`)
  return sentences.join(' ')
}
