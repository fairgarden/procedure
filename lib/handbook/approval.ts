import type { Against } from './against.ts'
import type { Correcting } from './correcting.ts'
import { canChangeAtMeeting } from './amending.ts'
import { areFirst, besideTheNumbers, heldToByBylaws, noticeAsked } from './by-the-numbers.ts'
import { dayOf, daysAfter, daysBetween } from './dates.ts'
import { couldBe, decidedByBody, decidedOn, heldTo, heldToRule, rulesForDeciding, turnOnNotice, type Decided, type Matter, type Unmet } from './deciding.ts'
import type { BylawsChanges, Handbook, Id, PermissionPolicy } from './model.ts'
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
  /** How many were there, where nobody counted and the chair announced that it carried: there are no votes for or against it to go by then. See `couldBe`. */
  present?: number | null
  /** Nobody objected, so that everybody who was there counts as for it, and nobody else. */
  consent?: boolean | null
  /** The day everybody who votes was sent what they were to vote on, before the draft of it was there: for what the members adopt, and never for the bylaws. */
  noticedOn?: string | null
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
  /** What a meeting decided goes against a document in force: the one or the other is changed first. See `against.ts`. */
  | { kind: 'settled'; against: readonly Against[]; met: false }
  | { kind: 'notice'; days: number; from: Date | null; until: Date | null; /** They are being told, and it begins once they have been. */ onItsWay: boolean; /** They could not be, from here. */ couldNot: boolean; /** How many of them get theirs in a letter that is still to be mailed: it waits for those. */ letters: number; /** Enough of all the members voted for it that it takes none. */ waived: boolean; met: boolean }
  | { kind: 'effective'; on: string; met: boolean }
  | (OnTheBylaws & { kind: 'vote'; rule: BylawsChanges; /** They are the first, so nobody has decided what they take: more for them than against. */ first: boolean; vote: Vote | null; /** The meeting is still to come. */ ahead: boolean; /** Enough of those there were for it, as far as that is of how they voted. */ passed: boolean; /** Too few of those who were there were for it, however else it went. */ lost: boolean; /** Nobody counted, and what it takes is for a count to show. */ uncounted: boolean; quorate: boolean; afterNotice: boolean; /** It has all that the numbers ask, so whatever is in the way is said in words. */ byTheNumbers: boolean; /** Another of the same day is written down, and nobody has said which of the two counts. */ unsettled: boolean; met: boolean })
  /** A vote of the members for what they adopt, but for the bylaws: by their own rules for deciding at a meeting. */
  | ({ kind: 'members'; vote: Vote | null; /** The meeting is still to come. */ ahead: boolean; /** More of those there were for it than against it, and it would be no nearer had they all been: what is in the way is how many there were, or when it was. */ carried: boolean; /** Nobody counted, and what it takes is for a count to show. */ uncounted: boolean; /** Another of the same day is written down, and nobody has said which of the two counts. */ unsettled: boolean; met: boolean } & Pick<Decided, 'rules' | 'because' | 'lost' | 'alsoAsk'>)
  /** What a meeting decided is put right with its minutes, and rests on the vote on those: see `correcting.ts`. */
  | ({ kind: 'corrected'; /** The meeting is still to come. */ ahead: boolean; /** Enough were for it. */ passed: boolean; /** Nobody counted, and what it takes is for a count to show. */ uncounted: boolean; /** What was in the way, in the words of the rules it was held to. */ because: string[]; /** The rules that ask something the count does not say. */ alsoAsk: Id[]; met: boolean } & Pick<Correcting, 'body' | 'heldOn' | 'vote' | 'same' | 'beyond'>)
  /** Another organization's agreement, in writing, by the name the bylaws have for it. */
  | { kind: 'consent'; by: string; on: string | null; met: boolean }

/** What the documents say in words of changing the bylaws, beside the numbers that are kept with them: see `besideTheNumbers`. */
interface OnTheBylaws extends Unmet {
  /** The policy that says it, where one says more than the numbers do. */
  by?: { id: Id; title: string }
}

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
export const doesWithoutNotice = ({ inFavor, entitled }: Vote, { withoutNotice, noticeDays }: BylawsChanges): boolean =>
  withoutNotice !== undefined && noticeDays > 0 && inFavor * withoutNotice.denominator > entitled * withoutNotice.numerator

/**
 * Whether what a vote takes counts from when the members were told, and not
 * from when a draft was put in review. Where neither the numbers of the bylaws
 * nor any rule that such a vote is held to asks for a notice, it does not:
 * telling them is news then, and nothing waits for it.
 */
export const countsFromTelling = (inForce: Handbook, { bylaws, members }: Pick<Touched, 'bylaws' | 'members'>): boolean => {
  const words = bylaws ? besideTheNumbers(inForce) : undefined
  return (bylaws && noticeAsked(inForce) > 0) || turnOnNotice(inForce, [...(words ? [words] : []), ...(members ? rulesForDeciding(inForce, { again: members === 'change' }) : [])])
}

/** Whether a body's vote is as good as an approval of these: it is their own, or they answer to it. */
const speaksFor = (body: Correcting['body'], from: Approving): boolean =>
  body === 'membership' || body === 'board' || (body === 'executive' ? from !== BOARD_APPROVES : body === `committee:${from}`)

/** Which chapters of what a change touches each of these looks after, by their titles: why it is asked, whoever decided on it. Not those that the members adopt, which nobody approves for them. */
export const lookedAfter = ({ pnp }: Handbook, { chapters }: Touched): Map<Approving, string[]> => {
  const theirs = new Map<Approving, string[]>()
  for (const { id, title, owner, adoptedBy } of pnp.chapters) {
    if (!chapters.includes(id) || adoptedBy === 'membership' || !title.trim()) continue
    const by = adoptedBy === 'board' ? BOARD_APPROVES : (owner ?? LEAD_APPROVES)
    theirs.set(by, [...(theirs.get(by) ?? []), title])
  }
  return theirs
}

/** Whether the minutes were put right by as much as the change itself took: as many there, and as many for it. */
const wasEnough = ({ body, adopted, vote, took }: Correcting): Pick<Decided, 'passed' | 'because' | 'alsoAsk'> & { uncounted: boolean } => {
  if (!adopted) return { passed: false, uncounted: false, because: [], alsoAsk: [] }
  const { passed, uncounted, because, alsoAsk } = body === 'membership' ? decidedOn(took.documents, vote, took) : decidedByBody(took.documents, body, vote)
  return { passed, uncounted, because, alsoAsk }
}

/** What it takes to put minutes right: enough of them, at a meeting that has been, for what was approved there and nothing more. */
export const correctedNeed = (correction: Correcting, { organization }: Pick<Handbook, 'organization'>, now: Date): Extract<Need, { kind: 'corrected' }> => {
  const { body, heldOn, vote, same, beyond } = correction
  const [ahead, enough] = [heldOn > dayOf(organization, now), wasEnough(correction)]
  return { kind: 'corrected', body, heldOn, vote, same, beyond, ahead, ...enough, met: enough.passed && !ahead && same && beyond.length === 0 }
}

/**
 * What the documents’ own words make of a vote on the bylaws. They are told
 * what is known here: the count, how many days everybody had the words, and
 * that they voted on those, where nobody can change them at the meeting. What
 * else they ask is still to be told, and holds nothing up.
 */
const byTheirWords = (inForce: Handbook, rule: PermissionPolicy, vote: Vote, noticedOn: string | undefined): ReturnType<typeof heldToRule> => {
  const { heldOn, agreedOn } = vote
  return heldToRule(inForce, rule, vote, {
    told: noticedOn !== undefined && noticedOn < heldOn,
    ...(noticedOn === undefined ? {} : { 'change-notice': daysBetween(noticedOn, heldOn) }),
    ...(canChangeAtMeeting(inForce) ? {} : { 'voted-as-sent': true }),
    ...(agreedOn ? { 'other-organization-agreed': true } : {}),
  })
}

/** What it takes, and whatever a vote came to that nobody has to hold for it: see `whatItTakes`. */
export interface Takes {
  needs: Need[]
  held: Held
  /** A vote of the members that adopts nothing, on what it takes no vote for: what that lacked, for whoever reads it. It takes what it did before. */
  voted?: MembersNeed
}

/**
 * What a vote of the members on it is held to, and from when: what a service
 * that holds the meeting has to know before anybody votes. It is what the needs
 * are worked out from, so that the two can never say different things.
 */
export interface Held {
  heldTo: Matter[]
  /** The day everybody who votes got these words in front of them, on the organization's own calendar. They knew of it where the vote is on a later day. */
  noticedOn?: string
  /** The first day that a vote on them counts, where the bylaws ask a notice. Where it is the same day as `noticedOn`, they ask none. Before the first bylaws both can be tomorrow there, where nobody has said what time zone it is in: a vote that evening counts too. */
  voteFrom?: string
}

type MembersNeed = Extract<Need, { kind: 'members' }>

/** What the members decided on a day of its own, of a draft that has all of that and changes more with it: how they voted, and what is left without it. */
export interface Adopted {
  vote: Vote
  /** It went back on what they had decided before. */
  again: boolean
  beside: Touched
}

/** A vote of the members on something, held to their own rules for deciding at a meeting: `again` where it goes back on what they decided before. */
const votedOn = (inForce: Handbook, vote: Vote | undefined, { again, unsettled, noticeFrom, now }: { again: boolean; unsettled: boolean; noticeFrom: Date | null; now: Date }): MembersNeed => {
  const day = (at: Date) => dayOf(inForce.organization, at)
  const ahead = Boolean(vote && vote.heldOn > day(now))
  const told = vote && Boolean((noticeFrom && vote.heldOn > day(noticeFrom)) || (vote.noticedOn && vote.noticedOn < vote.heldOn))
  const { passed, uncounted, rules, because, lost, alsoAsk } = vote
    ? decidedOn(inForce, vote, { again, told: told === true })
    : { passed: false, uncounted: false, rules: rulesForDeciding(inForce, { again }).map(({ id }) => id), because: [], lost: false, alsoAsk: [] }
  // What was not told in time, or how few were there, would be in the way of it if every one of them had been for it.
  const wanting = (counted: Vote) => decidedOn(inForce, counted, { again, told: true }).because
  const announced = vote?.present !== undefined && vote.present !== null
  const carried = Boolean(announced ? vote.present! > 0 : vote && vote.inFavor > vote.against && wanting(vote).every((reason) => wanting({ ...vote, inFavor: vote.inFavor + vote.against + vote.abstained, against: 0, abstained: 0 }).includes(reason)))
  return { kind: 'members', vote: vote ?? null, ahead, carried, uncounted, rules, because, lost, alsoAsk, unsettled, met: passed && !ahead && !unsettled }
}

/** Whether the members have adopted what they voted on, but for the bylaws, which ask more of a vote. */
export const adoptedBy = (inForce: Handbook, vote: Vote, how: { again: boolean; noticeFrom: Date | null; now: Date }): boolean => votedOn(inForce, vote, { ...how, unsettled: false }).met

/** Of what the members have adopted, nothing is left to a committee or to whoever leads. */
const THEIRS: Pick<Touched, 'committees' | 'lead'> = { committees: [], lead: false }

export const needsOf = (asked: Parameters<typeof whatItTakes>[0]): Need[] => whatItTakes(asked).needs

/**
 * What it takes to adopt something. What the members have adopted at a meeting
 * takes nobody else’s approval, neither a committee’s nor that of whoever
 * leads, whoever looks after it: an approval is what a draft takes without
 * that, or before it. So it is only for what they voted on. Whatever else is
 * in the draft takes what it does by itself: a committee's approval, and
 * another vote of the members only where that is theirs as well. So does all
 * of it where that vote does not count.
 */
export const whatItTakes = ({
  inForce,
  touched,
  authors,
  roster,
  reviews,
  vote,
  unsettled = false,
  adopted,
  noticeFrom,
  onItsWay = false,
  couldNot = false,
  letters = 0,
  referred = new Map(),
  effectiveOn,
  against = [],
  corrections = [],
  agreed = false,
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
  /** Another vote of the same day is written down, and nobody has said yet which of the two it is. */
  unsettled?: boolean
  /** What the members decided, where the draft has that and more besides, so that `vote` is not of that. */
  adopted?: Adopted
  /** When that version was put in front of people. */
  noticeFrom: Date | null
  /** They have yet to be told of it, and are being told. */
  onItsWay?: boolean
  /** And that has come to nothing: somebody has to tell them in another way. */
  couldNot?: boolean
  /** Or waits for so many letters that nobody has mailed yet. */
  letters?: number
  /** The committee each one has referred it to. */
  referred?: ReadonlyMap<Id, Id>
  /** The day it says it takes effect. */
  effectiveOn?: string | null
  /** What it carries out that a meeting decided goes against. */
  against?: readonly Against[]
  /** What it puts right that a meeting decided, with the minutes of it. */
  corrections?: readonly Correcting[]
  /** Everybody has agreed to it, and it is on its way. That stands by what it was held to then: nothing the words of the bylaws say is asked of it anew. */
  agreed?: boolean
  now: Date
}): Takes => {
  const needs: Need[] = against.length > 0 ? [{ kind: 'settled', against, met: false }] : []
  for (const correction of corrections) needs.push(correctedNeed(correction, inForce, now))
  // It is within what they agreed to already, so whoever decided that is not asked again, nor anybody who answers to them.
  const isTheirs = (is: (body: Correcting['body']) => boolean) => corrections.length > 0 && corrections.every(({ standing: inForceAlready, body }) => inForceAlready && is(body))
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
    if (isTheirs((body) => speaksFor(body, from))) return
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
  const day = (at: Date) => dayOf(inForce.organization, at)
  // What they decided already is not voted on again for what somebody put beside it.
  const isAsked = (adopted?.beside ?? touched).members !== undefined && !isTheirs((body) => body === 'membership')
  const again = touched.members === 'change'
  const noticedOn = noticeFrom ? day(noticeFrom) : undefined
  const rule = heldToByBylaws(inForce)
  const held: Held = {
    heldTo: heldTo(inForce, { bylaws: touched.bylaws, asked: isAsked, again }),
    ...(noticedOn ? { noticedOn } : {}),
    // By the calendar, as a meeting is: whatever hour the words went out at, and whichever night the clocks were changed.
    ...(noticedOn && touched.bylaws ? { voteFrom: daysAfter(noticedOn, noticeAsked(inForce)) } : {}),
  }

  // What the bylaws ask of a vote that changes them.
  const forBylaws: Need[] = []
  if (touched.bylaws) {
    const after = (days: number) => noticeFrom && new Date(noticeFrom.getTime() + days * DAY)
    // The later day, where the group's own words ask for a longer notice. Once there is a vote they say of that one whether it came too soon, and they can do without the notice then.
    const days = agreed || vote ? rule.noticeDays : noticeAsked(inForce)
    const until = after(days)
    const counts = vote ? couldBe(vote) : []
    const waived = counts.length > 0 && counts.every((counted) => doesWithoutNotice(counted, rule))
    if (days > 0) {
      forBylaws.push({ kind: 'notice', days, from: noticeFrom, until, onItsWay, couldNot, letters, waived, met: waived || (until !== null && now >= until) })
    }
    // Before the first bylaws nobody may have said where they are. In the evening it can have been the day before there, so it is the earliest day that it was anywhere: a vote on that one is not before they had the words.
    const isDayUnsure = areFirst(inForce) && inForce.organization.timeZone === undefined
    const countsFrom = noticeFrom && (isDayUnsure ? dayOf({ timeZone: 'Etc/GMT+12' }, noticeFrom) : daysAfter(day(noticeFrom), rule.noticeDays))
    // A vote that is still to come is none.
    const afterNotice = Boolean(vote && vote.heldOn <= day(now) && (waived ? noticeFrom || onItsWay : countsFrom && vote.heldOn >= countsFrom))
    const ahead = Boolean(vote && vote.heldOn > day(now))
    // Named before anybody votes as well: whoever holds the meeting has to know.
    const words = agreed ? undefined : besideTheNumbers(inForce)
    const said = words && vote && !ahead ? byTheirWords(inForce, words, vote, noticedOn) : undefined
    const [because, unsaid] = [said?.because ?? [], said?.unsaid ?? []]
    const isEnough = counts.length > 0 && (waived || counts.every((counted) => carries(counted, rule.votes)))
    const passed = isEnough && !said?.ofTheVotes.length && !said?.uncounted
    const lost = counts.length > 0 && !passed && (Boolean(said?.ofTheVotes.length) || !(waived || carries(counts[0], rule.votes)))
    // What a count would be of no help to is not for one to show.
    const uncounted = counts.length > 0 && !passed && !lost && because.length === 0
    // However it went, as many were there.
    const quorate = counts.length > 0 && isQuorate(counts[0], rule.quorum)
    const byTheNumbers = isEnough && quorate && afterNotice
    const met = passed && because.length === 0 && quorate && afterNotice && !unsettled
    forBylaws.push({ kind: 'vote', rule, first: areFirst(inForce), ...(words ? { by: { id: words.id, title: words.title } } : {}), vote: vote ?? null, ahead, passed, lost, uncounted, quorate, afterNotice, byTheNumbers, because, unsaid, unsettled, met })
    // Not one to come: a day that is still ahead is a slip of somebody's pen.
    if (rule.consent) forBylaws.push({ kind: 'consent', by: rule.consent, on: vote?.agreedOn ?? null, met: Boolean(vote?.agreedOn && vote.agreedOn <= day(now)) })
  }

  const voted = isAsked || vote ? votedOn(inForce, vote, { again, unsettled, noticeFrom, now }) : undefined
  // One vote is of all that a draft has. Where it changes the bylaws too, and nothing else says what a vote takes, that is said already.
  const saysMore = voted !== undefined && (!touched.bylaws || voted.rules.length > 0)
  const isAdopted = vote !== undefined && forBylaws.every(({ kind, met }) => met || kind === 'consent') && (!saysMore || voted.met)

  // Referred to another committee, it is that one's to approve, where the rule in force leaves it to them: and once, however many it answers for.
  // Not where nobody is on that one but whoever wrote it: the first committee is asked then, or a change could be approved by its author for having been referred.
  const { committees, lead } = isAdopted ? THEIRS : (adopted?.beside ?? touched)
  const left = new Map<Id, Id[]>()
  for (const committee of committees) {
    const to = inForce.pnp.changes.referredDecide ? referred.get(committee) : undefined
    const by = to !== undefined && Object.hasOwn(inForce.committees, to) && asked(to).others.length > 0 ? to : committee
    left.set(by, [...(left.get(by) ?? []), ...(by === committee ? [] : [committee])])
  }
  for (const [committee, insteadOf] of left) approvals(committee, insteadOf)
  if (lead) approvals(LEAD_APPROVES)
  // What the board adopts itself is no committee's, and a vote of the members is not its own.
  if (touched.board) approvals(BOARD_APPROVES)

  needs.push(...forBylaws)
  if (voted && held.heldTo.includes('decision') && (isAsked || voted.met)) needs.push(voted)
  // What they decided is adopted, whatever else there is to approve: something says so.
  else if (adopted && !isAsked && !touched.bylaws) needs.push(votedOn(inForce, adopted.vote, { again: adopted.again, unsettled: false, noticeFrom, now }))

  // Somebody entitled to approve asked for changes and has not taken it back.
  // Once the members have adopted it, that stops nothing any more, but for what is the board's own. Nor where they put their own minutes right.
  const isPutRight = isTheirs((body) => body === 'membership') && needs.every(({ kind, met }) => kind !== 'corrected' || met)
  const entitled = new Set(isPutRight ? [] : isAdopted ? (touched.board ? orLead((from) => sitsOn(roster, from), BOARD_APPROVES) : []) : [...roster.lead, ...[...roster.seats.values()].flatMap((seated) => [...seated])])
  const by = [...said].filter(([person, verdict]) => verdict === 'changes' && entitled.has(person)).map(([person]) => person)
  if (by.length > 0) needs.push({ kind: 'no_objections', by, met: false })

  // A thing can be agreed to now and count from later: "after the annual meeting".
  if (effectiveOn) needs.push({ kind: 'effective', on: effectiveOn, met: dayOf(inForce.organization, now) >= effectiveOn })

  const wasFor = touched.committees.length > 0 || touched.lead
  return { needs, held, ...(voted?.vote && !voted.met && wasFor && !needs.includes(voted) ? { voted } : {}) }
}
