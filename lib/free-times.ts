import type { Id } from './handbook/model.ts'

/**
 * When the people who meet are free, as a page has it beside the question of
 * which day they meet on: how many at each time of the week, and never who.
 * Asked for in `when-free.ts`; read by the browser as well, so nothing here is
 * the server's.
 */

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
export type Day = (typeof DAYS)[number]

/** A time it could start at, and how many are free for all of it. */
export interface Slot {
  day: Day
  /** As on a clock there: `18:30`. */
  starts: string
  free: number
}
export interface Suggestion extends Slot {
  ends: string
}

/** What is known of it. Or why nothing is: too few have said, or it would give somebody away, or it could not be asked. How few have said is something about one of them, so not that either. */
export type Free =
  | { of: number; answered: number; slots: Slot[]; suggested: Suggestion[] }
  | { why: 'too-few' | 'too-alike' | 'not-asked' }

/** Between which times of day a meeting is looked for. */
export const EARLIEST = 8
export const LATEST = 22

/** The hours it could start at and still be over in time, the first to the last. */
export const hoursFor = (minutes: number): string[] =>
  Array.from({ length: Math.max(0, Math.floor(LATEST - minutes / 60) - EARLIEST + 1) }, (_, hour) => `${String(EARLIEST + hour).padStart(2, '0')}:00`)

/** How dark a time is, from none who are free to as many as there are at any: four steps, of which the last is the best there is. */
export const shadeOf = (free: number, most: number): 0 | 1 | 2 | 3 | 4 => (free <= 0 || most <= 0 ? 0 : (Math.min(4, Math.ceil((4 * free) / most)) as 1 | 2 | 3 | 4))

/** What a suggestion is posted as, beside the answers it takes the place of. */
export const TAKEN = 'when-free'
export const takenAs = ({ day, starts }: Pick<Slot, 'day' | 'starts'>): string => `${day} ${starts}`

/** The answers a form sent, with a suggestion that was taken in the place of the day and the time: without JavaScript nothing has put them there. */
export const withTaken = (questions: readonly { id: Id; kind: string }[], given: Record<string, unknown>): Record<string, unknown> => {
  const taken = typeof given[TAKEN] === 'string' ? given[TAKEN].split(' ') : []
  const [day, starts] = taken
  const isAsked = (id: Id, kind: string) => questions.some((question) => question.id === id && question.kind === kind)
  return taken.length === 2 && isAsked('day', 'choice') && isAsked('starts', 'time') ? { ...given, day, starts } : given
}
