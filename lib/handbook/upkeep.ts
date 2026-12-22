import { pathOf } from './files.ts'
import { isFixed } from './repository.ts'
import type { Handbook, Id } from './model.ts'
import { standardsIn } from './standards.ts'

/**
 * Keeping policies up to date. One is only as good as the last time somebody
 * who goes by it read it, so each has when it last changed, and when it was
 * last said to be right as it is; and what nobody has looked at for as long
 * as the group says is worth looking over.
 */

/** A year, unless the group's own policy on it says otherwise. */
export const USUAL_MONTHS = 12

/** How many months a policy can go without being looked over: as its own policy on that says, in months. */
export const monthsBetweenReviews = (handbook: Handbook): number => {
  const policy = standardsIn(handbook).get('procedure.fairgarden.org/policies/policy-review')
  const term = policy && 'terms' in policy ? policy.terms?.find(({ id }) => id === 'review-months') : undefined
  return term?.type === 'number' && term.value > 0 ? term.value : USUAL_MONTHS
}

export type KeptKind = 'policies' | 'procedures'

export interface Upkeep {
  kind: KeptKind
  id: Id
  title: string
  /** When it was last changed, or said to be right as it is: the later of the two. */
  since: Date
}

/** The same day, so many months later; or the last day of that month, where it has no such day. */
export const monthsAfter = (date: Date, months: number): Date => {
  const then = new Date(date)
  then.setUTCDate(1)
  then.setUTCMonth(then.getUTCMonth() + months)
  const last = new Date(Date.UTC(then.getUTCFullYear(), then.getUTCMonth() + 1, 0)).getUTCDate()
  then.setUTCDate(Math.min(date.getUTCDate(), last))
  return then
}

/** Its own policies and procedures nobody has looked at for as long as that, the longest ago first. What a parent keeps is the parent's to look over. */
export const dueIn = (handbook: Handbook, sinceOf: (path: string) => Date | undefined, now: Date): Upkeep[] => {
  const months = monthsBetweenReviews(handbook)
  return (['policies', 'procedures'] as const)
    .flatMap((kind) =>
      Object.values(handbook[kind]).flatMap(({ id, title }): Upkeep[] => {
        const since = isFixed(handbook, { kind, id }) ? undefined : sinceOf(pathOf(kind, id))
        return since && monthsAfter(since, months) <= now ? [{ kind, id, title, since }] : []
      })
    )
    .sort((one, other) => one.since.getTime() - other.since.getTime() || one.title.localeCompare(other.title))
}
