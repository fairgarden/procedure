import { isLater, isSameMeeting, latestFirst, type Meeting } from './decision-spec.ts'
import { serviceBehind } from './people.ts'
import type { TakenBack, VoteBefore, votes } from './schema.ts'

/**
 * The votes on what one saved version of a draft says: one of each meeting,
 * the latest first, and that is the one that counts. They are kept in one row,
 * with that one as the row itself and the others in it, each in the next.
 *
 * Whatever a service tells of them, in whatever order it comes: what there is
 * at the end is the last that was told of each meeting, without those that
 * were none after all. Which meeting it was, and which was the later, is by the
 * id and the start that the service has for it.
 *
 * What an officer writes down by hand is of no meeting that a service knows,
 * so nothing that is told takes its place. Which of the two is the later goes
 * by their days. Where that is one day, nobody but a person can tell, or
 * whether they are one vote: neither counts until an officer has said.
 */

export type RecordedVote = typeof votes.$inferSelect

/** Whether a service of the site told it, from the meeting itself. What is wrong with it is put right there, and told again. */
export const isTold = (vote: Pick<RecordedVote, 'recordedBy'> | undefined): boolean => vote !== undefined && serviceBehind(vote.recordedBy) !== undefined

/** Those of one meeting, of what a service told. */
export const ofMeeting = <One extends { meeting?: Meeting | null }>(all: readonly One[], meeting: Meeting): One[] => all.filter((one) => isSameMeeting(one.meeting, meeting))

/** A row, and each that is kept in it, as if it were one itself. */
export const votesIn = (row: RecordedVote): RecordedVote[] => [row, ...(row.was ? votesIn({ ...row, version: null, meeting: null, after: [], ...row.was, createdAt: new Date(row.was.createdAt) }) : [])]

/** Since when it was, where a service told it. From before those said so, the middle of its day will do. */
const startOf = ({ meeting, heldOn }: RecordedVote): string => meeting?.startedAt ?? `${heldOn}T12:00:00.000Z`

const byText = (one: string, other: string): number => (one < other ? -1 : one > other ? 1 : 0)

/** Whether one that somebody wrote down is of a later day than one that was told, or they said that it came after it. That is of the telling they saw: put right since, it is asked again. */
const isAfter = ({ heldOn, after }: RecordedVote, told: RecordedVote): boolean =>
  heldOn > told.heldOn || (heldOn === told.heldOn && after.some(({ meeting, revision }) => meeting === told.meeting?.id && revision >= (told.revision ?? 0)))

/** The latest first. Those that were told are in the order that they were held, whichever day each says; and what was written down by hand is after the last that it came after. */
const inOrder = (all: readonly RecordedVote[]): RecordedVote[] => {
  const told = all.filter(isTold).toSorted((one, other) => byText(startOf(one), startOf(other)) || byText(one.meeting?.id ?? '', other.meeting?.id ?? ''))
  const written = all.filter((one) => !isTold(one)).map((vote) => ({ vote, at: told.findLastIndex((one) => isAfter(vote, one)) }))
  const between = (index: number) => written.filter(({ at }) => at === index).map(({ vote }) => vote).toSorted((one, other) => byText(one.heldOn, other.heldOn) || one.createdAt.getTime() - other.createdAt.getTime())
  return [...between(-1), ...told.flatMap((one, index) => [one, ...between(index)])].toReversed()
}

/** With one that a service told, instead of what was told of that meeting before. */
export const withTold = (all: readonly RecordedVote[], told: RecordedVote): RecordedVote[] => inOrder([...all.filter((one) => !isTold(one) || !isSameMeeting(one.meeting, told.meeting)), told])

/** With one that somebody wrote down by hand: instead of the last of those, where that is the last there was, or of the same day. */
export const withWritten = (all: readonly RecordedVote[], written: RecordedVote): RecordedVote[] => {
  const before = replacedBy(all, written.heldOn)
  // Put right, it comes after what it came after before; and once more after any that they say it does.
  const after = before?.heldOn === written.heldOn ? before.after.filter(({ meeting }) => !written.after.some((one) => one.meeting === meeting)) : []
  return inOrder([...all.filter((one) => one !== before), { ...written, after: [...after, ...written.after] }])
}

/** The one written down by hand that another, of this day, puts right. */
export const replacedBy = ([last, ...others]: readonly RecordedVote[], heldOn: string): RecordedVote | undefined => (last && !isTold(last) ? last : others.find((one) => !isTold(one) && one.heldOn === heldOn))

/** All of them as the one row they are kept in. Undefined where there is none. */
export const asRow = (all: readonly RecordedVote[]): VoteBefore | undefined =>
  inOrder(all).reduceRight<VoteBefore | undefined>((was, { tenant: _tenant, draft: _draft, commit: _commit, createdAt, ...vote }) => ({ ...vote, agreedOn: null, was: was ?? null, createdAt: createdAt.toISOString() }), undefined)

/** The vote of the same day that somebody wrote down by hand, where the last one was told and nobody has said yet which of the two counts. */
export const besideTold = (vote: RecordedVote | undefined): RecordedVote | undefined => (vote && isTold(vote) ? votesIn(vote).find((one) => !isTold(one) && one.heldOn === vote.heldOn) : undefined)

/** The last day that a service told a vote of: one of an earlier day, written down by hand, would decide nothing. */
export const toldOn = (vote: RecordedVote | undefined): string | undefined => (vote ? votesIn(vote).filter(isTold).map(({ heldOn }) => heldOn).toSorted().at(-1) : undefined)

/** Of the votes of one day that a service told, which telling each was, for whoever says that another came after them. */
export const toldThatDay = (all: readonly RecordedVote[], day: string): RecordedVote['after'] =>
  all.flatMap((one) => (isTold(one) && one.heldOn === day && one.meeting ? [{ meeting: one.meeting.id, revision: one.revision ?? 0 }] : []))

/** Those that a service took back, the latest first. An officer who took out what somebody had written down knows of it. */
const byTheirService = (all: readonly TakenBack[]): TakenBack[] => all.filter(({ by }) => by === undefined || serviceBehind(by) !== undefined).toSorted(latestFirst)

/** Of the votes that were none after all, those that stood on what a version says, and would count now: nothing has been told of that meeting since, and `vote`, the one that does, is of no later one. */
export const takenBackOf = (takenBack: readonly TakenBack[], commit: string | null, vote: RecordedVote | undefined): TakenBack[] => {
  const told = vote ? votesIn(vote).filter(isTold) : []
  // One that was written down of that day since is another, by whoever wrote it.
  const isPast = (one: TakenBack) => vote !== undefined && (isLater(vote, one) || (!isTold(vote) && vote.heldOn === one.heldOn && one.at !== undefined && vote.createdAt.toISOString() > one.at))
  return byTheirService(takenBack).filter((one) => one.commit !== undefined && one.commit === commit && !isPast(one) && !(one.meeting && ofMeeting(told, one.meeting).length > 0))
}

/** And those that whoever writes down a vote of the same day by hand is asked about, whatever the draft said then: until they have said that it is another, which is written down by then. */
export const askedAbout = (takenBack: readonly TakenBack[], vote: RecordedVote | undefined): TakenBack[] => {
  const written = vote ? votesIn(vote).filter((one) => !isTold(one)) : []
  return byTheirService(takenBack).filter((one) => (toldOn(vote) ?? '') <= one.heldOn && !written.some(({ heldOn }) => heldOn === one.heldOn))
}
