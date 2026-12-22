import type { Organization } from './model.ts'

/** A moment, for a message to write as the organization's clocks and calendars have it. */
export const localTo = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date) => ({ value, timeZone })

/** The day a moment is on there, as a date field gives one: `2026-12-16`. */
export const dayOf = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date): string => {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value)
  const part = (type: string) => parts.find((candidate) => candidate.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** The same day last year, there: the longest ago that something can be so of what is before the members now. */
export const aYearAgo = (organization: Pick<Organization, 'timeZone'>, now = new Date()): string => dayOf(organization, new Date(now.getTime() - 366 * 24 * 60 * 60 * 1000))
