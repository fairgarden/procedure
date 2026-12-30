import { hasBoard, hasExecutive } from './bodies.ts'
import { MONTHS, type CommitteeDay, type Handbook, type Id, type MeetingBody, type Month, type Origin, type Policy, type RegularMeeting, type Term } from './model.ts'
import type { Question } from './questions.ts'
import { beforePoint } from './english.ts'
import { HOW_OFTEN, isInASeason, minutesOn, monthsFrom, monthsMetIn, PAIRS, seasonMet, stepOf, USUAL_LENGTH, USUAL_START, WEEKDAYS, WEEKS, whenInEnglish } from './regular-days.ts'
import { monthsDue } from './routines.ts'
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
 * them. A rule in an organization's own words can have those too. A committee
 * says its own, in its record: whoever is on it votes with the members or sits
 * on the board as well, and cannot be at both. Two committees are mostly other
 * people, and so is a parent's meeting to a committee. The executive committee
 * goes by its own policy, and is held to the same as a committee.
 *
 * What is in some months only is on the same day as another only in a month
 * that both are in.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Each standard that says when, and whose meeting it is: the first that a policy fills is the one gone by. */
const SAYS_WHEN = {
  members: ['when-the-members-meet', 'regular-meetings'],
  board: ['when-the-board-meets', 'board-meetings'],
  executive: ['executive-meetings'],
} as const

const chosen = (terms: readonly Term[], id: Id): string | undefined => {
  const term = terms.find((each) => each.id === id)
  return term?.type === 'choice' ? term.value : undefined
}
const timed = (terms: readonly Term[], id: Id): string | undefined => {
  const term = terms.find((each) => each.id === id)
  return term?.type === 'time' ? term.value : undefined
}

/** The months it names, where it is not in all of them. */
const monthsNamed = (terms: readonly Term[]): Month[] | undefined => {
  const term = terms.find((each) => each.id === 'months')
  return term?.type === 'months' ? term.value : undefined
}
/**
 * How often an executive committee meets, where its policy says that as a
 * routine, "every 2 months from April to November", and says it of nothing
 * else. In any other policy a routine is something besides its meetings.
 */
const scheduled = (terms: readonly Term[]) => {
  const [first, ...rest] = terms.flatMap((term) => (term.type === 'schedule' ? [term.value] : []))
  return rest.length === 0 && (first?.unit === 'week' || first?.unit === 'month') ? first : undefined
}
/** Every so many months, as the same word the others have for it. */
const AS_OFTEN: Readonly<Record<number, RegularMeeting['often']>> = { 1: 'monthly', 2: 'every-two-months', 3: 'quarterly', 12: 'yearly' }

const readFrom = (who: RegularMeeting['who'], { id, terms = [] }: Policy): RegularMeeting | undefined => {
  const schedule = who === 'executive' ? scheduled(terms) : undefined
  // With no word for how often, there is no day to go by either. A day in a week of the month is every month, where nothing is said of it.
  const often = chosen(terms, 'often') ?? (schedule?.unit === 'month' ? (AS_OFTEN[schedule.every] ?? '') : 'monthly')
  const [week, day, starts, ends] = [chosen(terms, 'week'), chosen(terms, 'day'), timed(terms, 'starts'), timed(terms, 'ends')]
  if (!week || !day || !Object.hasOwn(WEEKS, week) || !Object.hasOwn(WEEKDAYS, day) || !Object.hasOwn(HOW_OFTEN, often)) return undefined
  const months = monthsNamed(terms) ?? (schedule?.months && monthsDue(schedule))
  return { who, policy: id, often: often as RegularMeeting['often'], week: week as RegularMeeting['week'], day: day as RegularMeeting['day'], ...(starts && ends ? { starts, ends } : {}), ...(months ? { months } : {}) }
}

/** As much of the documents as say when a body of theirs meets. */
export type Bodies = Pick<Handbook, 'organization' | 'committees' | 'policies' | 'origins'>

/** The policy of its own that fills each standard: a parent's that are among them say when the parent meets. */
const filledBy = (handbook: Bodies): Map<string, Policy> => {
  const held = (id: Id) => Object.values(handbook.origins).some(({ kind, holds }) => kind === 'parent' && holds !== undefined && Object.hasOwn(holds, `policies/${id}`))
  return standardsIn({ policies: Object.fromEntries(Object.entries(handbook.policies).filter(([id]) => !held(id))) })
}

const meetingOf = (handbook: Bodies, who: RegularMeeting['who'], filled = filledBy(handbook)): RegularMeeting | undefined => {
  for (const standard of SAYS_WHEN[who]) {
    const found = filled.get(`meetings.fairgarden.org/policies/${standard}`)
    // Where its board alone decides, the board is who meets.
    const read = found && readFrom(handbook.organization.boardRun && who === 'members' ? 'board' : who, found)
    if (read) return read
  }
  return undefined
}

/** The regular meetings of an organization, as its own documents have them. */
export const regularMeetingsOf = (handbook: Handbook): RegularMeeting[] => {
  const filled = filledBy(handbook)
  return (['members', 'board'] as const).flatMap((who) => meetingOf(handbook, who, filled) ?? [])
}

/** That of its members, or of the board, where that alone decides. */
export const meetingOfTheMembers = (handbook: Handbook): RegularMeeting | undefined =>
  regularMeetingsOf(handbook).find(({ who }) => who === 'members' || handbook.organization.boardRun)

/** That of its executive committee, where the documents name a day for it. */
export const executiveMeetingOf = (handbook: Bodies): RegularMeeting | undefined => (hasExecutive(handbook.organization) ? meetingOf(handbook, 'executive') : undefined)

/**
 * The months a body meets in, as far as the documents say: by its regular day;
 * or, of an executive committee that has none, by how often it meets. The
 * policy that apps ask works out the same: see policies/who-meets.rego.
 */
export const monthsMetBy = (handbook: Bodies, body: MeetingBody): readonly Month[] | undefined => {
  const { organization, committees } = handbook
  if (body.startsWith('committee:')) {
    const id = body.slice('committee:'.length)
    const meets = Object.hasOwn(committees, id) ? committees[id].meets : undefined
    return meets && monthsMetIn(meets)
  }
  const filled = filledBy(handbook)
  const day = body === 'executive' ? executiveMeetingOf(handbook) : body === 'board' ? meetingOf(handbook, 'board', filled) : (meetingOf(handbook, 'members', filled) ?? (organization.boardRun ? meetingOf(handbook, 'board', filled) : undefined))
  if (day) return monthsMetIn(day)
  if (body !== 'executive' || !hasExecutive(organization)) return undefined
  const own = filled.get('meetings.fairgarden.org/policies/executive-meetings')?.terms ?? []
  const schedule = scheduled(own)
  if (own.length > 0) return monthsNamed(own) ?? (schedule ? monthsDue(schedule) : chosen(own, 'often') === 'monthly' ? MONTHS : undefined)
  // What the bylaws say of who acts between meetings is of the board, where there is one.
  const between = hasBoard(organization) ? [] : (filled.get('membership.fairgarden.org/policies/board')?.terms ?? [])
  return monthsNamed(between) ?? (chosen(between, 'meets') === 'monthly' ? MONTHS : undefined)
}

/** Those of the organizations it is a part of, with whose they are: see `Origin`. */
export const meetingsAbove = ({ origins }: Pick<Handbook, 'origins'>): { of: Pick<Origin, 'id' | 'name'>; meeting: RegularMeeting }[] =>
  Object.values(origins).flatMap(({ kind, id, name, meetings = [] }) => (kind === 'parent' ? meetings.map((meeting) => ({ of: { id, name }, meeting })) : []))

type Week = RegularMeeting['week']
/** A week of the month and a day of the week: every week where it names none, or two of them. In the months it is in: any, where it says nothing of how often it is. */
interface Day {
  week?: Week | keyof typeof PAIRS
  day: RegularMeeting['day']
  often?: CommitteeDay['often']
  months?: Month[]
}

const ORDER = Object.keys(WEEKS) as Week[]
const PAIRED: Readonly<Record<keyof typeof PAIRS, readonly Week[]>> = { 'first-and-third': ['first', 'third'], 'second-and-fourth': ['second', 'fourth'] }

/** The weeks of a month that has it. The last of one is often its fourth. */
const weeksOf = ({ week }: Day): readonly Week[] => {
  const weeks = week === undefined ? ORDER : week in PAIRED ? PAIRED[week as keyof typeof PAIRS] : [week as Week]
  return weeks.some((each) => each === 'fourth' || each === 'last') ? [...weeks, 'fourth', 'last'] : weeks
}

/** Whether there is a month that both are in: there is, unless one of them names its months, since however often each is, it is in January. */
const inTheSameMonth = (one: Day, other: Day): boolean => {
  if (!one.months && !other.months) return true
  const [these, those] = [one, other].map(({ often = 'monthly', months }) => monthsMetIn({ often, months }))
  return these.some((month) => those.includes(month))
}

/** Whether two regular meetings can fall on the same day. */
export const onTheSameDay = (one: Day, other: Day): boolean => {
  const weeks = weeksOf(other)
  return one.day === other.day && weeksOf(one).some((week) => weeks.includes(week)) && inTheSameMonth(one, other)
}

type Times = Pick<RegularMeeting, 'starts' | 'ends'>

/** Whether one is still going when the other starts, as far as they say. One planned past midnight ends the day after. */
const overlap = (one: Times, other: Times): boolean => {
  if (!one.starts || !one.ends || !other.starts || !other.ends) return true
  const until = ({ starts, ends }: Times) => (ends! > starts! ? ends! : '24:00')
  return one.starts < until(other) && other.starts < until(one)
}

/** Where a regular meeting is said: a policy, or a committee's record. */
export type OurMeeting = RegularMeeting | (CommitteeDay & { committee: Id })

/** Two regular meetings that somebody would have to be at both of. */
export interface Clash {
  ours: OurMeeting
  theirs: RegularMeeting
  /** Whose the other is: an organization it is a part of, or its own. */
  of?: Pick<Origin, 'id' | 'name'>
  /** What the policy or the committee of its own that says so is called, and the other, where that is its own too. */
  title: string
  other?: string
}

/** The executive committee's, by what its policy is called. */
const executiveMeetings = (handbook: Handbook): { name: string; meeting: RegularMeeting }[] => {
  const meeting = executiveMeetingOf(handbook)
  return meeting ? [{ name: handbook.policies[meeting.policy].title, meeting }] : []
}

/** Each committee's regular meeting, by its name: of its own, and not of a parent's. */
const committeeMeetings = ({ committees, origins }: Handbook): { name: string; meeting: CommitteeDay & { committee: Id } }[] =>
  Object.values(committees).flatMap(({ id, name, meets }) =>
    meets && !Object.values(origins).some(({ kind, holds }) => kind === 'parent' && holds !== undefined && Object.hasOwn(holds, `committees/${id}`)) ? [{ name, meeting: { ...meets, committee: id } }] : []
  )

/** Each regular meeting on the same day as one of a parent's, at whatever time; two of its own at the same time; and a committee's, or the executive's, at the time of one of those. */
export const clashesIn = (handbook: Handbook): Clash[] => {
  const own = regularMeetingsOf(handbook)
  const above = meetingsAbove(handbook)
  const called = ({ policy }: RegularMeeting) => handbook.policies[policy].title
  const atTheTimeOf = (ours: Day & Times, among: readonly RegularMeeting[]) => among.filter((other) => onTheSameDay(ours, other) && overlap(ours, other))
  return [
    ...own.flatMap((ours, index): Clash[] => [
      ...above.filter(({ meeting }) => onTheSameDay(ours, meeting)).map(({ of, meeting }) => ({ ours, theirs: meeting, of, title: called(ours) })),
      ...atTheTimeOf(ours, own.slice(0, index)).map((theirs) => ({ ours, theirs, title: called(ours), other: called(theirs) })),
    ]),
    ...[...executiveMeetings(handbook), ...committeeMeetings(handbook)].flatMap(({ name, meeting }) => atTheTimeOf(meeting, own).map((theirs) => ({ ours: meeting, theirs, title: name, other: called(theirs) }))),
  ]
}

const DAYS = Object.keys(WEEKDAYS) as RegularMeeting['day'][]

/** The nearest there is to a day that none of those is on, among some weeks of the month: the same weekday in another week, if one is free. */
const nearest = <W extends Day['week']>(wanted: { week: W; day: Day['day'] }, taken: readonly Day[], weeks: readonly W[]): { week: W; day: Day['day'] } => {
  const free = (day: Day) => !taken.some((other) => onTheSameDay(day, other))
  const from = <T>(list: readonly T[], at: T) => [...list.slice(list.indexOf(at)), ...list.slice(0, list.indexOf(at))]
  for (const day of from(DAYS, wanted.day)) for (const week of from(weeks, wanted.week)) if (free({ week, day })) return { week, day }
  return wanted
}

export const freeDay = (wanted: Pick<RegularMeeting, 'week' | 'day'>, taken: readonly Day[]): Pick<RegularMeeting, 'week' | 'day'> => nearest(wanted, taken, ORDER)

/**
 * The day a committee starts from, once it is said how often it meets: one
 * that neither the members nor the board meet on, after work. As it was
 * before, where it named one: only its week is another, where it has to be.
 */
export const startingDay = (handbook: Handbook, often: CommitteeDay['often'], was?: CommitteeDay): CommitteeDay => {
  const { starts, ends } = was ?? { starts: USUAL_START, ends: minutesOn(USUAL_START, USUAL_LENGTH) }
  const times = { ...(starts ? { starts } : {}), ...(starts && ends ? { ends } : {}) }
  const taken = was ? [] : regularMeetingsOf(handbook)
  const day = was?.day ?? 'monday'
  // The months go from the same one to the same one, for as long as there is a choice of them. Those picked one by one stay.
  const row = was && seasonMet(was)
  const months = was?.often === often ? was.months : !isInASeason(often) ? undefined : row ? monthsFrom(...row, stepOf(often)) : was?.months
  const season = months ? { months } : {}
  const week = was && 'week' in was ? was.week : undefined
  if (often === 'weekly') return { often, day: nearest({ week: undefined, day }, taken, [undefined]).day, ...times, ...season }
  if (often === 'twice-a-month') {
    const pairs = Object.keys(PAIRS) as (keyof typeof PAIRS)[]
    return { often, ...nearest({ week: pairs.find((pair) => pair === week || PAIRED[pair].includes(week as Week)) ?? pairs[0], day }, taken, pairs), ...times, ...season }
  }
  return { often, ...nearest({ week: ORDER.find((each) => each === week) ?? (week ? PAIRED[week as keyof typeof PAIRS][0] : ORDER[0]), day }, taken, ORDER), ...times, ...season }
}

const WHOSE = { members: 'its members meet', board: 'its board meets', executive: 'its executive committee meets' } as const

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
  const asIs = { week: inWeek.value, day: onDay.value } as Pick<RegularMeeting, 'week' | 'day'>
  const start = answered ? asIs : freeDay(asIs, [...above.map(({ meeting }) => meeting), ...besides])
  const taken = above.map(({ of, meeting }) => `At ${of.name}, ${WHOSE[meeting.who]} on ${beforePoint(whenInEnglish(meeting))}.`)
  const note = taken.length > 0 ? [onDay.note, ...taken, 'Keep yours off that day, so nobody has to choose between the two.'].filter(Boolean).join(' ') : onDay.note
  return questions.map((question): Question => (question === inWeek ? { ...inWeek, value: start.week } : question === onDay ? { ...onDay, value: start.day, ...(note ? { note } : {}) } : question))
}
