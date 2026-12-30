import { beforePoint, monthName, seasonInEnglish, seasonOf, timeInEnglish } from './english.ts'
import { MONTHS, type CommitteeDay, type Month } from './model.ts'

/**
 * The day something meets on, the same every time: which there are, and the
 * words for each. The members, a board and a committee go by the same ones,
 * and a committee by two more, since it can meet as often as every week.
 *
 * Apart from the templates, since a form in a browser loads it. The CLI does as
 * well, natively, so it keeps to syntax Node can strip.
 */

export const WEEKS = { first: 'first', second: 'second', third: 'third', fourth: 'fourth', last: 'last' } as const
/** Of what meets twice a month. */
export const PAIRS = { 'first-and-third': 'first and third', 'second-and-fourth': 'second and fourth' } as const
export const WEEKDAYS = { monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday' } as const
export const HOW_OFTEN = {
  monthly: 'of every month',
  'every-two-months': 'of every other month, starting in January',
  quarterly: 'of January, April, July, and October',
  yearly: 'of January, once a year',
} as const

/** The same, of what is in some months only, which are said after it. */
export const HOW_OFTEN_IN_SOME = { monthly: 'of every month', 'every-two-months': 'of every other month', quarterly: 'four times a year', yearly: 'once a year' } as const

/** As each is picked: how often, and in which week of the month. */
export const OFTEN_PICKED = { monthly: 'Every month', 'every-two-months': 'Every two months', quarterly: 'Four times a year', yearly: 'Once a year' } as const
export const OFTENER_PICKED = { weekly: 'Every week', 'twice-a-month': 'Twice a month' } as const
export const WEEK_PICKED = { first: 'The first', second: 'The second', third: 'The third', fourth: 'The fourth', last: 'The last' } as const
export const PAIR_PICKED = { 'first-and-third': 'The first and the third', 'second-and-fourth': 'The second and the fourth' } as const

/** After work, and over before anybody's evening is. */
export const USUAL_START = '18:30'
export const USUAL_LENGTH = 60
/** How long a meeting can be planned for, by its minutes. */
export const LENGTHS = { 30: 'Half an hour', 45: '45 minutes', 60: 'An hour', 90: 'An hour and a half', 120: 'Two hours', 180: 'Three hours' } as const

const minuteOf = (time: string): number => {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}
const A_DAY = 24 * 60

/** So many minutes on from a time of day. */
export const minutesOn = (time: string, minutes: number): string => {
  const on = (minuteOf(time) + minutes) % A_DAY
  return [Math.floor(on / 60), on % 60].map((part) => String(part).padStart(2, '0')).join(':')
}

/** How many minutes it is from one time of day to another, which can be the day after. */
export const minutesFrom = (starts: string, ends: string): number => (minuteOf(ends) - minuteOf(starts) + A_DAY) % A_DAY

/** Every month from the first to the last of a season, or every second one. One can go over the winter: from October to March. */
export const monthsFrom = (first: Month, last: Month, step = 1): Month[] => {
  const from = MONTHS.indexOf(first)
  const length = (MONTHS.indexOf(last) - from + MONTHS.length) % MONTHS.length
  return Array.from({ length: Math.floor(length / step) + 1 }, (_, index) => MONTHS[(from + index * step) % MONTHS.length])
}

/** The months in which something is, by how often it is, where it does not say which. */
const BY_ITSELF: Readonly<Record<CommitteeDay['often'], readonly Month[]>> = {
  weekly: MONTHS,
  'twice-a-month': MONTHS,
  monthly: MONTHS,
  'every-two-months': monthsFrom('january', 'november', 2),
  quarterly: monthsFrom('january', 'october', 3),
  yearly: ['january'],
}
/** How many months on the next one is, of what is in some of them: every second one, or every one. */
export const stepOf = (often: CommitteeDay['often']): number => (often === 'every-two-months' ? 2 : 1)
/** What can be from one month to another. Four times a year, or once, is in months of its own: not in every one of a season. */
export const isInASeason = (often: CommitteeDay['often']): boolean => often !== 'quarterly' && often !== 'yearly'
/** The first and the last month a season usually has, where somebody is asked for it: outdoors, from the spring to the fall. */
export const USUAL_SEASON = ['march', 'october'] as const satisfies readonly [Month, Month]
/** The first and the last month of what is in a season, as often as it is. None where the months were picked one by one, by hand. */
export const seasonMet = ({ often, months }: Pick<CommitteeDay, 'often' | 'months'>): readonly [Month, Month] | undefined => (months && isInASeason(often) ? seasonOf(months, stepOf(often), 1) : undefined)
/** The months a body meets in: those that are named, whatever how often means by itself. */
export const monthsMetIn = ({ often, months }: Pick<CommitteeDay, 'often' | 'months'>): readonly Month[] => (months && months.length > 0 ? months : BY_ITSELF[often])

/** "of every month from March to October", "of every other month from March to September", or "of March, June, and September". */
const inSomeMonths = (often: CommitteeDay['often'], months: readonly Month[]): string => {
  if (often === 'yearly' && months.length === 1) return `of ${monthName(months[0])}, once a year`
  for (const every of ['monthly', 'every-two-months'] as const) {
    const { row, words } = seasonInEnglish(months, stepOf(every))
    if (row) return `${HOW_OFTEN_IN_SOME[every]} ${words}`
  }
  return `of ${seasonInEnglish(months).words}`
}

/** "the first Tuesday of every month, from 6:30 p.m. to 7:30 p.m.", or "Wednesday every week from May to October, at 6 p.m.": what goes after "on". */
export const whenInEnglish = (meets: CommitteeDay): string => {
  const { often, day, starts, ends } = meets
  const at = !starts ? '' : ends ? `, from ${timeInEnglish(starts)} to ${timeInEnglish(ends)}` : `, at ${timeInEnglish(starts)}`
  const months = meets.months && new Set(meets.months).size < MONTHS.length ? meets.months : undefined
  if (often === 'weekly') {
    const season = months && seasonInEnglish(months)
    return `${WEEKDAYS[day]} every week${season ? ` ${season.row ? '' : 'in '}${season.words}` : ''}${at}`
  }
  const which = often === 'twice-a-month' ? PAIRS[meets.week] : WEEKS[meets.week]
  // All of them, by name, is every month whatever is said of how often.
  const whole = meets.months && !months ? 'monthly' : often
  return `the ${which} ${WEEKDAYS[day]} ${months ? inSomeMonths(often, months) : HOW_OFTEN[whole === 'twice-a-month' ? 'monthly' : whole]}${at}`
}

/** When a committee meets, in words: whoever joins it knows what they join. */
export const meetsSaid = (meets: CommitteeDay): string => `It meets on ${beforePoint(whenInEnglish(meets))}. Whoever is on it comes to its meetings.`
