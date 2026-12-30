import type { Side } from '../handbook/merge.ts'

/**
 * Choosing between what a draft and what is in force both changed: one field
 * for each choice, whose name says every place that goes with it. A place is
 * made of files and ids, neither of which can have a bar in it.
 */

const FIELD = 'settle:'
const AND = '|'

export const settleField = (at: readonly string[]): string => `${FIELD}${at.join(AND)}`

/** Which side each place takes: only those that somebody chose for. */
export const settledIn = (form: Iterable<[string, unknown]>): Record<string, Side> =>
  Object.fromEntries(
    [...form].flatMap(([name, value]) => (name.startsWith(FIELD) && (value === 'mine' || value === 'theirs') ? name.slice(FIELD.length).split(AND).map((at) => [at, value] as const) : []))
  )
