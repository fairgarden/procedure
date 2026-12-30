import type { Question } from '../basics.ts'
import { meetingOfTheMembers } from '../meeting-days.ts'
import { MONTHS, type Handbook, type Id, type Month, type RegularMeeting, type Said } from '../model.ts'
import { saidFor } from '../questions.ts'
import { minutesFrom, seasonMet, WEEKDAYS, WEEKS } from '../regular-days.ts'

/**
 * The regular day of the members' meeting, as the questions about it have it:
 * read from what there is, so that nobody is asked twice, and never guessed.
 */

const either = (words: readonly string[]): string => words.join('|')
const A_DAY = new RegExp(`^(?:on )?(?:the )?(${either(Object.keys(WEEKS))}) (${either(Object.keys(WEEKDAYS))})(?: (?:of|in) (?:the|each|every) month)?\\.?$`, 'i')
const A_SEASON = new RegExp(`^(?:from )?(${either(MONTHS)}) ?(?:through|until|till|to|–|-) ?(${either(MONTHS)})\\.?$`, 'i')
const ALL_YEAR = /^(?:all year(?: round)?|(?:the )?year[- ]round)?\.?$/i

/** What asks when it is. */
type Asked = Partial<Record<'often' | 'week' | 'day' | 'starts' | 'lasts' | 'year' | 'first-month' | 'last-month', string>>

/** A day somebody typed, "the second Monday of the month". Said any other way, it is asked for again. */
export const typedDay = (words: string): Asked => {
  const [, week, day] = A_DAY.exec(words.trim()) ?? []
  return week && day ? { often: 'monthly', week: week.toLowerCase(), day: day.toLowerCase() } : { week: '', day: '' }
}

/** A season somebody typed, "from March through October"; or nothing at all, where it is all year. */
export const typedSeason = (words: string): Asked => {
  if (ALL_YEAR.test(words.trim())) return { year: 'all' }
  const [, first, last] = A_SEASON.exec(words.trim()) ?? []
  return first && last ? { year: 'some', 'first-month': first.toLowerCase(), 'last-month': last.toLowerCase() } : { year: '' }
}

const asAnswered = ({ often, week, day, starts, ends, months }: RegularMeeting): Asked => {
  const season: readonly [Month, Month] | undefined = seasonMet({ often, months })
  return {
    often,
    week,
    day,
    // Its rule names a day, and no time.
    starts: starts ?? '',
    ...(starts && ends ? { lasts: String(minutesFrom(starts, ends)) } : {}),
    // Months somebody picked one by one are no season.
    ...(!months ? { year: 'all' } : season ? { year: 'some', 'first-month': season[0], 'last-month': season[1] } : { year: '' }),
  }
}

/**
 * When the members meet, as the documents say it by now, in whichever policy
 * does; or else as it was typed, in answers from before it was picked. Empty,
 * where that cannot be read.
 */
export const daySaid = (handbook: Handbook, /** What its answers are kept under. */ saidAs: Id): Said => {
  const meeting = meetingOfTheMembers(handbook)
  if (meeting) return asAnswered(meeting)
  const said = saidFor(handbook, saidAs)
  if (!said || Object.hasOwn(said, 'week')) return {}
  const typed = (id: Id): string => (typeof said[id] === 'string' ? said[id] : '')
  return { ...typedDay(typed('day')), ...typedSeason(typed('season')), starts: '' }
}

/** Those of a season, for what most often has one: nobody who answered before it was asked meets all year by that. */
export const upFront = (questions: readonly Question[]): Question[] => questions.map(({ quiet: _, ...question }) => question as Question)
