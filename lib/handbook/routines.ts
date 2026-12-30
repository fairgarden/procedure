import { saysHowDuesArePaid } from './dues-ways.ts'
import { monthName } from './english.ts'
import { MONTHS, type AgendaLine, type ChoicePolicy, type Handbook, type Id, type Month, type Policy, type Procedure, type Schedule, type Term, type Test } from './model.ts'

/**
 * Routines: what is done again and again, as watering the beds every day from
 * May to October, or sweeping the paths every three days. A policy settles how
 * often, as a schedule among its terms, and who sees that it is done; a
 * procedure, which may be another body's, says how it is done, and names the
 * routine it carries out (`carriesOut`). It has no timing of its own: whoever
 * adopted the policy sets how often, and whoever adopted the procedure, how.
 *
 * A service asks whether a routine is due by the standard
 * `operations.fairgarden.org/policies/routines`: with the routine, the days
 * since it was last done and the month, it is due, not due yet, overdue, or
 * out of season. Who sees that it is done is the authorities standard's to
 * say, with the routine as the task. The app answers it with a policy it works
 * out from the routines (`WHEN_ROUTINES_ARE_DONE`); the policy every service
 * runs, with procedure's own (`policies/routines.rego`), from each
 * organization's schedules.
 *
 * A way to pay the dues is a schedule too, and no routine: see `dues-ways.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type ScheduleTerm = Extract<Term, { type: 'schedule' }>

/** A routine, as the documents set it. */
export interface Routine {
  /** The term's id, which is the routine's: one only, in the whole of the documents. */
  id: Id
  /** What is done: "Watering the beds". */
  label: string
  /** The policy that settles it. */
  policy: Id
  schedule: Schedule
  /** Who sees that it is done, in the policy's words. */
  by?: string
  /** The procedures that carry it out. */
  procedures: Id[]
  /** What it brings before a meeting: see `the-year.ts`. */
  agenda: AgendaLine[]
}

/** What a policy settles that is a routine: not the ways there are to pay the dues, which nobody carries out. */
export const routineTermsOf = (policy: Policy): ScheduleTerm[] => (saysHowDuesArePaid(policy) ? [] : (policy.terms ?? []).filter((term): term is ScheduleTerm => term.type === 'schedule'))

/** Every routine the documents set, in the order of their policies and terms. */
export const routinesOf = (handbook: Pick<Handbook, 'policies' | 'procedures'>): Routine[] =>
  Object.values(handbook.policies).flatMap((policy) =>
    routineTermsOf(policy).map((term): Routine => ({
      id: term.id,
      label: term.label,
      policy: policy.id,
      schedule: term.value,
      ...(term.by ? { by: term.by } : {}),
      procedures: Object.values(handbook.procedures)
        .filter(({ carriesOut }) => carriesOut?.policy === policy.id && carriesOut.term === term.id)
        .map(({ id }) => id),
      agenda: term.agenda ?? [],
    }))
  )

/** How many days a schedule's every is: a month is taken as thirty, a year as 365. */
const DAYS = { day: 1, week: 7, month: 30, year: 365 } as const
export const intervalOf = (schedule: Schedule): number => schedule.every * DAYS[schedule.unit]

/**
 * The months a schedule has something in, from the first of them: each it
 * names, or every so many from the first of those; all of them, where it is
 * every month or more often. Undefined where nothing says which, as of what is
 * done "every year": January would be a guess.
 */
export const monthsDue = ({ every, unit, months }: Schedule): Month[] | undefined => {
  const named = months ?? (unit !== 'year' && (unit !== 'month' || every === 1) ? MONTHS : undefined)
  if (!named || unit !== 'month' || every === 1) return named && [...new Set(named)]
  const first = MONTHS.indexOf(named[0])
  return [...new Set(named)].filter((month) => ((MONTHS.indexOf(month) - first + MONTHS.length) % MONTHS.length) % every === 0)
}

/** The schedule a procedure carries out, where it carries one out that the documents have. */
export const scheduleOf = (handbook: Pick<Handbook, 'policies'>, procedure: Pick<Procedure, 'carriesOut'>): { term: ScheduleTerm; policy: Id } | undefined => {
  const { carriesOut } = procedure
  if (!carriesOut || !Object.hasOwn(handbook.policies, carriesOut.policy)) return undefined
  const term = routineTermsOf(handbook.policies[carriesOut.policy]).find(({ id }) => id === carriesOut.term)
  return term && { term, policy: carriesOut.policy }
}

/** The policy, worked out from the routines, that says whether each is due: see above. */
export const WHEN_ROUTINES_ARE_DONE = 'when-routines-are-done'

const STATUS = [
  { id: 'out-of-season', label: 'out of season' },
  { id: 'overdue', label: 'overdue' },
  { id: 'due', label: 'due today' },
  { id: 'not-yet', label: 'not due yet' },
]

const among = (fact: Id, ids: readonly Id[]): Test => ({ fact, among: [...ids] })

/**
 * Whether each routine is due, by how many days since it was last done and
 * the month: out of season, outside the months it is done in; overdue, past
 * its time; due, on the day; and otherwise not yet. Undefined where there are
 * no routines.
 */
export const routinesPolicy = (handbook: Pick<Handbook, 'policies' | 'procedures'>): ChoicePolicy | undefined => {
  const routines = routinesOf(handbook)
  if (routines.length === 0) return undefined
  const seasonal = routines.filter(({ schedule }) => schedule.months && schedule.months.length < 12)
  // Routines with the same days between them share their cases.
  const byInterval = new Map<number, Id[]>()
  for (const routine of routines) byInterval.set(intervalOf(routine.schedule), [...(byInterval.get(intervalOf(routine.schedule)) ?? []), routine.id])
  const intervals = [...byInterval].sort(([a], [b]) => a - b)
  const [first] = routines
  return {
    id: WHEN_ROUTINES_ARE_DONE,
    title: 'When each routine is done',
    topic: 'spaces',
    kind: 'choice',
    purpose: 'So that whoever keeps the calendar knows what is due, without anyone having to remember.',
    notes: 'This is put together from every routine the policies set, and how often each says it is done.',
    lead: 'A routine is',
    outcomes: STATUS,
    facts: [
      { id: 'routine', type: 'choice', label: 'the routine', choices: routines.map(({ id, label }) => ({ id, label })) },
      { id: 'days-since', type: 'number', label: 'the days since it was last done', unit: 'days' },
      ...(seasonal.length > 0 ? [{ id: 'month', type: 'choice' as const, label: 'the month it is', choices: MONTHS.map((month) => ({ id: month, label: monthName(month) })) }] : []),
    ],
    cases: [
      ...seasonal.map((routine) => ({
        id: `${routine.id}-out-of-season`,
        condition: { match: 'all' as const, tests: [among('routine', [routine.id]), { fact: 'month', among: [...routine.schedule.months!], not: true }] },
        outcome: 'out-of-season',
      })),
      ...intervals.map(([days, ids]) => ({
        id: `overdue-after-${days}`,
        condition: { match: 'all' as const, tests: [among('routine', ids), { fact: 'days-since', compare: 'more-than' as const, to: { number: days } }] },
        outcome: 'overdue',
      })),
      ...intervals.map(([days, ids]) => ({
        id: `due-after-${days}`,
        condition: { match: 'all' as const, tests: [among('routine', ids), { fact: 'days-since', compare: 'at-least' as const, to: { number: days } }] },
        outcome: 'due',
      })),
    ],
    otherwise: 'not-yet',
    examples: [
      { id: 'just-done', title: `${first.label}, just done`, facts: { routine: first.id, 'days-since': 0, ...(seasonal.length > 0 ? { month: first.schedule.months?.[0] ?? 'june' } : {}) }, expect: { outcome: 'not-yet' } },
      { id: 'on-time', title: `${first.label}, on the day`, facts: { routine: first.id, 'days-since': intervalOf(first.schedule), ...(seasonal.length > 0 ? { month: first.schedule.months?.[0] ?? 'june' } : {}) }, expect: { outcome: 'due' } },
      { id: 'late', title: `${first.label}, a day late`, facts: { routine: first.id, 'days-since': intervalOf(first.schedule) + 1, ...(seasonal.length > 0 ? { month: first.schedule.months?.[0] ?? 'june' } : {}) }, expect: { outcome: 'overdue' } },
    ],
  }
}
