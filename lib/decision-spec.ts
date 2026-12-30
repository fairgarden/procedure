import { z } from 'zod'
import { Day } from './handbook/model.ts'

/**
 * What a meeting decided, as the service it was held in tells it: the motion,
 * how it was voted on, and what it does. See `meeting-decisions.ts`. Free of
 * anything that reads or writes, since the database's own table is of this.
 */

/** How a vote can be taken, by the names Meetings has for it. */
export const WAYS = ['consent', 'voice', 'hands', 'standing', 'counted', 'roll-call', 'ballot'] as const
/** Those that end in a count. Of any other, there can be one. */
const COUNTED: readonly (typeof WAYS)[number][] = ['counted', 'roll-call', 'ballot']

const words = (most: number) => z.string().trim().max(most)
const said = (most: number) => words(most).min(1)
const address = z.url({ protocol: /^https?$/ }).max(500)
/** What one is known by where it was made. It is in an address, so it is no more than fits in one. */
export const DecisionUid = z.string().max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/)
/**
 * Which meeting something is of, as the service it was held in has it. By its
 * id two things are of one meeting, and by its start one is later than another:
 * never by the day, which there can be two on, or by where its minutes are.
 */
export const Meeting = z.object({
  id: z.string().max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/).describe('What the service knows the meeting by, and never another for the same one.'),
  startedAt: z.iso
    .datetime({ offset: true })
    // One moment is written one way, so that they can be put in order.
    .overwrite((at) => (Number.isNaN(Date.parse(at)) ? at : new Date(at).toISOString()))
    .describe('When it was called to order. Which of two meetings was the later one goes by this.'),
})
export type Meeting = z.infer<typeof Meeting>
type OfMeeting = Meeting | null | undefined
export const isSameMeeting = (one: OfMeeting, other: OfMeeting): boolean => Boolean(one && other && one.id === other.id)

/** Something of a meeting: which that was, where a service told it, and the day it was on. */
export interface HeldOn {
  heldOn: string
  meeting?: OfMeeting
}
/** Whether it was held after the other: by when each started, where that is known of both, and otherwise by their days. */
export const isLater = (one: HeldOn, other: HeldOn): boolean => (one.meeting && other.meeting ? one.meeting.id !== other.meeting.id && one.meeting.startedAt > other.meeting.startedAt : one.heldOn > other.heldOn)
/** The latest first. */
export const latestFirst = (one: HeldOn, other: HeldOn): number => (isLater(one, other) ? -1 : isLater(other, one) ? 1 : 0)

/** A day of a meeting: by the organization's own calendar. */
const MeetingDay = z.iso.date().refine((day) => day >= '1000', 'That is no day of a meeting.')
const Count = z.number().int().min(0).max(9_999_999)

export const DecisionVote = z
  .object({
    method: z.enum(WAYS).describe('How it was taken. `counted`, `roll-call` and `ballot` end in a count, which has to be here. By `consent`, everybody in `present` counts as for it, and nobody else.'),
    adopted: z.boolean().describe('Whether the chair announced that it carried. False with a higher revision, where it did not after all.'),
    present: Count.describe('How many of those who could have voted were there.'),
    entitled: Count.describe('How many could have voted.'),
    inFavor: Count.optional(),
    against: Count.optional(),
    abstained: Count.optional().describe('Left out, everybody who was there and did not vote.'),
  })
  .refine(({ method, inFavor }) => inFavor !== undefined || !COUNTED.includes(method), 'A vote that was counted has its count: `inFavor` and `against`.')
  .refine(({ inFavor, against, abstained }) => (inFavor === undefined) === (against === undefined) && (inFavor !== undefined || abstained === undefined), 'A count has both `inFavor` and `against`.')
  .refine(({ present, entitled, inFavor = 0, against = 0, abstained = 0 }) => Math.max(present, inFavor + against + abstained) <= entitled, 'There are more people, or more votes, than there are people who could vote.')
export type DecisionVote = z.infer<typeof DecisionVote>

const recorded = {
  name: said(200).describe('What it is: “A pump for the well”.'),
  budget: z.number().min(0).max(1e12).optional().describe('What it can cost, at the most.'),
  date: Day.optional().describe('The day it is held on, or is to be done by.'),
  document: address.optional().describe('Where what it goes by can be read, as a plan or an offer.'),
}

/** What a meeting decides once, and Meetings keeps with its decisions: none of it is a policy, so none of it is written into the documents. */
export const KEPT_IN_MEETINGS = ['purchase', 'project', 'event', 'words'] as const

/** What it does. */
export const Applies = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('setting'),
    setting: said(400).describe('One of those that `GET /api/v1alpha1/settings` has, by its `metadata.name`.'),
    value: z.union([z.number(), z.boolean(), z.string().max(200)]).describe('What it becomes: of the kind that the setting is.'),
  }),
  // These are only asked about, before the meeting: see `KEPT_IN_MEETINGS`.
  z.object({ kind: z.literal('purchase'), ...recorded }),
  z.object({ kind: z.literal('project'), ...recorded }),
  z.object({ kind: z.literal('event'), ...recorded }),
  z.object({ kind: z.literal('words') }),
  z.object({
    kind: z.literal('draft'),
    name: z.string().regex(/^[\w-]{1,64}$/).optional().describe('One that exists already, by the `metadata.name` of the amendment. Left out, there is a new one to write in.'),
    version: said(200).optional().describe('`status.version` of the amendment, where its words are what was decided. Only then is this vote of it.'),
  }),
])
export type Applies = z.infer<typeof Applies>
export type KeptInMeetings = Extract<Applies, { kind: (typeof KEPT_IN_MEETINGS)[number] }>
export const isKeptInMeetings = (applies: Applies): applies is KeptInMeetings => (KEPT_IN_MEETINGS as readonly string[]).includes(applies.kind)

export const Motion = z.object({
  title: said(200).optional().describe('What the motion is called. Left out, it is the start of its words.'),
  text: said(8000).describe('The motion as it was adopted, word for word.'),
  movedBy: said(200).optional().describe('Who moved it, as the minutes have it.'),
})

/** What is known of it before the meeting as well as after. */
const asked = {
  body: z.string().regex(/^(?:membership|board|executive|officers|committee:[a-z][a-z0-9-]*)$/).max(100).describe('Whose meeting it is, as the documents name it.'),
  motion: Motion,
  applies: Applies.describe('What it does. A motion that does more than one thing is told once for each, with a `uid` of its own.'),
  effectiveOn: Day.optional().describe('The day it takes effect, where they decided one: “from March 1”. Left out, and where that day is past, as soon as it is adopted. Of an amendment by its `name` it is the one that has, and no other can be sent with it.'),
}
const heldOn = MeetingDay.describe('The day of the meeting, by the organization’s own calendar.')
const meeting = Meeting.describe('Which meeting it was.')
const minutes = address.describe('Where the minutes are.')
const noticedOn = MeetingDay.optional().describe('The day everybody who votes was sent these words, where that was before the day of the meeting.')

/** The minutes of a meeting were put right at a later one, and what it decided with them. */
export const Corrected = z.object({
  heldOn: MeetingDay.describe('The day of the meeting that put the minutes right.'),
  meeting: Meeting.describe('Which meeting that was: one that started later than the decision’s own.'),
  minutes: address.describe('Where the minutes of that meeting are.'),
  vote: DecisionVote.describe('How it was voted on. This, and no other, is what the correction rests on.'),
})
export type Corrected = z.infer<typeof Corrected>

/** Which telling of something it is. */
const Revision = z.int().min(1).max(2_147_483_647)

/** The minutes that have a decision, approved: nothing in it is put right with them after that. */
export const Approved = z.object({
  revision: Revision.describe('Which telling of this approval it is: 1 at first, and higher with each one that puts it right. A higher one takes the place of a lower one; the same or a lower one changes nothing, and is answered with how the decision stands.'),
  heldOn: MeetingDay.describe('The day of the meeting that approved the minutes.'),
  meeting: Meeting.describe('Which meeting that was: one that started later than the decision’s own.'),
  minutes: address.describe('Where the minutes of that meeting are.'),
})
export type Approved = z.infer<typeof Approved>

export const SentApproval = z.object({
  apiVersion: z.literal('procedure.fairgarden.org/v1alpha1'),
  kind: z.literal('DecisionApproval'),
  spec: Approved,
})

/** One that was decided, as it is kept. */
export const DecisionSpec = z.object({ ...asked, heldOn, meeting, minutes, noticedOn, vote: DecisionVote, corrected: Corrected.optional() })
export type DecisionSpec = z.infer<typeof DecisionSpec>

/** As it is sent: without a vote, before the meeting, it is only asked what it would change. */
export const SentDecision = z.object({
  apiVersion: z.literal('procedure.fairgarden.org/v1alpha1'),
  kind: z.literal('Decision'),
  spec: z
    .object({
      uid: DecisionUid.optional().describe('What the decision is known by where it was made: the same, whenever it is told again.'),
      revision: Revision
        .optional()
        .describe('Which telling of it this is: 1 at first, and higher with each one that puts it right. A higher one takes the place of a lower one; the same or a lower one changes nothing, and is answered with how it stands.'),
      ...asked,
      heldOn: heldOn.optional(),
      meeting: meeting.optional(),
      minutes: minutes.optional(),
      noticedOn,
      vote: DecisionVote.optional().describe('How it was voted on. Left out, nothing is kept: the answer is what it would change.'),
      corrected: Corrected.optional().describe('Where the minutes were put right at a later meeting, and what this decided with them. `applies` is then what they should have said, and `vote` stays the one of the first meeting. Once a decision is in force, nothing else changes what it did.'),
    })
    .superRefine((spec, issues) => {
      if (spec.corrected && spec.meeting !== undefined && spec.corrected.meeting.startedAt <= spec.meeting.startedAt) issues.addIssue({ code: 'custom', path: ['corrected', 'meeting'], message: 'Minutes are put right at a later meeting than the one they are of.' })
      if (spec.effectiveOn !== undefined && isKeptInMeetings(spec.applies)) issues.addIssue({ code: 'custom', path: ['effectiveOn'], message: 'Only what changes the documents takes effect on a day.' })
      if (spec.corrected && !spec.vote) issues.addIssue({ code: 'custom', path: ['corrected'], message: 'Only what was voted on can be put right.' })
      if (!spec.vote) return
      for (const name of ['uid', 'revision', 'heldOn', 'meeting', 'minutes'] as const) if (spec[name] === undefined) issues.addIssue({ code: 'custom', path: [name], message: 'One that was voted on says this as well.' })
    }),
})

/** Whether both are what one and the same value becomes. */
export const isSameSetting = ({ applies: one }: Pick<DecisionSpec, 'applies'>, { applies: other }: Pick<DecisionSpec, 'applies'>): boolean =>
  one.kind === 'setting' && other.kind === 'setting' && one.setting === other.setting
