import { authorityIn } from './authority.ts'
import { meetingBodyExists } from './between-meetings.ts'
import { decidingName } from './bodies.ts'
import { pathOf } from './files.ts'
import { meetingBefore } from './coming-up.ts'
import { listInEnglish, monthName, scheduleInEnglish } from './english.ts'
import { monthsMetBy } from './meeting-days.ts'
import { MONTHS, type AgendaLine, type Handbook, type Id, type MeetingBody, type Month, type Policy, type Schedule } from './model.ts'
import { chapterOf } from './placement.ts'
import { monthsDue, routinesOf, type Routine } from './routines.ts'
import { standardNamed } from './standards.ts'
import { IN_THE_YEAR, standardFor } from './subjects.ts'

/**
 * What the year puts before a meeting by itself. A routine says when something
 * comes round, and its `agenda` what that brings to a meeting: the budget to
 * adopt in March, the treasurer's report each quarter, the officers to elect in
 * October. Whoever keeps an agenda is offered it when its month comes, so
 * nobody has to remember. A routine without one is work that somebody does, and
 * no meeting's business.
 *
 * Work that nobody has been given yet comes before a meeting as well, but only
 * to be sent to a committee: a `task`. Its months are when it is done, so it is
 * wanted at a meeting before them. What the documents have given to a
 * committee already is `standing`, and nobody votes on it again.
 *
 * Two bodies can have the same thing in different months: the members the
 * treasurer's report while they meet, and the executive committee in the
 * winter. Then the routine has a line for each, with `months` of its own, and
 * the other's is `for` the members, who are told of it at their next meeting.
 *
 * Services ask what comes before a meeting by the standard
 * `meetings.fairgarden.org/policies/recurring-business`, which procedure's own
 * policy answers (`policies/recurring-business.rego`) from what each policy's
 * package keeps of this: see `handbookToRego`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** One thing that comes before a meeting, with how often it does. */
export interface Business extends AgendaLine {
  /** The routine it is of. The two ids together name it. */
  routine: Id
  every: Schedule['every']
  unit: Schedule['unit']
  /** Every month it comes up in, or a task is done in. Left out where the documents don't say which. */
  months?: Month[]
  /** Of a task: the documents have given it to that committee already. */
  standing?: true
}

/** The committee the documents have given a routine to: it sees that it is done, or how it is done is its own to say. */
const givenTo = (handbook: Handbook, { by, procedures }: Routine): `committee:${Id}` | undefined => {
  const sees = by && authorityIn(handbook, by)
  if (sees?.startsWith('committee:')) return sees as `committee:${Id}`
  const { committees, pnp } = handbook
  const owners = procedures.flatMap((id) => pnp.chapters.find((chapter) => chapter.id === chapterOf(handbook, id)?.id)?.owner ?? [])
  const owner = owners.find((id) => Object.hasOwn(committees, id))
  return owner === undefined ? undefined : `committee:${owner}`
}

/** The months of a line of a routine's agenda: its own, of those that the routine is in. Nothing, where the documents don't say which. */
const monthsOfLine = (schedule: Schedule, { months }: Pick<AgendaLine, 'months'>): Month[] | undefined => {
  const due = monthsDue(schedule)
  return due && months ? due.filter((month) => months.includes(month)) : (months ?? due)
}

/** The example that writes *The year*: see `library/the-year.ts`. */
const WRITES_THE_YEAR = 'starter:what-the-year-brings'

/**
 * What the lines of a routine are about, where the app wrote them before a line
 * could say so: known by what wrote them, and by the routine's own id, and
 * never by what somebody called one.
 */
const aboutBefore = ({ written }: Pick<Handbook, 'written'>, { policy, id }: Pick<Routine, 'policy' | 'id'>): string | undefined => {
  const subject = Object.hasOwn(IN_THE_YEAR, id) ? IN_THE_YEAR[id] : undefined
  return subject && written?.[pathOf('policies', policy)]?.by === WRITES_THE_YEAR ? standardFor(subject) : undefined
}

/** What a routine brings before a meeting, each with what the rest of the documents make of it. */
export const businessIn = (handbook: Handbook, routine: Routine): Business[] => {
  const { every, unit } = routine.schedule
  const given = givenTo(handbook, routine)
  const before = aboutBefore(handbook, routine)
  return routine.agenda.map(({ motion, to, for: whose, about = before, ...line }): Business => {
    const months = monthsOfLine(routine.schedule, line)
    const all = { routine: routine.id, ...line, ...(about ? { about } : {}), ...(whose && whose !== line.body ? { for: whose } : {}), ...(motion && (line.as === 'motion' || line.as === 'task') ? { motion } : {}), every, unit, ...(months ? { months } : {}) }
    if (line.as !== 'task') return all
    const committee = to ?? given
    // What a committee has on its own agenda for itself was never anybody else's to send there.
    return { ...all, ...(committee ? { to: committee } : {}), ...(committee && (committee === given || committee === line.body) ? { standing: true } : {}) }
  })
}

/** What each policy puts before a meeting, by the policy's id, in the order that it has them. */
export const businessOf = (handbook: Handbook): Map<Id, Business[]> => {
  const found = new Map<Id, Business[]>()
  for (const routine of routinesOf(handbook)) {
    const brought = businessIn(handbook, routine)
    if (brought.length > 0) found.set(routine.policy, [...(found.get(routine.policy) ?? []), ...brought])
  }
  return found
}

/** Whoever brings something, or whom it is for, by name: "the Treasurer", "the Events Committee". */
export const whoBrings = ({ positions, committees }: Pick<Handbook, 'positions' | 'committees'>, who: NonNullable<AgendaLine['from']>): string => {
  const [kind, id] = who.split(':')
  const named = kind === 'position' ? (Object.hasOwn(positions, id) ? positions[id].title : undefined) : Object.hasOwn(committees, id) ? committees[id].name : undefined
  return `the ${named ?? id}`
}

const DONE = { motion: 'voted on by', report: 'a report to', election: 'an election by', nominations: 'nominations by', discussion: 'talked about by' } as const

/** What is done with a line of an agenda, before whom, and who brings it, as after its title: "voted on by the members, brought by the Treasurer". With whom it is for, where another body has it only because they don't meet then. */
export const broughtInEnglish = (handbook: Handbook, { as, body, from, to, standing, for: whose }: Business): string => {
  const who = decidingName(handbook, body)
  const done = as !== 'task' ? `${DONE[as]} ${who}` : standing && to ? `work for ${whoBrings(handbook, to)}` : `work that ${who} can send to ${to ? whoBrings(handbook, to) : 'a committee'}`
  return `${done}${from ? `, brought by ${whoBrings(handbook, from)}` : ''}${whose ? `, for ${decidingName(handbook, whose)}, who don’t meet then` : ''}`
}

/** The months that a line has to itself, where other lines of its routine have the rest: "in January". */
export const itsOwnMonths = ({ schedule }: Pick<Routine, 'schedule'>, { months }: Pick<Business, 'months'>): string | undefined => {
  const all = monthsDue(schedule)
  return months && months.length > 0 && months.length !== all?.length ? `in ${listInEnglish(months.map(monthName), 'and')}` : undefined
}

/** When a line comes up, as after its title: how often its routine does, and only in the months that are its own. */
export const whenInEnglish = (routine: Pick<Routine, 'schedule'>, line: Pick<Business, 'months'>): string => {
  const { schedule } = routine
  const own = itsOwnMonths(routine, line)
  return own === undefined ? scheduleInEnglish(schedule) : schedule.unit === 'year' ? scheduleInEnglish({ ...schedule, months: line.months }) : own
}

/*
 * The year by month.
 */

/** One month of the year a policy sets: what comes round in it, each with what it brings to a meeting. */
export interface MonthOfYear {
  /** Left out of what comes round in every month, and of what doesn't say in which. */
  month?: Month
  every?: 'month' | 'unknown'
  items: { routine: Id; label: string; business: Business[] }[]
}

/** The year as a policy sets it, month by month: nothing, where none of it comes before a meeting. */
export const yearByMonth = (handbook: Handbook, policy: Policy): MonthOfYear[] => {
  const routines = routinesOf({ policies: { [policy.id]: policy }, procedures: handbook.procedures })
  if (!routines.some(({ agenda }) => agenda.length > 0)) return []
  const items = routines.map((routine) => {
    const business = businessIn(handbook, routine)
    // One that names no months itself is in those that its lines do.
    const due = monthsDue(routine.schedule) ?? (business.length > 0 && business.every(({ months }) => months) ? MONTHS.filter((month) => business.some(({ months }) => months!.includes(month))) : undefined)
    return { due, item: { routine: routine.id, label: routine.label, business } }
  })
  const where = (test: (due: readonly Month[] | undefined) => boolean) => items.filter(({ due }) => test(due)).map(({ item }) => item)
  // What each month has of it: a line that another body has in the others is not in this one.
  const inMonth = (month: Month) =>
    where((due) => due !== undefined && due.length < MONTHS.length && due.includes(month)).map((item) => ({ ...item, business: item.business.filter(({ months }) => !months || months.includes(month)) }))
  const all: MonthOfYear[] = [
    { every: 'month', items: where((due) => due?.length === MONTHS.length) },
    ...MONTHS.map((month) => ({ month, items: inMonth(month) })),
    { every: 'unknown', items: where((due) => due === undefined) },
  ]
  return all.filter(({ items: some }) => some.length > 0)
}

/*
 * What is wrong in it. What does not go together with the rest of the
 * documents, as something in a month that nobody meets in, is in
 * `consistent.ts`.
 */

/** The month in which a meeting sends work to a committee that is done in this one: that of the last before it. Nothing, where the documents don't say when they meet, or that is a year before. */
export const sentIn = (handbook: Handbook, { body }: Pick<Business, 'body'>, month: Month | undefined): Month | undefined => {
  const months = month && meetingBodyExists(handbook, body) ? monthsMetBy(handbook, body) : undefined
  return months && meetingBefore(months, month!)
}

/** What is wrong in what a policy puts before a meeting: see `PROBLEMS` in `structure.ts`. */
export interface AgendaProblem {
  policy: Id
  code: 'agenda-about-unknown' | 'agenda-body-unknown' | 'agenda-from-unknown' | 'agenda-to-unknown' | 'agenda-line-twice' | 'agenda-without-month' | 'agenda-month-not-its'
  what: string
}

export const agendaProblems = (handbook: Handbook): AgendaProblem[] => {
  const { positions, committees } = handbook
  const known = (who: string) => Object.hasOwn(who.startsWith('position:') ? positions : committees, who.slice(who.indexOf(':') + 1))
  return routinesOf(handbook).flatMap((routine): AgendaProblem[] => {
    const taken = new Set<Id>()
    const due = monthsDue(routine.schedule)
    return routine.agenda.flatMap(({ id, title, about, body, from, to, months }): AgendaProblem[] => {
      const twice = taken.has(id)
      taken.add(id)
      const codes: AgendaProblem['code'][] = [
        ...(about && !standardNamed(about) ? ['agenda-about-unknown' as const] : []),
        ...(meetingBodyExists(handbook, body) ? [] : ['agenda-body-unknown' as const]),
        ...(from && !known(from) ? ['agenda-from-unknown' as const] : []),
        ...(to && !known(to) ? ['agenda-to-unknown' as const] : []),
        ...(twice ? ['agenda-line-twice' as const] : []),
        ...(due || months ? [] : ['agenda-without-month' as const]),
        ...(due && months?.some((month) => !due.includes(month)) ? ['agenda-month-not-its' as const] : []),
      ]
      return codes.map((code) => ({ policy: routine.policy, code, what: title }))
    })
  })
}
