import { timeInEnglish } from './english.ts'
import { HOW_OFTEN, WEEKDAYS, WEEKS } from './library/meeting.ts'
import type { Handbook, Id, Origin, Policy, RegularMeeting, Term } from './model.ts'
import type { Question } from './questions.ts'
import { standardsIn } from './standards.ts'

/**
 * When an organization has its regular meetings, and whether two of them are
 * on the same day. Somebody who sits on a group's board, or stands for it at
 * the organization it is a part of, has to be at both: so the day its members
 * meet is not one that its parent's board meets on. The checklist starts from
 * a day that is free, says which are not, and the home page has any that
 * still meet on the same one.
 *
 * It is read from whichever policy fills the standards about it, by the terms
 * it settles: a week of the month and a day, with the times where it says
 * them. A rule in an organization's own words can have those too.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Each standard that says when, and whose meeting it is: the first that a policy fills is the one gone by. */
const SAYS_WHEN = {
  members: ['when-the-members-meet', 'regular-meetings'],
  board: ['when-the-board-meets', 'board-meetings'],
} as const

const chosen = (terms: readonly Term[], id: Id): string | undefined => {
  const term = terms.find((each) => each.id === id)
  return term?.type === 'choice' ? term.value : undefined
}
const timed = (terms: readonly Term[], id: Id): string | undefined => {
  const term = terms.find((each) => each.id === id)
  return term?.type === 'time' ? term.value : undefined
}

const readFrom = (who: RegularMeeting['who'], { id, terms = [] }: Policy): RegularMeeting | undefined => {
  const [often = 'monthly', week, day, starts, ends] = [chosen(terms, 'often'), chosen(terms, 'week'), chosen(terms, 'day'), timed(terms, 'starts'), timed(terms, 'ends')]
  if (!week || !day || !Object.hasOwn(WEEKS, week) || !Object.hasOwn(WEEKDAYS, day) || !Object.hasOwn(HOW_OFTEN, often)) return undefined
  return { who, policy: id, often: often as RegularMeeting['often'], week: week as RegularMeeting['week'], day: day as RegularMeeting['day'], ...(starts && ends ? { starts, ends } : {}) }
}

/** The regular meetings of an organization, as its own documents have them. */
export const regularMeetingsOf = (handbook: Handbook): RegularMeeting[] => {
  // A parent's that are among them are the parent's meetings.
  const held = (id: Id) => Object.values(handbook.origins).some(({ kind, holds }) => kind === 'parent' && holds !== undefined && Object.hasOwn(holds, `policies/${id}`))
  const filled = standardsIn({ policies: Object.fromEntries(Object.entries(handbook.policies).filter(([id]) => !held(id))) })
  return (['members', 'board'] as const).flatMap((who) => {
    for (const standard of SAYS_WHEN[who]) {
      const found = filled.get(`meetings.fairgarden.org/policies/${standard}`)
      // Where its board alone decides, the board is who meets.
      const read = found && readFrom(handbook.organization.boardRun ? 'board' : who, found)
      if (read) return [read]
    }
    return []
  })
}

/** Those of the organizations it is a part of, with whose they are: see `Origin`. */
export const meetingsAbove = ({ origins }: Pick<Handbook, 'origins'>): { of: Pick<Origin, 'id' | 'name'>; meeting: RegularMeeting }[] =>
  Object.values(origins).flatMap(({ kind, id, name, meetings = [] }) => (kind === 'parent' ? meetings.map((meeting) => ({ of: { id, name }, meeting })) : []))

type Day = Pick<RegularMeeting, 'week' | 'day'>

/** Whether two regular meetings can fall on the same day. However often each is, there is a month that has both: every one of them meets in January. And the last of a month is often its fourth. */
export const onTheSameDay = (one: Day, other: Day): boolean =>
  one.day === other.day && (one.week === other.week || (['fourth', 'last'].includes(one.week) && ['fourth', 'last'].includes(other.week)))

/** Whether one is still going when the other starts. One planned past midnight ends the day after. */
const overlap = (one: RegularMeeting, other: RegularMeeting): boolean => {
  if (!one.starts || !one.ends || !other.starts || !other.ends) return true
  const until = ({ starts, ends }: RegularMeeting) => (ends! > starts! ? ends! : '24:00')
  return one.starts < until(other) && other.starts < until(one)
}

/** Two regular meetings that somebody would have to be at both of. */
export interface Clash {
  ours: RegularMeeting
  theirs: RegularMeeting
  /** Whose the other is: an organization it is a part of, or its own. */
  of?: Pick<Origin, 'id' | 'name'>
  /** What the policies of its own that say so are called. */
  title: string
  other?: string
}

/** Each regular meeting on the same day as one of a parent's, at whatever time; and two of its own at the same time. */
export const clashesIn = (handbook: Handbook): Clash[] => {
  const own = regularMeetingsOf(handbook)
  const above = meetingsAbove(handbook)
  const called = ({ policy }: RegularMeeting) => handbook.policies[policy].title
  return own.flatMap((ours, index): Clash[] => [
    ...above.filter(({ meeting }) => onTheSameDay(ours, meeting)).map(({ of, meeting }) => ({ ours, theirs: meeting, of, title: called(ours) })),
    ...own.slice(0, index).filter((other) => onTheSameDay(ours, other) && overlap(ours, other)).map((theirs) => ({ ours, theirs, title: called(ours), other: called(theirs) })),
  ])
}

/** "the first Tuesday of every month, from 6:30 pm to 7:30 pm" */
export const whenInEnglish = ({ week, day, often, starts, ends }: RegularMeeting): string =>
  `the ${WEEKS[week]} ${WEEKDAYS[day]} ${HOW_OFTEN[often]}${starts && ends ? `, from ${timeInEnglish(starts)} to ${timeInEnglish(ends)}` : ''}`

const DAYS = Object.keys(WEEKDAYS) as RegularMeeting['day'][]
const ORDER = Object.keys(WEEKS) as RegularMeeting['week'][]

/** The nearest there is to a day that none of those is on: the same weekday in another week, if one is free. */
export const freeDay = (wanted: Day, taken: readonly Day[]): Day => {
  const free = (day: Day) => !taken.some((other) => onTheSameDay(day, other))
  const from = <T>(list: readonly T[], at: T) => [...list.slice(list.indexOf(at)), ...list.slice(0, list.indexOf(at))]
  for (const day of from(DAYS, wanted.day)) for (const week of from(ORDER, wanted.week)) if (free({ week, day })) return { week, day }
  return wanted
}

const WHOSE = { members: 'its members meet', board: 'its board meets' } as const

/**
 * The questions about when a regular meeting is, starting from a day that no
 * parent's is on, unless they are `answered`, and saying which are taken.
 * `besides` are others of its own to keep clear of. `week` and `day` are what
 * the two are called.
 */
export const keepingClear = (
  handbook: Pick<Handbook, 'origins'>,
  questions: readonly Question[],
  { besides = [], answered = false, week = 'week', day = 'day' }: { besides?: readonly Day[]; answered?: boolean; week?: Id; day?: Id } = {}
): Question[] => {
  const above = meetingsAbove(handbook)
  const asked = (id: Id) => questions.find((question): question is Extract<Question, { kind: 'choice' }> => question.id === id && question.kind === 'choice')
  const [inWeek, onDay] = [asked(week), asked(day)]
  if (!inWeek || !onDay || above.length + besides.length === 0) return [...questions]
  const asIs = { week: inWeek.value, day: onDay.value } as Day
  const start = answered ? asIs : freeDay(asIs, [...above.map(({ meeting }) => meeting), ...besides])
  const taken = above.map(({ of, meeting }) => `At ${of.name}, ${WHOSE[meeting.who]} on ${whenInEnglish(meeting)}.`)
  const note = taken.length > 0 ? [onDay.note, ...taken, 'Keep yours off that day, so nobody has to choose between the two.'].filter(Boolean).join(' ') : onDay.note
  return questions.map((question): Question => (question === inWeek ? { ...inWeek, value: start.week } : question === onDay ? { ...onDay, value: start.day, ...(note ? { note } : {}) } : question))
}
