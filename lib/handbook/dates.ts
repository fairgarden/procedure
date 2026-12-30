import type { Organization } from './model.ts'

/** A moment, for a message to write as the organization's clocks and calendars have it. */
export const localTo = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date) => ({ value, timeZone })

/** The day a moment is on there, as a date field gives one: `2026-12-16`. */
export const dayOf = ({ timeZone = 'UTC' }: Pick<Organization, 'timeZone'>, value: Date): string => {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value)
  const part = (type: string) => parts.find((candidate) => candidate.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** The moment a day begins there. */
export const beginningOf = (organization: Pick<Organization, 'timeZone'>, day: string): Date => {
  const MINUTE = 60_000
  const midnight = Date.parse(`${day}T00:00:00Z`)
  // No calendar is further from this one than that. The clocks can be put back or forward that night, so it is looked for.
  let [before, on] = [midnight - 15 * 60 * MINUTE, midnight + 13 * 60 * MINUTE]
  while (on - before > MINUTE) {
    const between = Math.floor((before + on) / 2 / MINUTE) * MINUTE
    if (dayOf(organization, new Date(between)) >= day) on = between
    else before = between
  }
  return new Date(on)
}

/** The day after another: `2027-01-01` after `2026-12-31`. */
export const dayAfter = (day: string): string => daysAfter(day, 1)

/** The day so many days after another. */
export const daysAfter = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** How many days one is after another: fewer than none, where it is before it. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000))

/** The same day last year, there: the longest ago that something can be so of what is before the members now. */
export const aYearAgo = (organization: Pick<Organization, 'timeZone'>, now = new Date()): string => dayOf(organization, new Date(now.getTime() - 366 * 24 * 60 * 60 * 1000))
