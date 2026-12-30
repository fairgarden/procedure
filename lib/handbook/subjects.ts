import { fiscalYearOf, type FiscalYear } from './budget.ts'
import { MONTHS, type Handbook, type Id, type Month, type Policy } from './model.ts'
import { COLLECTING_DUES, DUES_PAYMENT, ownStandards, REPORT_DATES } from './standards.ts'

/**
 * What the year brings before a meeting that other policies say something of
 * as well: the officers' election, which the bylaws hold in a month; the
 * budget, which is for a fiscal year; the dues, which are paid by one. A line
 * of an agenda says which it is by the standard it is `about`, and its title is
 * for people: "The election of the safety officer" is another election, and
 * nobody could tell from a title for certain.
 *
 * A line is held against the policy that fills the very standard that it is
 * about, and against no other. An election that is about `elections` can be of
 * anybody, as a board's directors, and what the bylaws say of those says
 * nothing of when the officers are elected.
 *
 * What a policy says of one of these is a term of it: a month is one that is
 * called `month` or `months`. Whoever asks for that month asks here, so what a
 * question starts from and what the checks hold the year against are never two
 * (`consistent.ts`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Each of them, by the standards that are about it: what the app writes is about the first, which of the elections is the officers'. */
export const SUBJECTS = {
  election: ['meetings.fairgarden.org/policies/officer-elections', 'meetings.fairgarden.org/policies/elections'],
  nominations: ['meetings.fairgarden.org/policies/nominations'],
  budget: ['finances.fairgarden.org/policies/budget', 'finances.fairgarden.org/policies/budget-preparation'],
  dues: [DUES_PAYMENT, COLLECTING_DUES],
  reports: ['finances.fairgarden.org/policies/reports', 'finances.fairgarden.org/policies/report-checks', REPORT_DATES],
} as const satisfies Record<string, readonly string[]>
export type Subject = keyof typeof SUBJECTS

/** What a line that the app writes says it is about. */
export const standardFor = (subject: Subject): string => SUBJECTS[subject][0]

/**
 * What the questions of *The year* write, by its id there. One that they wrote
 * before a line could say what it is about is known by that, and read as if it
 * said so: see `businessIn`.
 */
export const IN_THE_YEAR: Readonly<Record<Id, Subject>> = { budget: 'budget', money: 'reports', nominations: 'nominations', election: 'election', dues: 'dues' }

const OFFICERS = 'membership.fairgarden.org/policies/officers'

type Known = Pick<Handbook, 'policies'> & Partial<Pick<Handbook, 'origins'>>

/** For how many years an officer serves, where the policy says it as a number: of years, or of whole years' months. */
const yearsOf = ({ terms = [] }: Pick<Policy, 'terms'>): number | undefined => {
  const term = terms.find(({ id }) => id === 'term')
  if (term?.type !== 'number') return undefined
  const { value, unit = 'years' } = term
  const years = /^years?$/i.test(unit) ? value : /^months?$/i.test(unit) ? value / MONTHS.length : 0
  return years >= 1 ? years : undefined
}

const isMonth = (value: unknown): value is Month => MONTHS.includes(value as Month)

/**
 * The months a policy settles for what it is about, in the order of the year:
 * none, where it names none that a program can read. The dues are paid by a
 * yearly schedule as well (`dues-ways.ts`). In a rule on an election, one can
 * be of anything, as when the roll of voters is looked over.
 */
const monthsNamedIn = ({ terms = [] }: Pick<Policy, 'terms'>, standard: string): Month[] => {
  const said = terms.flatMap((term) => {
    if (term.id !== 'month' && term.id !== 'months') return []
    return term.type === 'months' ? term.value : term.type === 'choice' && isMonth(term.value) ? [term.value] : []
  })
  const yearly = isOnDues(standard) ? terms.flatMap((term) => (term.type === 'schedule' && term.value.unit === 'year' ? (term.value.months ?? []) : [])) : []
  const months = said.length > 0 ? said : yearly
  return MONTHS.filter((month) => months.includes(month))
}

const isOnDues = (standard: string): boolean => (SUBJECTS.dues as readonly string[]).includes(standard)

/** What the organization's own policy on one of them says: which that is, and the months it names. */
export interface Said {
  policy: Id
  /** None, where a program can read none in it. */
  months: Month[]
}

/**
 * What it says of one of them, by the standard. The two rules on the dues, on
 * how they are paid and on collecting them, are on the same dues: where only
 * one of them is there, that one is for both.
 */
export const saidOn = (handbook: Known, standard: string): Said | undefined => {
  const filled = ownStandards(handbook)
  const policy = filled.get(standard) ?? (isOnDues(standard) ? SUBJECTS.dues.map((one) => filled.get(one)).find(Boolean) : undefined)
  return policy && { policy: policy.id, months: monthsNamedIn(policy, standard) }
}

/** The month they have it in, where they have it in one: of the elections, the officers'. */
export const monthSaidFor = (handbook: Known, subject: Subject): Month | undefined => {
  const { months = [] } = saidOn(handbook, standardFor(subject)) ?? {}
  return months.length === 1 ? months[0] : undefined
}

/** What the year is held against by its month, each by its standard. */
const BY_THE_MONTH: readonly string[] = [...SUBJECTS.election, ...SUBJECTS.nominations, ...SUBJECTS.dues]

/** Everything that the year is held against, as the checks are told it: see `rules/consistent.rego`. */
export interface HeldAgainst {
  /** What each of them is, for a line of an agenda that is about it. */
  subjects: typeof SUBJECTS
  /** What the policy that fills each of those standards says. */
  said: Record<string, Said>
  /** Whether people are nominated as the usual words have it: at the election, or at the meeting before. */
  usual_nominations: boolean
  /** For how many years an officer serves, where a policy says so as a number. */
  term?: { policy: Id; years?: number }
  /** When the fiscal year starts, and who says so. */
  year?: FiscalYear
}

export const heldAgainst = (handbook: Known): HeldAgainst => {
  const filled = ownStandards(handbook)
  const year = fiscalYearOf(handbook)
  const nominated = filled.get(standardFor('election'))?.terms?.find(({ id }) => id === 'nominated')
  const officers = filled.get(OFFICERS)
  const years = officers && yearsOf(officers)
  return {
    subjects: SUBJECTS,
    said: Object.fromEntries(
      BY_THE_MONTH.flatMap((standard) => {
        const said = saidOn(handbook, standard)
        return said ? [[standard, said]] : []
      })
    ),
    usual_nominations: nominated?.type === 'choice' && ['anyone', 'seconded', 'committee'].includes(nominated.value),
    ...(officers ? { term: { policy: officers.id, ...(years === undefined ? {} : { years }) } } : {}),
    ...(year ? { year } : {}),
  }
}
