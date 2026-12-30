import { listInEnglish, monthName } from './english.ts'
import { MONTHS, type Handbook, type Id, type Month, type Origin, type ReportDates } from './model.ts'
import { REPORT_DATES, standardsIn } from './standards.ts'

/**
 * When an organization that sponsors others wants their reports, by what its
 * documents settle: a sponsored group's own year starts from those months.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** The dates these documents have for those they sponsor: their own, and not those of an organization they follow, which asks them of nobody but this one. */
export const reportDatesOf = ({ policies, origins }: Pick<Handbook, 'policies' | 'origins'>): ReportDates | undefined => {
  const held = (id: Id) => Object.values(origins).some(({ kind, holds }) => kind === 'parent' && holds !== undefined && Object.hasOwn(holds, `policies/${id}`))
  const terms = standardsIn({ policies: Object.fromEntries(Object.entries(policies).filter(([id]) => !held(id))) }).get(REPORT_DATES)?.terms ?? []
  const [months, due] = ['months', 'due'].map((id) => terms.find((term) => term.id === id))
  if (months?.type !== 'months') return undefined
  // Anything longer than a line of words is more than a day.
  const by = due?.type === 'text' && due.value.length <= 200 ? due.value.replace(/\.$/, '').trim() : ''
  return { months: MONTHS.filter((month) => months.value.includes(month)), ...(by ? { due: by } : {}) }
}

/** What each organization these documents follow asks of them. */
export const reportDatesAbove = ({ origins }: Partial<Pick<Handbook, 'origins'>>): ({ of: Pick<Origin, 'id' | 'name'> } & ReportDates)[] =>
  Object.values(origins ?? {}).flatMap(({ kind, id, name, reports }) => (kind === 'parent' && reports ? [{ of: { id, name }, ...reports }] : []))

const monthsSaid = (months: readonly Month[]): string => (months.length === MONTHS.length ? 'every month' : listInEnglish(months.map(monthName), 'and'))

/** The dates in words, after whose they are: "in February and August, by the last day of the month". */
export const reportDatesInEnglish = ({ months, due }: ReportDates): string => `in ${monthsSaid(months)}${due ? `, by ${due.replace(/^by /i, '')}` : ''}`
