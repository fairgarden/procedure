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
export interface Seated {
  /** Whoever looks after what no committee does: the executive committee, or the board and any executive committee of its own. */
  lead: ReadonlySet<string>
  /** The board alone, where there is one with anybody on it. */
  board?: ReadonlySet<string>
  seats: ReadonlyMap<Id, ReadonlySet<string>>
}

export interface Roster extends Seated {
  /**
   * The same, with whoever is only on something by a name that is another's by
   * now, or may be by one that is nothing's: see `positions.ts`. Their approval does not count; but where nobody is
   * on it by the name it has now, nobody stands in for them either, or whoever
   * that is could approve what they could not before. It waits for somebody to
   * be. From then on it is as any other: they may be on what has the name for
   * good.
   */
  loosely?: Seated
}

/** No committee's id: a name there can be none of. */
export const LEAD_APPROVES = '(lead)'
/** The board, and nobody who acts for it. */
export const BOARD_APPROVES = '(board)'

type Approving = Id | typeof LEAD_APPROVES | typeof BOARD_APPROVES

export type Need =
  | {
      kind: 'approvals'
      /** The committee that looks after it, whoever leads where none does, or the board for what it adopts itself. */
      from: Approving
      needed: number
      given: string[]
      /** Whose approval counts: those on it but whoever wrote it, or all of them where there is nobody else. */
      by: string[]
      met: boolean
      /** The committees whose approval it is in place of: they referred it there, and the organization has that decide. */
      insteadOf?: Id[]
      /** Nobody but its authors could: theirs counts, until there is somebody else. */
      alone: boolean
      /** Nobody is on it by the name it has now, and too few of those who were by another can approve this: it waits for somebody to be. */
      vacant: boolean
    }
  | { kind: 'no_objections'; by: string[]; met: boolean }
  | { kind: 'notice'; days: number; from: Date | null; until: Date | null; /** Enough of all the members voted for it that it takes none. */ waived: boolean; met: boolean }
  | { kind: 'effective'; on: string; met: boolean }
  | { kind: 'vote'; rule: BylawsChanges; vote: Vote | null; /** The meeting is still to come. */ ahead: boolean; passed: boolean; quorate: boolean; afterNotice: boolean; met: boolean }
  /** A vote of the members for what they adopt, but for the bylaws: by their own rules for deciding at a meeting. */
  | ({ kind: 'members'; vote: Vote | null; /** The meeting is still to come. */ ahead: boolean; /** More of those there were for it than against it, and it would be no nearer had they all been: what is in the way is how many there were, or when it was. */ carried: boolean; met: boolean } & Pick<Decided, 'rules' | 'because' | 'lost' | 'alsoAsk'>)
  /** Another organization's agreement, in writing, by the name the bylaws have for it. */
  | { kind: 'consent'; by: string; on: string | null; met: boolean }

const DAY = 86_400_000

const NOBODY: ReadonlySet<string> = new Set()
/** Whoever is first of them, where anybody is. */
const either = (first: ReadonlySet<string>, second: ReadonlySet<string>) => (first.size > 0 ? first : second)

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
  referred = new Map(),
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
  /** The committee each one has referred it to. */
  referred?: ReadonlyMap<Id, Id>
  /** The day it says it takes effect. */
  effectiveOn?: string | null
  now: Date
}): Need[] => {
  const needs: Need[] = []
  const said = standing(reviews)

  const sitsOn = ({ lead, board, seats }: Seated, from: Approving) => (from === LEAD_APPROVES ? lead : from === BOARD_APPROVES ? board : seats.get(from)) ?? NOBODY
  // A committee, or a board, with nobody on it yet: whoever leads stands in.
  const orLead = (on: (from: Approving) => ReadonlySet<string>, from: Approving) => either(on(from), on(LEAD_APPROVES))
  /** By the name it has now; or, for as long as nobody is, by any it had. */
  const seatedOn = (from: Approving) => either(sitsOn(roster, from), sitsOn(roster.loosely ?? roster, from))
  const asked = (from: Approving) => {
    const eligible = orLead(seatedOn, from)
    return { eligible, others: [...eligible].filter((person) => !authors.has(person)) }
  }
  const approvals = (from: Approving, insteadOf: Id[] = []) => {
    const { eligible, others } = asked(from)
    const alone = others.length === 0
    const those = alone ? [...eligible] : others
    const theirs = orLead((body) => sitsOn(roster, body), from)
    const counting = those.filter((person) => theirs.has(person))
    const given = counting.filter((person) => said.get(person) === 'approve')
    // Never more than there are to ask, or nothing could be adopted.
    const needed = Math.max(1, Math.min(inForce.pnp.changes.approvals, those.length))
    needs.push({ kind: 'approvals', from, needed, given, by: counting, met: given.length >= needed, alone: alone && counting.length > 0, vacant: counting.length < needed, ...(insteadOf.length > 0 ? { insteadOf } : {}) })
  }
  // Referred to another committee, it is that one's to approve, where the rule in force leaves it to them: and once, however many it answers for.
  // Not where nobody is on that one but whoever wrote it: the first committee is asked then, or a change could be approved by its author for having been referred.
  const left = new Map<Id, Id[]>()
  for (const committee of touched.committees) {
    const to = inForce.pnp.changes.referredDecide ? referred.get(committee) : undefined
    const by = to !== undefined && Object.hasOwn(inForce.committees, to) && asked(to).others.length > 0 ? to : committee
    left.set(by, [...(left.get(by) ?? []), ...(by === committee ? [] : [committee])])
  }
  for (const [committee, insteadOf] of left) approvals(committee, insteadOf)
  if (touched.lead) approvals(LEAD_APPROVES)
  if (touched.board) approvals(BOARD_APPROVES)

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
    const ahead = Boolean(vote && vote.heldOn > day(now))
    const passed = Boolean(vote && (waived || carries(vote, rule.votes)))
    const quorate = Boolean(vote && isQuorate(vote, rule.quorum))
    needs.push({ kind: 'vote', rule, vote: vote ?? null, ahead, passed, quorate, afterNotice, met: passed && quorate && afterNotice })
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
    // What was not told in time, or how few were there, would be in the way of it if every one of them had been for it.
    const wanting = (counted: Vote) => decidedBy(inForce, counted, { again, told: true }).because
    const carried = Boolean(vote && vote.inFavor > vote.against && wanting(vote).every((reason) => wanting({ ...vote, inFavor: vote.inFavor + vote.against + vote.abstained, against: 0, abstained: 0 }).includes(reason)))
    // One vote is of all that a draft has. Where it changes the bylaws too, and nothing else says what a vote takes, that is said already.
    if (!touched.bylaws || rules.length > 0) needs.push({ kind: 'members', vote: vote ?? null, ahead, carried, rules, because, lost, alsoAsk, met: passed && !ahead })
  }

  // Somebody entitled to approve asked for changes and has not taken it back.
  const entitled = new Set([...roster.lead, ...[...roster.seats.values()].flatMap((seated) => [...seated])])
  const by = [...said].filter(([person, verdict]) => verdict === 'changes' && entitled.has(person)).map(([person]) => person)
  if (by.length > 0) needs.push({ kind: 'no_objections', by, met: false })

  // A thing can be agreed to now and count from later: "after the annual meeting".
  if (effectiveOn) needs.push({ kind: 'effective', on: effectiveOn, met: dayOf(inForce.organization, now) >= effectiveOn })

  return needs
}
