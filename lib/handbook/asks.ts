import { fiscalYearBelow } from './budget.ts'
import { digestOf } from './files.ts'
import { regularMeetingsOf } from './meeting-days.ts'
import type { Ask, Handbook, Id, RegularMeeting, ReportDates, YearStart } from './model.ts'
import { reportDatesOf } from './report-dates.ts'

/** What an organization asks of the groups that follow it, where its documents are followed beside theirs and are not in them. It can be nothing: then its documents were read, and say nothing of it. */
export interface Asking {
  id: Id
  name: string
  asks: readonly Ask[]
  /** When it has its regular meetings, to keep clear of. */
  meetings?: readonly RegularMeeting[]
  /** When it wants the reports of those it sponsors. */
  reports?: ReportDates
  /** When its fiscal year starts, where its documents bind them to that. */
  fiscalYear?: YearStart
  /** Its own documents, for whatever it has to start from. */
  handbook: Handbook
}

/** What the documents of one say that it asks. */
export const askingIn = ({ id, name, handbook }: Pick<Asking, 'id' | 'name' | 'handbook'>): Asking => {
  const [reports, fiscalYear] = [reportDatesOf(handbook), fiscalYearBelow(handbook)]
  return { id, name, asks: handbook.checklist?.local ?? [], meetings: regularMeetingsOf(handbook), ...(reports ? { reports } : {}), ...(fiscalYear ? { fiscalYear } : {}), handbook }
}

/**
 * Some documents, with what the organizations they follow ask of a group like
 * this one: to work its checklist out from, and never to be kept. One whose
 * rules were copied in has said so there already, and is left as it is.
 *
 * What is added is not a change to what the repository has: `holds` goes by
 * the entry as it is here, unless it had been changed already.
 */
export const withAsks = (handbook: Handbook, asking: readonly Asking[]): Handbook => {
  const origins = { ...handbook.origins }
  const all = asking.filter(({ asks, meetings = [], reports, fiscalYear }) => asks.length + meetings.length > 0 || reports || fiscalYear)
  for (const { id, name, asks, meetings = [], reports, fiscalYear } of all) {
    const known = Object.hasOwn(origins, id) ? origins[id] : undefined
    origins[id] = {
      ...(known ?? { id, name, kind: 'parent' }),
      ...(known?.asks || asks.length === 0 ? {} : { asks: [...asks] }),
      ...(known?.meetings || meetings.length === 0 ? {} : { meetings: [...meetings] }),
      ...(known?.reports || !reports ? {} : { reports }),
      ...(known?.fiscalYear || !fiscalYear ? {} : { fiscalYear }),
    }
  }
  if (all.length === 0) return handbook
  const { repository } = handbook
  if (!repository) return { ...handbook, origins }
  const holds = { ...repository.holds }
  for (const { id } of all) if (Object.hasOwn(handbook.origins, id) && holds[`origins/${id}`] === digestOf(handbook.origins[id])) holds[`origins/${id}`] = digestOf(origins[id])
  return { ...handbook, origins, repository: { ...repository, holds } }
}
