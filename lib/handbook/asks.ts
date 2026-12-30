import { digestOf } from './files.ts'
import type { Ask, Handbook, Id, RegularMeeting, ReportDates } from './model.ts'

/** What an organization asks of the groups that follow it, where its documents are followed beside theirs and are not in them. */
export interface Asking {
  id: Id
  name: string
  asks: readonly Ask[]
  /** When it has its regular meetings, to keep clear of. */
  meetings?: readonly RegularMeeting[]
  /** When it wants the reports of those it sponsors. */
  reports?: ReportDates
  /** Its own documents, for whatever it has to start from. */
  handbook: Handbook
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
  for (const { id, name, asks, meetings = [], reports } of asking) {
    const known = Object.hasOwn(origins, id) ? origins[id] : undefined
    origins[id] = {
      ...(known ?? { id, name, kind: 'parent' }),
      ...(known?.asks || asks.length === 0 ? {} : { asks: [...asks] }),
      ...(known?.meetings || meetings.length === 0 ? {} : { meetings: [...meetings] }),
      ...(known?.reports || !reports ? {} : { reports }),
    }
  }
  if (asking.length === 0) return handbook
  const { repository } = handbook
  if (!repository) return { ...handbook, origins }
  const holds = { ...repository.holds }
  for (const { id } of asking) if (Object.hasOwn(handbook.origins, id) && holds[`origins/${id}`] === digestOf(handbook.origins[id])) holds[`origins/${id}`] = digestOf(origins[id])
  return { ...handbook, origins, repository: { ...repository, holds } }
}
