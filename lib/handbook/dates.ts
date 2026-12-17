import type { Organization } from './model.ts'

/** A moment, for a message to write as the organization's clocks and calendars have it. */
export const localTo = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date) => ({ value, timeZone })

/** The day a moment is on there, as a date field gives one: `2026-12-16`. */
export const dayOf = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date): string => {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value)
  const part = (type: string) => parts.find((candidate) => candidate.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
