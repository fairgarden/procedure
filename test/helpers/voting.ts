import { addCommittee } from '../../lib/forms/outline.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { changingTheBylaws } from '../../lib/handbook/library/bylaws.ts'
import { MEMBERS_PRESENT, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from '../../lib/handbook/library/facts.ts'
import { all, holds, share, yesNo } from '../../lib/handbook/library/helpers.ts'
import { emptyHandbook, type BylawsChanges, type Handbook, type Id, type PermissionPolicy, type Term } from '../../lib/handbook/model.ts'
import { addStarter } from '../../lib/handbook/starters.ts'
import { answering, type Given } from './answering.ts'
import { answer, basic } from './organizations.ts'

/** Organizations that differ in who votes, and in what a vote takes, each written by the app's own questions. */

const first = (given: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Community Garden', purpose: 'To look after a garden', ...given }))
  return handbook
}

/** With another value in one of a policy's terms, as somebody changes it by hand. */
export const term = (handbook: Handbook, policy: Id, id: Id, value: unknown): Handbook => {
  const found: Term = handbook.policies[policy].terms!.find((one) => one.id === id)!
  ;(found as { value: unknown }).value = value
  return handbook
}

/** With a policy of its own on how many of the board have to be there. */
const boardOf = (handbook: Handbook, there: number): Handbook => {
  const reason = `At least ${there} of the board.`
  handbook.policies['our-boards-quorum'] = { id: 'our-boards-quorum', title: 'A quorum of the board', topic: 'meetings', kind: 'permission', purpose: 'So everybody knows.', subject: 'The board', action: 'decide something', standard: 'meetings.fairgarden.org/policies/board-quorum', facts: [{ id: 'present', type: 'number', label: 'the number of directors there' }], requirements: [{ id: 'there', condition: all({ fact: 'present', compare: 'at-least', to: { number: there } }), reason }], examples: [] }
  handbook.pnp.chapters.push({ id: 'our-boards-quorum', title: 'A quorum of the board', procedures: [], policies: ['our-boards-quorum'], adoptedBy: 'membership' })
  return handbook
}

const A_THIRD = { numerator: 1, denominator: 3, atLeast: true }

export const VOTING: Record<string, () => Handbook> = {
  usual: () => first(),
  third: () => first({ quorum: 'third' }),
  committee: () => basic(first(), 'deciding', { rule: 'committee' }),
  own75: () => basic(first(), 'deciding', { rule: 'own', 'own-quorum': 'third', 'own-votes': 'three-quarters' }),
  own66: () => basic(first(), 'deciding', { rule: 'own', 'own-quorum': 'none', 'own-votes': 'two-thirds' }),
  none75: () => basic(first(), 'deciding', { rule: 'own', 'own-quorum': 'none', 'own-votes': 'three-quarters' }),
  same: () => basic(first(), 'deciding', { rule: 'majority', 'going-back': 'same' }),
  elect: () => first({ votes: 'elect' }),
  electThird: () => term(first({ votes: 'elect' }), 'acting-between-meetings', 'quorum', A_THIRD),
  board: () => first({ votes: 'board' }),
  boardThird: () => first({ votes: 'board', quorum: 'third' }),
  committees: () => term(term(basic(first(), 'committees'), 'what-committees-decide', 'quorum', A_THIRD), 'acting-between-meetings', 'quorum', A_THIRD),
  executive: () => answer(first(), {}, 'executive-body'),
  boardWithItsQuorum: () => answer(first({ votes: 'elect' }), {}, 'executive-body'),
  both: () => basic(first(), 'leading', { leads: 'both' }),
  bothAndTheExecutives: () => answer(basic(first(), 'leading', { leads: 'both' }), {}, 'executive-body'),
  bothWithOneEach: () => boardOf(answer(basic(first(), 'leading', { leads: 'both' }), {}, 'executive-body'), 4),
  most: () => basic(first(), 'electing', { win: 'most' }),
  runoff: () => basic(first(), 'electing', { win: 'runoff', nominated: 'seconded', ballot: 'hands', unopposed: 'vote' }),
  standFor: () => basic(basic(first(), 'electing', { 'member-for': '6' }), 'officers', { 'in-a-row': '3', volunteers: 'no' }),
  oneTerm: () => basic(first(), 'officers', { 'in-a-row': '1' }),
  twoTerms: () => basic(first(), 'officers', {}),
  cause: () => basic(first(), 'officers', { successors: 'and' }),
  ends: () => {
    const handbook = first()
    addStarter(handbook, 'membership-ends')
    return handbook
  },
  online: () => basic(first(), 'from-elsewhere', { members: 'in-person', email: 'post' }),
  bylaws75: () => first({ 'change-votes': 'three-quarters' }),
}

/** Of what a share of the votes is, by the names that the facts and the bylaws have for it. */
const OF = { cast: 'votes-cast', present: 'members-present', all: 'voting-members' } as const

interface Ruled {
  /** How many have to be for it, and of whom. */
  votes: BylawsChanges['votes']
  of: keyof typeof OF
  /** Where it is said how many have to be there: half of the members. */
  quorum: 'by-itself' | 'with-the-votes' | 'in-both' | 'nowhere'
  changes?: Partial<BylawsChanges>
}

/** An organization with rules for deciding that somebody wrote by hand. */
export const ruled = ({ votes, of, quorum, changes = {} }: Ruled): Handbook => {
  const handbook = first()
  const half = { id: 'half', condition: all(share('members-present', 'at-least', 1, 2, 'voting-members')), reason: 'Half of the members have to be there.' }
  const [byItself, withVotes] = [quorum === 'by-itself' || quorum === 'in-both', quorum === 'with-the-votes' || quorum === 'in-both']
  const rule = (id: Id, standard: string, facts: PermissionPolicy['facts'], requirements: PermissionPolicy['requirements']): PermissionPolicy => ({ id, title: 'Our own rule', topic: 'meetings', kind: 'permission', purpose: 'So everybody knows.', subject: 'The members', action: 'decide something', standard, facts, requirements, examples: [] })
  if (byItself) {
    handbook.policies['our-quorum'] = rule('our-quorum', 'meetings.fairgarden.org/policies/quorum', [MEMBERS_PRESENT, VOTING_MEMBERS], [half])
    handbook.pnp.chapters.push({ id: 'our-quorum', title: 'A quorum', procedures: [], policies: ['our-quorum'], adoptedBy: 'membership' })
  }
  handbook.policies['deciding-at-a-meeting'] = rule(
    'deciding-at-a-meeting',
    'meetings.fairgarden.org/policies/deciding',
    [VOTES_FOR, ...(of === 'cast' ? [VOTES_CAST] : []), ...(of === 'present' || withVotes ? [MEMBERS_PRESENT] : []), ...(of === 'all' || withVotes ? [VOTING_MEMBERS] : []), ...(byItself ? [yesNo('quorum-present', 'there is a quorum', 'there is no quorum')] : [])],
    [
      ...(byItself ? [{ id: 'quorum', condition: all(holds('quorum-present')), reason: 'Nothing is decided without a quorum.' }] : []),
      ...(withVotes ? [half] : []),
      { id: 'enough', condition: all(share('votes-for', votes.atLeast ? 'at-least' : 'more-than', votes.numerator, votes.denominator, OF[of])), reason: 'Not enough of them are for it.' },
    ]
  )
  handbook.bylaws.changes = { ...handbook.bylaws.changes, votes: { ...votes, ...(of === 'present' ? { of } : {}) }, ...changes }
  handbook.policies['changing-the-bylaws'] = changingTheBylaws(handbook.bylaws.changes)
  return handbook
}

/** Where only the numbers that are kept with the bylaws say how they change. */
const byNumbersAlone = (handbook: Handbook): Handbook => {
  delete handbook.policies['changing-the-bylaws']
  return handbook
}

/** With more asked of the count than so few people can come to: a number of them there, or a number or a share of them for it. */
const outOfReach = (handbook: Handbook, asked: { there: number } | { inFavor: number } | 'more-than-all'): Handbook => {
  const { requirements } = handbook.policies['our-quorum' in handbook.policies ? 'our-quorum' : 'deciding-at-a-meeting'] as PermissionPolicy
  const [id, condition] =
    asked === 'more-than-all'
      ? ['enough', all(share('votes-for', 'more-than', 1, 1, 'voting-members'))]
      : 'there' in asked
        ? ['half', all({ fact: 'members-present', compare: 'at-least', to: { number: asked.there } })]
        : ['enough', all({ fact: 'votes-for', compare: 'at-least', to: { number: asked.inFavor } })]
  requirements.find((one) => one.id === id)!.condition = condition
  return handbook
}

const HALF = { numerator: 1, denominator: 2 }
const MORE_THAN_HALF = { ...HALF, atLeast: false }
const TWO_THIRDS = { numerator: 2, denominator: 3, atLeast: true }
const THREE_QUARTERS = { numerator: 3, denominator: 4, atLeast: true }

/** Each share that there is, of each number that it can be of, with the quorum said in each place. */
export const RULED: Record<string, () => Handbook> = {
  'more than half of the votes, and a quorum by itself': () => ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'by-itself' }),
  'more than half of those there': () => ruled({ votes: MORE_THAN_HALF, of: 'present', quorum: 'nowhere', changes: { quorum: HALF } }),
  'more than half of everybody, and a quorum with it': () => ruled({ votes: MORE_THAN_HALF, of: 'all', quorum: 'with-the-votes', changes: { noticeDays: 0, withoutNotice: HALF } }),
  'two-thirds of the votes, and no quorum': () => ruled({ votes: TWO_THIRDS, of: 'cast', quorum: 'nowhere', changes: { withoutNotice: HALF } }),
  'two-thirds of those there, and a quorum in both': () => ruled({ votes: TWO_THIRDS, of: 'present', quorum: 'in-both', changes: { quorum: HALF, withoutNotice: HALF } }),
  'two-thirds of everybody, and a quorum by itself': () => ruled({ votes: TWO_THIRDS, of: 'all', quorum: 'by-itself', changes: { quorum: TWO_THIRDS } }),
  'three-quarters of the votes, and a quorum with it': () => ruled({ votes: THREE_QUARTERS, of: 'cast', quorum: 'with-the-votes', changes: { atMeeting: 'within' } }),
  'three-quarters of those there, and a quorum by itself': () => ruled({ votes: THREE_QUARTERS, of: 'present', quorum: 'by-itself' }),
  'two-thirds of the votes, with no policy on the bylaws': () => byNumbersAlone(ruled({ votes: TWO_THIRDS, of: 'cast', quorum: 'with-the-votes', changes: { quorum: HALF, withoutNotice: HALF, atMeeting: 'as-sent' } })),
  'three-quarters of those there, with no policy on the bylaws': () => byNumbersAlone(ruled({ votes: THREE_QUARTERS, of: 'present', quorum: 'nowhere' })),
  'three-quarters of everybody': () => ruled({ votes: THREE_QUARTERS, of: 'all', quorum: 'nowhere', changes: { noticeDays: 0 } }),
  'more than half of the votes, and ten there of fewer than that': () => outOfReach(ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'by-itself' }), { there: 10 }),
  'ten there of fewer than that, in the rule on the votes': () => outOfReach(ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'with-the-votes' }), { there: 10 }),
  'eight for it, of fewer than that': () => outOfReach(ruled({ votes: MORE_THAN_HALF, of: 'all', quorum: 'nowhere' }), { inFavor: 8 }),
  'more than all of them for it': () => outOfReach(ruled({ votes: MORE_THAN_HALF, of: 'all', quorum: 'nowhere' }), 'more-than-all'),
}

type OnTheBylaws = Pick<PermissionPolicy, 'facts' | 'requirements'>

/** The rule in words on changing the bylaws as somebody wrote it by hand, by a name of its own, beside numbers that say otherwise or less. */
const inWords = (handbook: Handbook, { facts, requirements }: OnTheBylaws): Handbook => {
  delete handbook.policies['changing-the-bylaws']
  handbook.policies['amending-the-bylaws'] = { id: 'amending-the-bylaws', title: 'Amending the bylaws', topic: 'amendments', kind: 'permission', purpose: 'So everybody knows.', subject: 'An amendment', action: 'pass', standard: 'procedure.fairgarden.org/policies/amending-the-bylaws', facts, requirements, examples: [] }
  return handbook
}
const asked = (handbook: Handbook, { facts, requirements }: OnTheBylaws): Handbook => {
  const policy = handbook.policies['changing-the-bylaws'] as PermissionPolicy
  policy.facts.push(...facts)
  policy.requirements.push(...requirements)
  return handbook
}

const TAKING_PART = { id: 'members-taking-part', type: 'number', label: 'the number of members taking part' } as const
const HAD_IT_FOR = { id: 'change-notice', type: 'number', label: 'the notice that members had', unit: 'days' } as const
const AS_MANY = { id: 'quorum-votes', type: 'number', label: 'the number of members that make a quorum' } as const

/** Whose own words on the bylaws ask more of a vote than the numbers beside them, or something else, or less. */
export const IN_WORDS: Record<string, () => Handbook> = {
  'a quorum, and as many for it as make one': () =>
    asked(ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'by-itself' }), {
      facts: [yesNo('quorum-present', 'there is a quorum', 'there is no quorum'), AS_MANY],
      requirements: [
        { id: 'at-a-quorate-meeting', condition: all(holds('quorum-present')), reason: 'It takes a quorum.' },
        { id: 'votes-make-a-quorum', condition: all({ fact: 'votes-for', compare: 'at-least', to: { fact: 'quorum-votes' } }), reason: 'As many have to be for it as make a quorum.' },
      ],
    }),
  'more than half of those there, reviewed first': () =>
    inWords(ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'nowhere' }), {
      facts: [yesNo('leadership-reviewed', 'it was reviewed first', 'it was not'), HAD_IT_FOR, VOTES_FOR, TAKING_PART],
      requirements: [
        { id: 'reviewed', condition: all(holds('leadership-reviewed')), reason: 'It is reviewed first.' },
        { id: 'told', condition: all({ fact: 'change-notice', compare: 'at-least', to: { number: 14 } }), reason: 'Everybody is told two weeks before.' },
        { id: 'majority', condition: all(share('votes-for', 'more-than', 1, 2, 'members-taking-part')), reason: 'More than half of those there are for it.' },
      ],
    }),
  'two meetings, and no days': () =>
    inWords(ruled({ votes: THREE_QUARTERS, of: 'cast', quorum: 'nowhere', changes: { noticeDays: 56 } }), {
      facts: [yesNo('discussed-first', 'it was discussed first', 'it was not'), VOTES_FOR, VOTES_CAST],
      requirements: [
        { id: 'discussed', condition: all(holds('discussed-first')), reason: 'It is discussed at a meeting before.' },
        { id: 'three-quarters', condition: all(share('votes-for', 'at-least', 3, 4, 'votes-cast')), reason: 'It takes three-quarters.' },
      ],
    }),
  'a longer notice, and most of everybody': () =>
    inWords(ruled({ votes: MORE_THAN_HALF, of: 'cast', quorum: 'by-itself', changes: { quorum: HALF } }), {
      facts: [HAD_IT_FOR, VOTES_FOR, VOTING_MEMBERS],
      requirements: [
        { id: 'told', condition: all({ fact: 'change-notice', compare: 'more-than', to: { number: 20 } }), unless: all(share('votes-for', 'more-than', 2, 3, 'voting-members')), reason: 'Everybody is told three weeks before.' },
        { id: 'most', condition: all(share('votes-for', 'at-least', 1, 2, 'voting-members')), reason: 'Half of everybody is for it.' },
      ],
    }),
  // Somebody put it into what the template asks of the words, where no number is read from.
  'the words that were sent, with four for it': () => {
    const handbook = ruled({ votes: THREE_QUARTERS, of: 'cast', quorum: 'nowhere', changes: { atMeeting: 'as-sent' } })
    const policy = handbook.policies['changing-the-bylaws'] as PermissionPolicy
    Object.assign(policy.requirements.find(({ id }) => id === 'as-sent')!, { condition: all(holds('voted-as-sent'), { fact: 'votes-for', compare: 'at-least', to: { number: 4 } }), reason: 'It is voted on as it was sent, and four are for it.' })
    return handbook
  },
}

/** With a committee that a vote can be of. */
export const withCommittee = (handbook: Handbook): Handbook => {
  addCommittee(handbook, 'Repairs Committee')
  return handbook
}
