import { capitalize, listInEnglish, quantityInEnglish } from '../english.ts'
import type { Option } from '../basics.ts'
import type { Fact, FactValue, Id, PermissionPolicy, Policy, Requirement, Test } from '../model.ts'
import { wholeFor } from '../numbers.ts'
import { no, share, yes } from '../library/helpers.ts'

/**
 * What the basics are written with: words for numbers, and a permission put
 * together from its parts, each with the examples that show it. The answers
 * are worked out here from the numbers chosen, never by asking the rules.
 */

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

/** "two", or "14". */
export const inWords = (count: number): string => (Number.isInteger(count) && count >= 0 && count < SMALL.length ? SMALL[count] : String(count))

export const days = (count: number) => quantityInEnglish(count, 'days')
export const months = (count: number) => quantityInEnglish(count, 'months')
export const years = (count: number) => quantityInEnglish(count, 'years')

/** Somebody's words, as a sentence of their own. */
export const sentence = (text: string): string => {
  const trimmed = capitalize(text.trim())
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

/** What somebody does, to go on after "who": "runs the meetings". Letters like "IT" keep their capitals. */
export const clause = (text: string): string => {
  const trimmed = text.trim().replace(/[.!?]+$/, '')
  return /^[A-Z][A-Z]/.test(trimmed) ? trimmed : trimmed.charAt(0).toLocaleLowerCase('en') + trimmed.slice(1)
}

/**
 * Who something is for, to go on after "only if". Asked for as the end of a
 * sentence, "they own a home here", and typed as often as not as a name for
 * them: "homeowners", "Parents of a pupil".
 */
export const oneOf = (text: string): string => {
  const said = clause(text)
  // "The family lives here" is a sentence; "the elderly" are people.
  const sentence = /^(they|their|there|it|its|he|she|somebody|someone)\b|^the\b.*\b(is|are|was|were|has|have|had|lives?|owns?|needs?|rents?|works?|goes|go|can|cannot|does|do)\b/i
  return !said || sentence.test(said) ? said : `they are one of these: ${said}`
}

/** Who somebody is, in the middle of a sentence: "the secretary", "the Council". Only "The", "A" or "An" loses its capital. */
export const phrase = (text: string): string => text.trim().replace(/[.!?]+$/, '').replace(/^(The|A|An)\b/, (word) => word.toLowerCase())

export { capitalize, listInEnglish }

/** Each answer, by its value; `standard` is the one Robert's Rules has. */
export const options = (entries: Record<string, string | [string, string]>, standard?: string): Option[] =>
  Object.entries(entries).map(([value, label]) => ({
    value,
    ...(Array.isArray(label) ? { label: label[0], note: label[1] } : { label }),
    ...(value === standard ? { standard: true as const } : {}),
  }))

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

/** Each month, by what a program calls it. */
export const MONTH_NAMES: Record<string, string> = Object.fromEntries(MONTHS.map((month) => [month.toLowerCase(), month]))

/** A fact a library policy asks about, so a basic asks it in the same words, under the same name. */
export const factIn = (policy: Policy, id: Id): Fact => {
  const fact = policy.kind === 'statement' ? undefined : policy.facts.find((candidate) => candidate.id === id)
  if (!fact) throw new Error(`${policy.id} asks nothing called ${id}`)
  return fact
}

/** The shares of the votes the basics offer, as fractions and as words. A third is said as one, since no percentage is. */
export const SHARES = {
  majority: { numerator: 1, denominator: 2, compare: 'more-than', label: 'More than 50%' },
  'two-thirds': { numerator: 2, denominator: 3, compare: 'at-least', label: 'Two-thirds (about 67%)' },
  'three-quarters': { numerator: 3, denominator: 4, compare: 'at-least', label: '75%' },
} as const
export type ShareName = keyof typeof SHARES

export const shareTest = (fact: Id, name: ShareName, of: Id): Test => {
  const { numerator, denominator, compare } = SHARES[name]
  return share(fact, compare, numerator, denominator, of)
}

/** The fewest votes of so many that are enough. */
export const enough = (name: ShareName, of: number): number => wholeFor(SHARES[name], of)!

type Facts = Record<Id, FactValue>

interface Shown {
  id: Id
  title: string
  facts: Facts
}

/**
 * One requirement, the facts it reads, what meets it, and what shows it: where
 * it alone stands in the way, and more where everything is met (its edge, or
 * its exception).
 */
export interface Part {
  requirement: Requirement
  facts: Fact[]
  met: Facts
  no: Shown[]
  yes?: Shown[]
}

/**
 * A permission from its parts. Its examples start from a situation where
 * every part is met, and change only what each one shows, so each no has
 * exactly one requirement in the way, the one it says.
 */
export const permission = (
  described: Omit<PermissionPolicy, 'kind' | 'facts' | 'requirements' | 'examples'>,
  parts: Part[],
  everything: { id: Id; title: string; facts?: Facts }
): PermissionPolicy => {
  const baseline: Facts = Object.assign({}, ...parts.map(({ met }) => met), everything.facts)
  const facts: Fact[] = []
  for (const fact of parts.flatMap((part) => part.facts)) if (!facts.some(({ id }) => id === fact.id)) facts.push(fact)
  return {
    ...described,
    kind: 'permission',
    facts,
    requirements: parts.map(({ requirement }) => requirement),
    examples: [
      yes(everything.id, everything.title, baseline),
      ...parts.flatMap((part) => [
        ...(part.yes ?? []).map((shown) => yes(shown.id, shown.title, { ...baseline, ...shown.facts })),
        ...part.no.map((shown) => no(shown.id, shown.title, part.requirement.id, { ...baseline, ...shown.facts })),
      ]),
    ],
  }
}

/** A permission that asks nothing of anybody, and is meant to: whoever asks is a member. */
export const always = (described: Omit<PermissionPolicy, 'kind' | 'facts' | 'requirements' | 'examples' | 'always'>): PermissionPolicy => ({
  ...described,
  kind: 'permission',
  always: true,
  facts: [],
  requirements: [],
  examples: [],
})

/** A permission that, as answered, asks nothing of anyone: one that always holds, rather than one with no requirements, which the checks refuse. */
export const orAlways = (policy: PermissionPolicy): PermissionPolicy => {
  if (policy.requirements.length > 0) return policy
  const { kind: _kind, facts: _facts, requirements: _requirements, examples: _examples, ...described } = policy
  return always(described)
}
