import { dayOf } from './dates.ts'
import { decidedBy, rulesForDeciding, type Decided } from './deciding.ts'
import type { BylawsChanges, Handbook, Id } from './model.ts'
import type { Touched } from './changes.ts'

/**
 * What it takes to adopt a draft, and how far along it is. Worked out from
 * the rules in force, never the ones it proposes: a draft that would make the
 * bylaws easier to change is held to how hard it is now.
 */

export interface Reviewed {
  person: string
  verdict: 'approve' | 'changes' | 'comment'
  at: Date
}

export interface Vote {
  heldOn: string
  inFavor: number
  against: number
  abstained: number
  entitled: number
  /** The day another organization agreed to it, where that is asked. */
  agreedOn?: string | null
}

/** Who is on what, now. */
export interface Roster {
  /** Whoever looks after what no committee does: the executive committee, or the board and any executive committee of its own. */
  lead: ReadonlySet<string>
  seats: ReadonlyMap<Id, ReadonlySet<string>>
}

/** No committee's id: a name there can be none of. */
export const LEAD_APPROVES = '(lead)'

export type Need =
  | {
      kind: 'approvals'
      /** The committee that looks after it, or whoever leads where none does. */
      from: Id | typeof LEAD_APPROVES
      needed: number
      given: string[]
      met: boolean
      /** Nobody but its authors could: theirs counts, until there is somebody else. */
      alone: boolean
    }
  | { kind: 'no_objections'; by: string[]; met: boolean }
  | { kind: 'notice'; days: number; from: Date | null; until: Date | null; /** Enough of all the members voted for it that it takes none. */ waived: boolean; met: boolean }
  | { kind: 'effective'; on: string; met: boolean }
  | { kind: 'vote'; rule: BylawsChanges; vote: Vote | null; passed: boolean; quorate: boolean; afterNotice: boolean; met: boolean }
  /** A vote of the members for what they adopt, but for the bylaws: by their own rules for deciding at a meeting. */
  | ({ kind: 'members'; vote: Vote | null; /** The meeting is still to come. */ ahead: boolean; met: boolean } & Pick<Decided, 'rules' | 'because' | 'lost' | 'alsoAsk'>)
  /** Another organization's agreement, in writing, by the name the bylaws have for it. */
  | { kind: 'consent'; by: string; on: string | null; met: boolean }

const DAY = 86_400_000

/** Each person's last word: a comment leaves an approval standing. */
const standing = (reviews: Reviewed[]): Map<string, 'approve' | 'changes'> => {
  const latest = new Map<string, 'approve' | 'changes'>()
  for (const { person, verdict } of [...reviews].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (verdict !== 'comment') latest.set(person, verdict)
  }
  return latest
}

/**
 * Whole numbers on both sides: two thirds of 9 is 6, with nothing lost on the
 * way. Of the votes cast, or where the bylaws say so, of everybody who took
 * part, so that somebody who abstains counts as much as somebody against.
 */
export const carries = ({ inFavor, against, abstained }: Vote, { numerator, denominator, atLeast, of }: BylawsChanges['votes']): boolean => {
  const counted = inFavor + against + (of === 'present' ? abstained : 0)
  if (inFavor + against === 0) return false
  const [got, asked] = [inFavor * denominator, counted * numerator]
  return atLeast ? got >= asked : got > asked
}

export const isQuorate = (vote: Vote, quorum: BylawsChanges['quorum']): boolean =>
  !quorum || (vote.inFavor + vote.against + vote.abstained) * quorum.denominator >= vote.entitled * quorum.numerator

/** More than the share of everyone who could have voted that does without notice, where the bylaws have one. */
export const doesWithoutNotice = ({ inFavor, entitled }: Vote, { withoutNotice }: BylawsChanges): boolean =>
  withoutNotice !== undefined && inFavor * withoutNotice.denominator > entitled * withoutNotice.numerator

export const needsOf = ({
  inForce,
  touched,
  authors,
  roster,
  reviews,
  vote,
  noticeFrom,
  effectiveOn,
  now,
}: {
  inForce: Handbook
  touched: Touched
  /** Who wrote it: their own approval is not one. */
  authors: ReadonlySet<string>
  roster: Roster
  /** Of the version that would be adopted, and no earlier one. */
  reviews: Reviewed[]
  vote: Vote | undefined
  /** When that version was put in front of people. */
  noticeFrom: Date | null
  /** The day it says it takes effect. */
  effectiveOn?: string | null
  now: Date
}): Need[] => {
  const needs: Need[] = []
  const said = standing(reviews)

  const approvals = (from: Id | typeof LEAD_APPROVES) => {
    const seated = from === LEAD_APPROVES ? roster.lead : (roster.seats.get(from) ?? new Set<string>())
    // A committee with nobody on it yet: whoever leads stands in.
    const eligible = seated.size > 0 ? seated : roster.lead
    const others = [...eligible].filter((person) => !authors.has(person))
    const alone = others.length === 0
    const counting = alone ? [...eligible] : others
    const given = counting.filter((person) => said.get(person) === 'approve')
    // Never more than there are to ask, or nothing could be adopted.
    const needed = Math.max(1, Math.min(inForce.pnp.changes.approvals, counting.length))
    needs.push({ kind: 'approvals', from, needed, given, met: given.length >= needed, alone })
  }
  for (const committee of touched.committees) approvals(committee)
  if (touched.lead) approvals(LEAD_APPROVES)

  if (touched.bylaws) {
    const rule = inForce.bylaws.changes
    const until = noticeFrom && new Date(noticeFrom.getTime() + rule.noticeDays * DAY)
    const waived = Boolean(vote && doesWithoutNotice(vote, rule))
    if (rule.noticeDays > 0) {
      needs.push({ kind: 'notice', days: rule.noticeDays, from: noticeFrom, until, waived, met: waived || (until !== null && now >= until) })
    }
    // By the organization's own calendar, which is what its meetings are on; and a vote that is still to come is none.
    const day = (at: Date) => dayOf(inForce.organization, at)
    const afterNotice = Boolean(vote && vote.heldOn <= day(now) && (waived ? noticeFrom : until && vote.heldOn >= day(until)))
    const passed = Boolean(vote && (waived || carries(vote, rule.votes)))
    const quorate = Boolean(vote && isQuorate(vote, rule.quorum))
    needs.push({ kind: 'vote', rule, vote: vote ?? null, passed, quorate, afterNotice, met: passed && quorate && afterNotice })
    // Not one to come: a day that is still ahead is a slip of somebody's pen.
    if (rule.consent) needs.push({ kind: 'consent', by: rule.consent, on: vote?.agreedOn ?? null, met: Boolean(vote?.agreedOn && vote.agreedOn <= day(now)) })
  }

  if (touched.members) {
    const again = touched.members === 'change'
    const day = (at: Date) => dayOf(inForce.organization, at)
    const ahead = Boolean(vote && vote.heldOn > day(now))
    const { passed, rules, because, lost, alsoAsk } = vote
      ? decidedBy(inForce, vote, { again, told: Boolean(noticeFrom && vote.heldOn > day(noticeFrom)) })
      : { passed: false, rules: rulesForDeciding(inForce, { again }).map(({ id }) => id), because: [], lost: false, alsoAsk: [] }
    // One vote is of all that a draft has. Where it changes the bylaws too, and nothing else says what a vote takes, that is said already.
    if (!touched.bylaws || rules.length > 0) needs.push({ kind: 'members', vote: vote ?? null, ahead, rules, because, lost, alsoAsk, met: passed && !ahead })
  }

  // Somebody entitled to approve asked for changes and has not taken it back.
  const entitled = new Set([...roster.lead, ...[...roster.seats.values()].flatMap((seated) => [...seated])])
  const by = [...said].filter(([person, verdict]) => verdict === 'changes' && entitled.has(person)).map(([person]) => person)
  if (by.length > 0) needs.push({ kind: 'no_objections', by, met: false })

  // A thing can be agreed to now and count from later: "after the annual meeting".
  if (effectiveOn) needs.push({ kind: 'effective', on: effectiveOn, met: dayOf(inForce.organization, now) >= effectiveOn })

  return needs
}
