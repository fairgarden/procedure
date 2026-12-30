import { capitalize, days, MONTH_NAMES, months, options, permission, phrase, type Part } from '../basics/write.ts'
import { decides, emptyHandbook, type BylawsChanges, type PermissionPolicy, type Policy, type Procedure, type StatementPolicy, type Step } from '../model.ts'
import type { Starter, Written } from '../starters.ts'
import { agreedBy, AS_SENT, saidAtMeeting, WITHIN } from '../amending.ts'
import { DUE_SO_FAR, duesAlone, JOINING_LATER, WHEN_THEY_ARE_PAID } from '../dues-ways.ts'
import { asked } from './asked.ts'
import { TIME_SINCE_JOINED, IN_GOOD_STANDING, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from './facts.ts'
import { all, atLeast, count, duration, fails, holds, lessThan, no, share, yes, yesNo } from './helpers.ts'
import { RULES_OF_ORDER_STARTER } from './order.ts'
import { either, listOf, oneOf, sum } from './terms.ts'

/**
 * Bylaws: who belongs, who may vote, how membership ends, and how the bylaws
 * themselves change and where they stand.
 */

export const BECOMING_A_MEMBER: PermissionPolicy = {
  id: 'becoming-a-member',
  title: 'Becoming a member',
  topic: 'membership',
  kind: 'permission',
  purpose:
    'Members decide together how the group is run, so they should know the group, and the group should know them, before they join. Volunteering, a talk with a mentor and an orientation give both sides time to see whether it is a good fit.',
  notes:
    'Laws about members under 18, and about what a non-profit may ask of anyone who joins, differ from place to place. Check what applies where you are.',
  subject: 'An applicant',
  action: 'become a member',
  facts: [
    duration('applicant-age', "the applicant's age", 'years'),
    yesNo('guardian-is-member', 'a parent or guardian of the applicant is a member', 'no parent or guardian of the applicant is a member'),
    duration('applicant-hours', 'the time the applicant has volunteered', 'hours'),
    yesNo(
      'talked-with-mentor',
      'the applicant has talked with a mentor about how the group works',
      'the applicant has not talked with a mentor about how the group works'
    ),
    yesNo('went-to-orientation', 'the applicant has been to an orientation', 'the applicant has not been to an orientation'),
    yesNo(
      'members-welcomed',
      'the members have agreed at a meeting to welcome the applicant',
      'the members have not agreed at a meeting to welcome the applicant'
    ),
  ],
  requirements: [
    {
      id: 'old-enough',
      condition: all(atLeast('applicant-age', 18)),
      unless: all(holds('guardian-is-member')),
      reason: 'Members under 18 join along with a parent or guardian who is a member.',
    },
    {
      id: 'volunteered',
      condition: all(atLeast('applicant-hours', 10)),
      reason: 'Volunteer a few more hours first, so you and the group get to know each other.',
    },
    {
      id: 'mentor',
      condition: all(holds('talked-with-mentor')),
      reason: 'Have a talk with a mentor first. Any member can put you in touch with one.',
    },
    { id: 'orientation', condition: all(holds('went-to-orientation')), reason: 'Come to an orientation first. There is one every month.' },
    {
      id: 'welcomed',
      condition: all(holds('members-welcomed')),
      reason: 'The members have not welcomed you at a members’ meeting yet. You are on the agenda for the next one.',
    },
  ],
  examples: [
    yes('ready-neighbor', 'A neighbor who has done everything asked', {
      'applicant-age': 34,
      'guardian-is-member': false,
      'applicant-hours': 12,
      'talked-with-mentor': true,
      'went-to-orientation': true,
      'members-welcomed': true,
    }),
    yes('teen-with-parent', 'A 15-year-old whose mother is a member', {
      'applicant-age': 15,
      'guardian-is-member': true,
      'applicant-hours': 10,
      'talked-with-mentor': true,
      'went-to-orientation': true,
      'members-welcomed': true,
    }),
    no('turns-18-tomorrow', 'A neighbor who turns 18 tomorrow', 'old-enough', {
      'applicant-age': 17,
      'guardian-is-member': false,
      'applicant-hours': 20,
      'talked-with-mentor': true,
      'went-to-orientation': true,
      'members-welcomed': true,
    }),
    no('six-hours', 'Keen, but six hours in', 'volunteered', {
      'applicant-age': 40,
      'guardian-is-member': false,
      'applicant-hours': 6,
      'talked-with-mentor': true,
      'went-to-orientation': true,
      'members-welcomed': true,
    }),
    no('no-mentor-yet', 'Has not had the talk with a mentor yet', 'mentor', {
      'applicant-age': 40,
      'guardian-is-member': false,
      'applicant-hours': 15,
      'talked-with-mentor': false,
      'went-to-orientation': true,
      'members-welcomed': true,
    }),
    no('missed-orientation', 'Missed the orientation', 'orientation', {
      'applicant-age': 40,
      'guardian-is-member': false,
      'applicant-hours': 15,
      'talked-with-mentor': true,
      'went-to-orientation': false,
      'members-welcomed': true,
    }),
    no('meeting-next-week', 'Ready, but the meeting is next week', 'welcomed', {
      'applicant-age': 40,
      'guardian-is-member': false,
      'applicant-hours': 15,
      'talked-with-mentor': true,
      'went-to-orientation': true,
      'members-welcomed': false,
    }),
  ],
}

const FIRST_DAY = {
  listed: 'puts them on the list of members, and in the group chat or on the mailing list',
  read: 'gives them the bylaws and the policies to read',
  buddy: 'introduces them to a member they can ask anything',
  tour: 'shows them around',
} as const

export interface Joining {
  greeter: string
  within: number
  first: readonly (keyof typeof FIRST_DAY)[]
}

/**
 * What happens between asking to join and being a member. What somebody does
 * first, and who says yes, is in the bylaws: it is read from there, so the
 * steps and the rule never come to say different things.
 */
export const someoneAsksToJoin = ({ greeter, within, first }: Joining, rule: Policy = BECOMING_A_MEMBER): Procedure => {
  const asks = new Set(decides(rule) ? rule.facts.map(({ id }) => id) : [])
  const who = capitalize(phrase(greeter))
  const steps: Step[] = [
    { id: 'write-back', actor: who, action: `writes back within ${days(within)}, saying what joining involves`, policies: [] },
    ...(asks.has('applicant-hours')
      ? [{ id: 'volunteer', actor: 'The applicant', action: 'volunteers alongside members, and keeps a note of their hours', details: 'Most people do this over a few weekends.', policies: [] }]
      : []),
    ...(asks.has('talked-with-mentor') ? [{ id: 'mentor', actor: 'A mentor', action: 'meets the applicant to talk about how the group works and what members do', policies: [] }] : []),
    ...(asks.has('went-to-orientation') ? [{ id: 'orientation', actor: 'The applicant', action: 'comes to an orientation', policies: [] }] : []),
    ...(asks.has('vouched-by-member') ? [{ id: 'vouch', actor: 'A member who knows the applicant', action: 'vouches for them', policies: [] }] : []),
    ...(asks.has('members-welcomed') || asks.has('welcomed-at-a-meeting')
      ? [{ id: 'agenda', actor: who, action: 'puts the applicant on the agenda of the next members’ meeting, where the members decide whether to welcome them', policies: [] }]
      : []),
    ...(asks.has('committee-welcomed') ? [{ id: 'committee', actor: 'The membership committee', action: 'meets the applicant, and decides whether to welcome them', policies: [] }] : []),
    {
      id: 'add',
      actor: who,
      action: 'checks that nothing is missing, and tells them they are a member',
      policies: [
        rule.kind === 'permission'
          ? { policy: 'becoming-a-member', otherwise: 'Tell the applicant, kindly and in writing, what is still missing. They can ask again once it is done.' }
          : { policy: 'becoming-a-member' },
      ],
    },
    ...first.map((value) => ({ id: `first-${value}`, actor: who, action: FIRST_DAY[value], policies: [] })),
  ]
  return {
    id: 'someone-asks-to-join',
    title: 'Someone asks to join',
    purpose: 'So everyone who joins knows the group and the group knows them, and nobody is left waiting without being told why.',
    trigger: 'Someone tells a member that they would like to join',
    outcome: 'They are a member, and they have been welcomed',
    steps,
  }
}

export const MEMBER_IN_GOOD_STANDING: PermissionPolicy = {
  id: 'member-in-good-standing',
  title: 'A member in good standing',
  topic: 'membership',
  kind: 'permission',
  purpose:
    'Members share the work and the costs. Good standing says who is keeping up their part, and it is what lets a member vote, hold office and borrow what the group owns.',
  subject: 'A member',
  verb: 'is',
  action: 'in good standing',
  facts: [
    yesNo('dues-up-to-date', DUE_SO_FAR.label, DUE_SO_FAR.negative),
    yesNo('dues-waived', "the members waived this year's dues for the member", "the members did not waive this year's dues for the member"),
    duration('member-hours', 'the time the member has volunteered in the past 12 months', 'hours'),
  ],
  requirements: [
    {
      id: 'dues',
      condition: all(holds('dues-up-to-date')),
      unless: all(holds('dues-waived')),
      reason: "What is due so far of this year's dues is not paid yet. If they are hard to pay, ask: the members can waive them, and nobody has to say why.",
    },
    {
      id: 'hours',
      condition: all(atLeast('member-hours', 12)),
      reason: 'Volunteer a little more this year. Any task counts: ask what needs doing.',
    },
  ],
  examples: [
    yes('paid-and-helping', 'Paid up, and comes most weekends', { 'dues-up-to-date': true, 'dues-waived': false, 'member-hours': 40 }),
    yes('waived-this-year', 'Could not afford the dues this year, and the members waived them', {
      'dues-up-to-date': false,
      'dues-waived': true,
      'member-hours': 15,
    }),
    yes('exactly-twelve', 'Paid up, with exactly 12 hours this year', { 'dues-up-to-date': true, 'dues-waived': false, 'member-hours': 12 }),
    no('forgot-dues', 'Forgot to pay this year', 'dues', { 'dues-up-to-date': false, 'dues-waived': false, 'member-hours': 20 }),
    no('busy-year', 'Paid, but came only twice this year', 'hours', { 'dues-up-to-date': true, 'dues-waived': false, 'member-hours': 5 }),
  ],
}

export const WHO_MAY_VOTE: PermissionPolicy = {
  id: 'who-may-vote',
  title: 'Who may vote',
  topic: 'voting',
  kind: 'permission',
  purpose:
    'Votes should be cast by members who share the work and have been around long enough to know what they are deciding. Waiting a month also stops a meeting being packed with people who joined last week.',
  subject: 'A member',
  action: 'vote at a meeting',
  facts: [IN_GOOD_STANDING, TIME_SINCE_JOINED],
  requirements: [
    {
      id: 'good-standing',
      condition: all(holds('in-good-standing')),
      reason: 'Only members in good standing vote. Catch up on dues or hours, and you can vote at the next meeting.',
    },
    { id: 'been-a-member', condition: all(atLeast('time-since-joined', 1)), reason: 'New members vote once they have been members for a month.' },
  ],
  examples: [
    yes('three-years', 'A member of three years, in good standing', { 'in-good-standing': true, 'time-since-joined': 36 }),
    yes('a-month-ago', 'Joined exactly a month ago', { 'in-good-standing': true, 'time-since-joined': 1 }),
    no('joined-last-week', 'Joined last week', 'been-a-member', { 'in-good-standing': true, 'time-since-joined': 0.25 }),
    no('lapsed', 'A long-time member who has not paid this year', 'good-standing', { 'in-good-standing': false, 'time-since-joined': 14 }),
  ],
}

export const whoSetsTheDues = ({ dues, byMembers, waivable }: { dues: boolean; byMembers: boolean; waivable: boolean }): StatementPolicy => ({
  id: 'who-sets-the-dues',
  title: 'Who sets the dues',
  topic: 'membership',
  kind: 'statement',
  purpose: 'So it is clear who decides what members pay, while the amount itself stays easy to change.',
  text: dues ? '{dues} {set-by}{waived}. What the dues are is written in the policies and procedures.' : '{dues}',
  terms: [
    either('dues', 'Whether members pay dues', dues, '', 'Members pay no dues.'),
    ...(dues
      ? [
          oneOf('set-by', 'Who sets the dues', byMembers ? 'members' : 'executive', {
            members: 'The members set the dues at a meeting once a year',
            executive: 'The executive committee sets the dues once a year',
          }),
          either('waived', 'Whether a member who asks can have them waived', waivable, ', and may waive them for any member who asks'),
        ]
      : []),
  ],
})
export const WHO_SETS_THE_DUES = whoSetsTheDues({ dues: true, byMembers: true, waivable: true })

/** Whether somebody is still a member: until they say otherwise, or fall behind for `lapse` months. */
export const leaving = (lapse: number): PermissionPolicy =>
  permission(
    {
      id: 'leaving',
      title: 'Leaving',
      topic: 'membership',
      purpose: 'So anyone can leave without a fuss, and the list of members stays true.',
      notes: `A member can leave at any time by telling any officer.${lapse > 0 ? ' Someone who falls behind is told first, and can catch up instead.' : ''}`,
      subject: 'A member',
      verb: 'is',
      action: 'still a member',
    },
    [
      {
        requirement: { id: 'staying', condition: all(fails('said-leaving')), reason: 'They have said that they are leaving.' },
        facts: [yesNo('said-leaving', 'the member has told an officer that they are leaving', 'the member has not told an officer that they are leaving')],
        met: { 'said-leaving': false },
        no: [{ id: 'moving-away', title: 'Told the secretary that they are moving away', facts: { 'said-leaving': true } }],
      },
      ...(lapse > 0
        ? [
            {
              requirement: { id: 'keeping-up', condition: all(lessThan('months-behind', lapse)), reason: `They have been out of good standing for ${months(lapse)}.` },
              facts: [duration('months-behind', 'the time the member has been out of good standing', 'months')],
              met: { 'months-behind': 0 },
              yes: [{ id: 'still-time', title: 'A little less than that, and catching up', facts: { 'months-behind': lapse - 0.5 } }],
              no: [{ id: 'gone-quiet', title: 'Out of good standing for exactly that long', facts: { 'months-behind': lapse } }],
            },
          ]
        : []),
    ],
    { id: 'keeps-up', title: 'A member who keeps up' }
  )
export const LEAVING = leaving(12)

/** What makes a decision to end a membership a fair one. */
export const aFairHearing = ({ hearing, secret }: { hearing: boolean; secret: boolean }): PermissionPolicy =>
  permission(
    {
      id: 'a-fair-hearing',
      title: 'A fair hearing',
      topic: 'membership',
      purpose: 'Losing a membership is the most a group can do to somebody, so it happens only after they have been told why, and heard.',
      notes: [hearing ? 'They can bring another member to speak for them.' : '', secret ? '' : 'The members vote by a show of hands.', 'What is said there stays there.'].filter(Boolean).join(' '),
      subject: 'A decision to end a membership',
      verb: 'is',
      action: 'fair',
    },
    [
      {
        requirement: { id: 'told', condition: all(holds('told-why')), reason: 'The member has to be told first, in writing, what they are said to have done.' },
        facts: [yesNo('told-why', 'the member was told in writing what they are said to have done', 'the member was not told in writing what they are said to have done')],
        met: { 'told-why': true },
        no: [{ id: 'never-told', title: 'Heard of it from somebody else', facts: { 'told-why': false } }],
      },
      ...(hearing
        ? [
            {
              requirement: { id: 'answered', condition: all(holds('could-answer')), reason: 'The member has to hear what is said about it, and be able to answer.' },
              facts: [yesNo('could-answer', 'the member could hear what was said about it, and answer it', 'the member could not hear what was said about it, or answer it')],
              met: { 'could-answer': true },
              no: [{ id: 'not-let-in', title: 'Waited outside while it was discussed', facts: { 'could-answer': false } }],
            },
          ]
        : []),
      {
        requirement: { id: 'only-members', condition: all(holds('only-members')), reason: 'Only members are there when it is decided.' },
        facts: [yesNo('only-members', 'only members were there when it was decided', 'somebody who is not a member was there when it was decided')],
        met: { 'only-members': true },
        no: [{ id: 'a-guest', title: 'A guest stayed in the room', facts: { 'only-members': false } }],
      },
      ...(secret
        ? [
            {
              requirement: { id: 'in-secret', condition: all(holds('voted-in-secret')), reason: 'The members vote on it on paper, in secret.' },
              facts: [yesNo('voted-in-secret', 'the members voted on paper, in secret', 'the members did not vote on paper, in secret')],
              met: { 'voted-in-secret': true },
              no: [{ id: 'hands', title: 'Decided by a show of hands', facts: { 'voted-in-secret': false } }],
            },
          ]
        : []),
    ],
    { id: 'as-it-should-be', title: 'Everything done as it should be' }
  )

/** What they are, and when they are paid until another policy says that: see `duesAlone`. */
export const DUES: StatementPolicy = {
  id: 'dues',
  title: 'Dues',
  topic: 'money',
  kind: 'statement',
  purpose: 'So every member knows what they pay, and when. The members set the dues once a year.',
  text: `Dues are {amount} a year for each member${WHEN_THEY_ARE_PAID}. ${JOINING_LATER}A member who finds the dues hard to pay can ask the members to waive them.`,
  terms: [sum('amount', 'What a member pays for a year', 20), oneOf('month', 'When they are paid', 'january', MONTH_NAMES)],
}

export const ENDING_A_MEMBERSHIP: PermissionPolicy = {
  id: 'ending-a-membership',
  title: 'Ending a membership',
  topic: 'membership',
  kind: 'permission',
  purpose:
    'Sometimes a member has to be asked to leave. It should be rare, never a surprise, and never decided without hearing them first.',
  notes: "What a group may do when it ends someone's membership, and what it has to tell them, can be set by law. Check what applies where you are.",
  subject: 'The members',
  action: "end someone's membership",
  facts: [
    duration('notice-given', 'the notice the member was given in writing', 'days'),
    yesNo('offered-hearing', 'the member was offered a hearing first, to give their side', 'the member was not offered a hearing first'),
    VOTES_FOR,
    VOTES_CAST,
  ],
  requirements: [
    { id: 'notice', condition: all(atLeast('notice-given', 30)) },
    { id: 'hearing', condition: all(holds('offered-hearing')) },
    { id: 'two-thirds', condition: all(share('votes-for', 'at-least', 2, 3, 'votes-cast')) },
  ],
  examples: [
    yes('told-and-heard', 'Told six weeks ahead, heard, and 10 of 12 agree', { 'notice-given': 42, 'offered-hearing': true, 'votes-for': 10, 'votes-cast': 12 }),
    yes('just-two-thirds', 'Exactly 30 days of notice, and 8 of 12 agree', { 'notice-given': 30, 'offered-hearing': true, 'votes-for': 8, 'votes-cast': 12 }),
    no('a-week', 'Told only a week before the meeting', 'notice', { 'notice-given': 7, 'offered-hearing': true, 'votes-for': 10, 'votes-cast': 12 }),
    no('no-hearing', 'Never offered a hearing', 'hearing', { 'notice-given': 30, 'offered-hearing': false, 'votes-for': 10, 'votes-cast': 12 }),
    no('split-meeting', 'Seven of 12 agree', 'two-thirds', { 'notice-given': 30, 'offered-hearing': true, 'votes-for': 7, 'votes-cast': 12 }),
  ],
}

export const ASKING_A_MEMBER_TO_LEAVE: Procedure = {
  id: 'asking-a-member-to-leave',
  title: 'Asking a member to leave',
  purpose: 'So that ending a membership is rare, fair, and never a surprise to the member.',
  trigger: 'A member raises a serious concern about another member, and talking it through has not worked',
  outcome: 'The member stays or leaves, knows why, and was heard either way',
  steps: [
    { id: 'raise', actor: 'Any member', action: 'writes to the president about the concern: what happened, and when', policies: [] },
    {
      id: 'tell',
      actor: 'The president',
      action: 'tells the member in writing what the concern is, and offers them a hearing, at least 30 days before the meeting that will decide',
      policies: [],
    },
    { id: 'hearing', actor: 'The member', action: 'gives their side at the hearing, if they want to, and may bring another member to speak for them', details: 'Only members are there, and what is said stays there.', policies: [] },
    {
      id: 'decide',
      actor: 'The members',
      action: 'decide at a meeting whether to end the membership',
      policies: [
        {
          policy: 'ending-a-membership',
          otherwise: 'The membership goes on. The same concern is not raised again unless something new happens.',
        },
      ],
    },
    { id: 'write', actor: 'The secretary', action: 'tells the member what was decided, in writing, within a week', policies: [] },
  ],
}

/** The fewest of so many that a share takes, in whole people. */
const fewest = (of: number, { numerator, denominator }: { numerator: number; denominator: number }, atLeast: boolean) =>
  atLeast ? Math.ceil((of * numerator) / denominator) : Math.floor((of * numerator) / denominator) + 1

/** What it takes to change the bylaws, as the rule kept with them has it: see `BylawsChanges`. */
export const changingTheBylaws = ({ noticeDays, votes, quorum, withoutNotice, consent, atMeeting }: BylawsChanges): PermissionPolicy => {
  // Of the members present, abstaining or not, as some bylaws count it, rather than of the votes cast: as many there as a quorum takes.
  const present = votes.of === 'present'
  const entitled = 30
  const cast = present && quorum ? Math.max(12, fewest(entitled, quorum, true)) : 12
  const takingPart = count('members-taking-part', 'the number of members who took part in the vote, abstaining or not')
  const needed = fewest(cast, votes, votes.atLeast)
  // Enough of everybody does without the notice, and without any other share.
  const enough = withoutNotice && { unless: all(share('votes-for', 'more-than', withoutNotice.numerator, withoutNotice.denominator, 'voting-members')) }
  const most = withoutNotice ? fewest(entitled, withoutNotice, false) : 0
  const there = quorum ? fewest(entitled, quorum, true) : 0
  const parts: Part[] = [
    ...(noticeDays > 0
      ? [
          {
            requirement: { id: 'notice', condition: all(atLeast('change-notice', noticeDays)), ...enough, reason: `Every member has to see the change, word for word, ${days(noticeDays)} before the meeting. Decide it at a later one.` },
            facts: [duration('change-notice', 'the time every member had the change, word for word, before the meeting', 'days'), ...(withoutNotice ? [VOTES_FOR, VOTING_MEMBERS] : [])],
            met: { 'change-notice': noticeDays + 7, ...(withoutNotice ? { 'voting-members': entitled } : {}) },
            yes: [
              { id: 'on-the-day', title: `Sent out exactly ${days(noticeDays)} ahead`, facts: { 'change-notice': noticeDays } },
              ...(withoutNotice
                ? [{ id: 'most-of-everyone', title: `Thought of at the meeting, and ${most} of all ${entitled} members vote for it`, facts: { 'change-notice': 0, 'votes-for': most, ...(present ? { 'members-taking-part': Math.max(most, there) } : { 'votes-cast': most, ...(quorum ? { 'members-taking-part': Math.max(most, there) } : {}) }) } }]
                : []),
            ],
            no: [{ id: 'a-day-late', title: 'Sent out a day too late', facts: { 'change-notice': noticeDays - 1 } }],
          },
        ]
      : []),
    {
      requirement: { id: 'votes', condition: all(share('votes-for', votes.atLeast ? 'at-least' : 'more-than', votes.numerator, votes.denominator, present ? 'members-taking-part' : 'votes-cast')), ...(noticeDays > 0 ? enough : {}) },
      facts: present ? [VOTES_FOR, takingPart] : [VOTES_FOR, VOTES_CAST],
      // Of everyone there, only as many for it as it takes: everyone, where so many take part, would be enough to do without the notice.
      met: present ? { 'votes-for': needed, 'members-taking-part': cast } : { 'votes-for': cast, 'votes-cast': cast },
      yes: [{ id: 'just-enough', title: `${needed} of ${cast} vote for it`, facts: { 'votes-for': needed } }],
      no: [{ id: 'not-enough', title: `${needed - 1} of ${cast} vote for it`, facts: { 'votes-for': needed - 1 } }],
    },
    ...(quorum
      ? [
          {
            requirement: { id: 'quorum', condition: all(share('members-taking-part', 'at-least', quorum.numerator, quorum.denominator, 'voting-members')), reason: 'Too few of the members took part for it to count.' },
            facts: present ? [VOTING_MEMBERS] : [takingPart, VOTING_MEMBERS],
            met: { 'members-taking-part': Math.max(cast, there), 'voting-members': entitled },
            no: [{ id: 'too-few', title: `Only ${there - 1} of ${entitled} members take part, and all of them agree`, facts: { 'members-taking-part': there - 1, 'votes-for': Math.min(cast, there - 1), ...(present ? {} : { 'votes-cast': Math.min(cast, there - 1) }) } }],
          },
        ]
      : []),
    ...(consent
      ? [
          {
            requirement: { id: 'consent', condition: all(holds('other-organization-agreed')), reason: `${capitalize(consent)} has to agree to it as well, in writing.` },
            facts: [yesNo('other-organization-agreed', agreedBy(consent), `${consent} has not agreed to it in writing`)],
            met: { 'other-organization-agreed': true },
            no: [{ id: 'not-agreed-to', title: `Everyone is for it, and ${consent} has not agreed`, facts: { 'other-organization-agreed': false } }],
          },
        ]
      : []),
    ...(atMeeting === 'as-sent'
      ? [
          {
            // Enough of everybody does without having been sent it, and so without its having been these words.
            requirement: { id: 'as-sent', condition: all(holds(AS_SENT)), ...(noticeDays > 0 ? enough : {}), reason: 'It is voted on word for word as it was sent out. If the words change, it is sent out again, and decided at a later meeting.' },
            facts: [yesNo(AS_SENT, 'it is voted on word for word as it was sent out', 'its words were changed after it was sent out')],
            met: { [AS_SENT]: true },
            no: [{ id: 'changed-at-the-meeting', title: 'Everyone is for it, and its words are not those that were sent out', facts: { [AS_SENT]: false } }],
          },
        ]
      : []),
  ]
  return permission(
    {
      id: 'changing-the-bylaws',
      title: 'Changing the bylaws',
      topic: 'amendments',
      purpose:
        'The bylaws are what every member agreed to when they joined, so changing them takes more than an everyday decision: time to read the change, and more of the members behind it.',
      notes: `Any member can propose a change, in writing, word for word.${noticeDays > 0 ? '' : ' It is sent to every member before the meeting that decides it.'}${atMeeting === undefined ? '' : ` ${atMeeting === 'within' ? WITHIN : 'At the meeting it is voted on as it was sent. If the words change, it is sent out again.'}`} A change is decided under the bylaws as they are on the day, never under the change being proposed, and takes effect as soon as it passes, unless it says when. The policies and procedures change more easily, as they themselves say.`,
      subject: 'The members',
      action: 'change these bylaws',
    },
    parts,
    { id: 'everyone-agrees', title: 'Sent out in good time, and everyone agrees' }
  )
}

const THERE = {
  within: 'It can be changed there, as long as that goes no further than what was sent out: dues that were to go up by $10 can go up by $5, and not by $20. Anything past that is a new proposal, and needs its own notice.',
  'as-sent': 'It is voted on there as it was sent out. If the talk changes the words, those are a new proposal, and need their own notice.',
}

const proposingAChange = (atMeeting: keyof typeof THERE): Procedure => ({
  id: 'proposing-a-change-to-the-bylaws',
  title: 'Proposing a change to the bylaws',
  purpose: 'So every member sees a change to the bylaws, word for word, before it is decided.',
  trigger: 'A member wants to change the bylaws',
  outcome: 'The bylaws are changed or stay as they were, and every member has the current ones',
  steps: [
    { id: 'write', actor: 'The member', action: 'writes the change down word for word, with a few lines on why', policies: [] },
    { id: 'send', actor: 'The secretary', action: 'sends it to every member, with the notice the bylaws ask for', policies: [] },
    {
      id: 'discuss',
      actor: 'The members',
      action: 'talk it through at the members’ meeting it was sent out for',
      details: THERE[atMeeting],
      policies: [],
    },
    {
      id: 'vote',
      actor: 'The members present',
      action: 'vote on it at that meeting',
      policies: [{ policy: 'changing-the-bylaws', otherwise: 'The bylaws stay as they are. The change can come back later.' }],
    },
    { id: 'update', actor: 'The secretary', action: 'updates the bylaws, dated, and sends every member the new version', policies: [] },
  ],
})

/** The numbers that are kept with the bylaws, with what counts of the meeting itself, for a rule that says so. */
const saying = (changes: BylawsChanges, atMeeting: BylawsChanges['atMeeting']) => ({ ...changes, atMeeting: atMeeting ?? ('as-sent' as const) })

export const WHAT_THE_BYLAWS_STAND_ON: StatementPolicy = {
  id: 'what-the-bylaws-stand-on',
  title: 'What the bylaws stand on',
  topic: 'other',
  kind: 'statement',
  purpose: 'So that when two documents seem to say different things, everyone knows which one counts.',
  notes:
    'Not every group is incorporated, and what incorporation means differs from place to place. A group that is not incorporated starts with its bylaws. None of this is legal advice: check what applies where you are.',
  text: 'Where two of these disagree, the one that comes first wins, and the other is changed to match as soon as it can be: {order}. What has always been done counts only where none of them says otherwise.',
  terms: [
    listOf('order', 'What comes before what', [
      { id: 'the-law', label: 'the law where the group is' },
      { id: 'articles-of-incorporation', label: 'the group’s articles of incorporation, which made it a legal body' },
      { id: 'bylaws', label: 'these bylaws' },
      { id: 'rules-of-order', label: 'any rules of order the members have made for their meetings' },
      { id: 'parliamentary-authority', label: 'the book their meetings go by, if these bylaws name one' },
      { id: 'policies-and-procedures', label: 'the policies and procedures' },
    ]),
  ],
}

const CHANGING_THEM = { article: 'About these bylaws', sections: [{ id: 'changing-the-bylaws', title: 'Changing the bylaws', policy: 'changing-the-bylaws' }] }

const GOOD_STANDING: Written = {
  procedures: [],
  policies: [MEMBER_IN_GOOD_STANDING, WHO_SETS_THE_DUES, WHO_MAY_VOTE, DUES],
  bylaws: {
    article: 'Membership',
    sections: [
      { id: 'member-in-good-standing', title: 'A member in good standing', policy: 'member-in-good-standing' },
      { id: 'who-sets-the-dues', title: 'Who sets the dues', policy: 'who-sets-the-dues' },
      { id: 'who-may-vote', title: 'Who may vote', policy: 'who-may-vote' },
    ],
  },
}

export const BYLAWS_STARTERS: Starter[] = [
  asked({
    id: 'who-belongs',
    stage: 'bylaws',
    title: 'Who belongs',
    description:
      'How someone becomes a member, from asking to join to their first day. The steps follow what your bylaws ask of somebody who wants to join.',
    topic: 'membership',
    chapter: 'Membership',
    questions: [
      { id: 'greeter', kind: 'text', who: true, label: 'Who answers someone who asks to join?', value: 'the secretary' },
      { id: 'within', kind: 'number', label: 'How soon do they hear back?', unit: 'days', min: 1, max: 60, value: 7 },
      {
        id: 'first',
        kind: 'several',
        label: 'What happens once they are a member?',
        options: options({
          listed: 'They go on the list of members, and in the group chat or on the mailing list',
          read: 'They get the bylaws and the policies to read',
          buddy: 'They meet a member they can ask anything',
          tour: 'Someone shows them around',
        }),
        value: ['listed', 'read'],
      },
    ],
    fill: (answers, { policies }) => {
      const rule = Object.hasOwn(policies, 'becoming-a-member') ? policies['becoming-a-member'] : BECOMING_A_MEMBER
      return {
        procedures: [someoneAsksToJoin({ greeter: answers.text('greeter'), within: answers.number('within'), first: answers.several('first') as Joining['first'] }, rule)],
        policies: [BECOMING_A_MEMBER],
        bylaws: { article: 'Membership', sections: [{ id: 'becoming-a-member', title: 'Becoming a member', policy: 'becoming-a-member' }] },
      }
    },
  }),
  {
    id: 'good-standing',
    stage: 'bylaws',
    title: 'Good standing, and who may vote',
    description:
      'What a member keeps up to be in good standing, and who votes at meetings. The bylaws say who sets the dues; the policies say what they are.',
    topic: 'membership',
    chapter: 'Membership',
    ...GOOD_STANDING,
    // It asks nothing, and yet it goes by what there is: where the group says already how the dues are paid, and what a newcomer pays, they are only how much here.
    fill: (_, known) => ({ ...GOOD_STANDING, policies: GOOD_STANDING.policies.map((policy) => (policy === DUES ? duesAlone(DUES, known) : policy)) }),
  },
  {
    id: 'membership-ends',
    stage: 'bylaws',
    title: 'When membership ends',
    description:
      'How a member leaves, and how, rarely, the members can end someone’s membership: with notice, a hearing first, and two-thirds of the votes.',
    topic: 'membership',
    chapter: 'Membership',
    procedures: [ASKING_A_MEMBER_TO_LEAVE],
    policies: [LEAVING, ENDING_A_MEMBERSHIP],
    bylaws: {
      article: 'Membership',
      sections: [
        { id: 'leaving', title: 'Leaving', policy: 'leaving' },
        { id: 'ending-a-membership', title: 'Ending a membership', policy: 'ending-a-membership' },
      ],
    },
  },
  {
    id: 'bylaws-changes',
    stage: 'bylaws',
    title: 'Changing the bylaws',
    description:
      'How a change to the bylaws is proposed and decided, using the notice and the share of the votes kept with the bylaws themselves.',
    topic: 'amendments',
    chapter: 'These documents',
    // By the rule that is kept with the bylaws, which is what counts.
    fill: (_, { bylaws = emptyHandbook().bylaws, policies }) => {
      const changes = saying(bylaws.changes, saidAtMeeting({ ...emptyHandbook(), bylaws, policies }))
      return { procedures: [proposingAChange(changes.atMeeting)], policies: [changingTheBylaws(changes)], bylaws: CHANGING_THEM }
    },
    procedures: [proposingAChange('as-sent')],
    policies: [changingTheBylaws(saying(emptyHandbook().bylaws.changes, undefined))],
    bylaws: CHANGING_THEM,
  },
  {
    id: 'what-these-stand-on',
    stage: 'bylaws',
    title: 'What the bylaws stand on',
    description:
      'Which document wins when two disagree: the law, the articles of incorporation, the bylaws, the rules of order, and then the policies and procedures.',
    topic: 'other',
    procedures: [],
    policies: [WHAT_THE_BYLAWS_STAND_ON],
    bylaws: {
      article: 'About these bylaws',
      sections: [{ id: 'what-the-bylaws-stand-on', title: 'What the bylaws stand on', policy: 'what-the-bylaws-stand-on' }],
    },
  },
  RULES_OF_ORDER_STARTER,
]
