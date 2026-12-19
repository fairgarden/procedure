import { boardName, hasBoard, hasExecutive, USUAL_BOARD } from './handbook/bodies.ts'
import type { Handbook, Id } from './handbook/model.ts'

/**
 * The bodies a group of people organizes itself into, which work on drafts and
 * look after parts of the documents:
 *
 * - **The officers**, whom the members elect: a president, a secretary, a
 *   treasurer. They write down how votes went, and put into force what has been
 *   approved.
 * - **The executive committee**: the officers and the positions that sit with
 *   them, the heads of committees most often. It acts between meetings, and looks
 *   after what no committee does. Until there are enough people to need one it
 *   is the officers alone.
 * - **The board**, where an organization has one: its directors, who look after
 *   what no committee does. With an executive committee as well, that is the
 *   board's, and acts for it between its meetings.
 * - **Committees**, in the documents, each with a part of the work to do, and
 *   some with chapters of the P&P to look after besides. Most are the
 *   organization's; a board can have its own.
 * - **Ad hoc groups**, here only: a task force, brought together for one thing
 *   and done when that is; or a working group, which goes on looking after
 *   something, such as a tutorial.
 * - **The membership**: every member.
 *
 * Which positions sit on each is in the documents. Who holds a position is not,
 * here or there: another service says, and `positions.ts` reads it.
 *
 * Each is kept by its name, and for those there are many of, which one.
 */
export type GroupRef = 'officers' | 'board' | 'executive' | 'membership' | `committee:${Id}` | `group:${string}`

export const OFFICERS = 'officers'
export const BOARD = 'board'
export const EXECUTIVE = 'executive'
export const MEMBERSHIP = 'membership'
export const committeeRef = (id: Id): GroupRef => `committee:${id}`
export const adHocRef = (id: string): GroupRef => `group:${id}`

export const AD_HOC_KINDS = ['task_force', 'working_group'] as const
export type AdHocKind = (typeof AD_HOC_KINDS)[number]

const PATTERN = /^(?:officers|board|executive|membership|committee:[a-z][a-z0-9-]{0,59}|group:[a-z0-9][a-z0-9_-]{0,59})$/
export const isGroupRef = (value: unknown): value is GroupRef => typeof value === 'string' && PATTERN.test(value)

const after = (prefix: string) => (ref: string) => (ref.startsWith(prefix) ? ref.slice(prefix.length) : undefined)
export const committeeIn: (ref: string) => Id | undefined = after('committee:')
export const adHocIn: (ref: string) => string | undefined = after('group:')

/** Everything there is to name a group by. */
export interface KnownGroups {
  committees: Handbook['committees']
  adHoc: readonly { id: string; name: string; kind: AdHocKind; endedAt: Date | null }[]
  /** What its board is called, where it has one. */
  board: string | undefined
  /** Whether it has an executive committee, and what it calls it, if it is something else. */
  executive: { name: string | undefined } | undefined
}

export const knownIn = ({ organization, committees }: Pick<Handbook, 'organization' | 'committees'>, adHoc: KnownGroups['adHoc']): KnownGroups => ({
  committees,
  adHoc,
  board: hasBoard(organization) ? boardName(organization) : undefined,
  executive: hasExecutive(organization) ? { name: organization.executive } : undefined,
})

/** What a group goes by: undefined for those the page has words for itself, and for one that is gone. */
export const groupName = (ref: string, { committees, adHoc, board, executive }: KnownGroups): string | undefined => {
  if (ref === BOARD) return board ?? USUAL_BOARD
  if (ref === EXECUTIVE) return executive?.name
  const committee = committeeIn(ref)
  if (committee) return committees[committee]?.name
  return adHoc.find(({ id }) => id === adHocIn(ref))?.name
}
