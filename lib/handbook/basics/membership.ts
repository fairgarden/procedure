import type { Basic } from '../basics.ts'
import type { PermissionPolicy, Policy, StatementPolicy } from '../model.ts'
import { aFairHearing, BECOMING_A_MEMBER, ENDING_A_MEMBERSHIP, leaving, MEMBER_IN_GOOD_STANDING, WHO_MAY_VOTE, whoSetsTheDues } from '../library/bylaws.ts'
import { IN_GOOD_STANDING, TIME_SINCE_JOINED, VOTES_CAST, VOTES_FOR } from '../library/facts.ts'
import { all, atLeast, holds, yesNo } from '../library/helpers.ts'
import { words } from '../library/terms.ts'
import { always, SHARES, days, enough, factIn, inWords, months, options, permission, sentence, shareTest, type Part, type ShareName } from './write.ts'

/**
 * The basics about members: what the group is for, who belongs, who is in
 * good standing and votes, and how membership ends.
 */

export const NAME_AND_PURPOSE_BASIC: Basic = {
  id: 'name_and_purpose',
  title: 'Name and purpose',
  asks: 'What is the group called, what is it for, and who does it serve?',
  why: 'A group that has not written down what it is for drifts, and ends up arguing over whether something is any of its business.',
  questions: [
    {
      id: 'name',
      kind: 'text',
      label: 'What is the group called?',
      note: 'As it appears on anything the group has signed or filed. Left empty, the name the documents have now stays.',
      optional: true,
      example: 'Maple Street Community Garden',
      value: '',
    },
    {
      id: 'purpose',
      kind: 'text',
      label: 'What is it for, in a sentence or two?',
      lines: 3,
      value: 'To bring neighbors together to look after a shared space, and to share the work and what comes of it.',
    },
    { id: 'serves', kind: 'text', optional: true, label: 'Who does it serve?', value: 'Everyone who lives nearby, whoever they are.' },
  ],
  build(answers) {
    const name = answers.text('name')
    const policy: StatementPolicy = {
      id: 'name_and_purpose',
      title: 'Name and purpose',
      topic: 'membership',
      kind: 'statement',
      purpose: 'So everyone knows what the group is for, and can tell whether something is its business.',
      text: [
        name ? 'The group is called {name}.' : '',
        'Its purpose: {purpose}',
        answers.text('serves') ? 'It serves: {serves}' : '',
        'It is run by its members for its purpose, and not for anyone’s profit: whatever it has or earns goes to its purpose, never to its members.',
      ]
        .filter(Boolean)
        .join('\n\n'),
      terms: [
        ...(name ? [words('name', 'What the group is called', name.replace(/\.$/, ''))] : []),
        words('purpose', 'What it is for', sentence(answers.text('purpose'))),
        ...(answers.text('serves') ? [words('serves', 'Who it serves', sentence(answers.text('serves')))] : []),
      ],
    }
    return {
      article: 'Name and purpose',
      sections: [{ id: 'name_and_purpose', title: 'Name and purpose', policy: 'name_and_purpose' }],
      policies: [policy],
      ...(name ? { organization: { name } } : {}),
    }
  },
  policies: ['name_and_purpose'],
  prompts: [
    'Its name, exactly as on anything it has signed or filed',
    'What it is for, in a sentence or two',
    'Who it serves',
    'That it is not run for anyone’s profit',
    'Where it is based, if that matters to what it does',
  ],
}

const VOUCHED = yesNo('vouched_by_member', 'a member has vouched for the applicant', 'no member has vouched for the applicant')
const WELCOMED_AT_A_MEETING = yesNo(
  'welcomed_at_a_meeting',
  'the members have agreed at a meeting to welcome the applicant',
  'the members have not agreed at a meeting to welcome the applicant'
)
const COMMITTEE_WELCOMED = yesNo(
  'committee_welcomed',
  'the membership committee has agreed to welcome the applicant',
  'the membership committee has not agreed to welcome the applicant'
)

const reasonOf = (policy: PermissionPolicy, id: string) => policy.requirements.find((requirement) => requirement.id === id)?.reason

export const WHO_BELONGS_BASIC: Basic = {
  id: 'who_belongs',
  title: 'Who belongs',
  asks: 'Who can become a member, and who says yes?',
  why: 'Without it, membership is whatever whoever is there that day thinks it is, and someone is always turned away, or let in, unfairly.',
  questions: [
    {
      id: 'age',
      more: true,
      kind: 'number',
      label: 'How old does someone have to be to join?',
      unit: 'years',
      note: 'Someone younger can still join along with a parent or guardian who is a member. With 0, there is no age at all.',
      min: 0,
      max: 21,
      value: 18,
    },
    {
      id: 'hours',
      kind: 'number',
      label: 'How many hours does someone volunteer before they join?',
      unit: 'hours',
      note: 'With 0, nobody has to volunteer first.',
      min: 0,
      max: 100,
      value: 10,
    },
    {
      id: 'first',
      kind: 'several',
      label: 'What else does someone do before they join?',
      options: options({
        mentor: 'Talk with a mentor about how the group works',
        orientation: 'Come to an orientation',
        vouched: 'Have a member vouch for them',
      }),
      value: ['mentor', 'orientation'],
    },
    {
      id: 'decides',
      kind: 'choice',
      label: 'Who says yes?',
      options: options({
        members: 'The members, at a meeting',
        committee: 'A membership committee',
        nobody: ['Nobody: anyone who has done all this is a member', 'Quickest, and nobody is turned away by a vote; but the members never meet them first.'],
      }),
      value: 'members',
    },
  ],
  build(answers) {
    const age = answers.number('age')
    const hours = answers.number('hours')
    const first = answers.several('first')
    const decides = answers.choice('decides')
    const parts: Part[] = []
    if (age > 0) {
      parts.push({
        requirement: {
          id: 'old_enough',
          condition: all(atLeast('applicant_age', age)),
          unless: all(holds('guardian_is_member')),
          reason: reasonOf(BECOMING_A_MEMBER, 'old_enough'),
        },
        facts: [factIn(BECOMING_A_MEMBER, 'applicant_age'), factIn(BECOMING_A_MEMBER, 'guardian_is_member')],
        met: { applicant_age: age + 16, guardian_is_member: false },
        yes: [
          { id: 'just_old_enough', title: `An applicant who turned ${age} last week`, facts: { applicant_age: age } },
          { id: 'with_a_parent', title: `An applicant of ${age - 1} whose parent is a member`, facts: { applicant_age: age - 1, guardian_is_member: true } },
        ],
        no: [{ id: 'turns_tomorrow', title: `An applicant who turns ${age} tomorrow`, facts: { applicant_age: age - 1 } }],
      })
    }
    if (hours > 0) {
      parts.push({
        requirement: { id: 'volunteered', condition: all(atLeast('applicant_hours', hours)), reason: reasonOf(BECOMING_A_MEMBER, 'volunteered') },
        facts: [factIn(BECOMING_A_MEMBER, 'applicant_hours')],
        met: { applicant_hours: hours * 2 },
        yes: [{ id: 'hours_done', title: `Has volunteered exactly ${hours} hours`, facts: { applicant_hours: hours } }],
        no: [{ id: 'hours_short', title: `Keen, but ${hours - 1} hours in`, facts: { applicant_hours: hours - 1 } }],
      })
    }
    if (first.includes('mentor')) {
      parts.push({
        requirement: { id: 'mentor', condition: all(holds('talked_with_mentor')), reason: reasonOf(BECOMING_A_MEMBER, 'mentor') },
        facts: [factIn(BECOMING_A_MEMBER, 'talked_with_mentor')],
        met: { talked_with_mentor: true },
        no: [{ id: 'no_mentor_yet', title: 'Has not had the talk with a mentor yet', facts: { talked_with_mentor: false } }],
      })
    }
    if (first.includes('orientation')) {
      parts.push({
        requirement: { id: 'orientation', condition: all(holds('went_to_orientation')), reason: 'Come to an orientation first.' },
        facts: [factIn(BECOMING_A_MEMBER, 'went_to_orientation')],
        met: { went_to_orientation: true },
        no: [{ id: 'missed_orientation', title: 'Missed the orientation', facts: { went_to_orientation: false } }],
      })
    }
    if (first.includes('vouched')) {
      parts.push({
        requirement: { id: 'vouched', condition: all(holds('vouched_by_member')), reason: 'Ask a member who knows you to vouch for you.' },
        facts: [VOUCHED],
        met: { vouched_by_member: true },
        no: [{ id: 'nobody_vouches', title: 'New to the area, and nobody knows them yet', facts: { vouched_by_member: false } }],
      })
    }
    if (decides === 'members') {
      parts.push({
        requirement: {
          id: 'welcomed',
          condition: all(holds('welcomed_at_a_meeting')),
          reason: 'The members have not welcomed you at a meeting yet. You are on the agenda of the next one.',
        },
        facts: [WELCOMED_AT_A_MEETING],
        met: { welcomed_at_a_meeting: true },
        no: [{ id: 'meeting_next_week', title: 'Ready, but the meeting is next week', facts: { welcomed_at_a_meeting: false } }],
      })
    } else if (decides === 'committee') {
      parts.push({
        requirement: { id: 'welcomed', condition: all(holds('committee_welcomed')), reason: 'The membership committee has not met you yet.' },
        facts: [COMMITTEE_WELCOMED],
        met: { committee_welcomed: true },
        no: [{ id: 'committee_next_week', title: 'Ready, but the membership committee meets next week', facts: { committee_welcomed: false } }],
      })
    }
    const described = {
      id: 'becoming_a_member',
      title: 'Becoming a member',
      topic: 'membership' as const,
      purpose: 'Members decide together how the group is run, so the group should know them, and they the group, before they join.',
      notes: BECOMING_A_MEMBER.notes,
    }
    const policy: Policy =
      parts.length === 0
        ? always({ ...described, subject: 'Anyone who asks', action: 'become a member' })
        : permission({ ...described, subject: 'An applicant', action: 'become a member' }, parts, {
            id: 'ready',
            title: 'Someone who has done everything asked',
          })
    return {
      article: 'Membership',
      sections: [{ id: 'becoming_a_member', title: 'Becoming a member', policy: 'becoming_a_member' }],
      policies: [policy],
    }
  },
  policies: ['becoming_a_member'],
  prompts: [
    'Whether there is an age to join, and how a younger person can',
    'What someone does before they join: volunteering, an orientation, a talk',
    'Who says yes, and how quickly',
    'What someone is told if the answer is not yet',
    'That nobody is turned away for who they are',
  ],
}

export const GOOD_STANDING_BASIC: Basic = {
  id: 'good_standing',
  title: 'Good standing and voting',
  asks: 'What does a member keep up, and when may they vote?',
  why: 'Without it, nobody can say who may vote, and a close vote ends in an argument about who should have been counted.',
  questions: [
    { id: 'dues', kind: 'choice', label: 'Do members pay dues?', note: 'With dues, a member who is behind on them cannot vote. Robert’s Rules lets them, unless the bylaws say otherwise, as these then will.', options: options({ yes: 'Yes, once a year', no: 'No dues' }), value: 'yes' },
    {
      id: 'dues_set_by',
      more: true,
      kind: 'choice',
      label: 'Who sets the dues?',
      note: 'What they are goes in the policies and procedures, where it is easy to change.',
      options: options({ members: 'The members, at a meeting once a year', executive: 'The executive committee, once a year' }),
      value: 'members',
    },
    {
      id: 'waivable',
      more: true,
      kind: 'choice',
      label: 'Can a member who finds the dues hard to pay have them waived?',
      options: options({ yes: 'Yes, just by asking', no: 'No' }),
      value: 'yes',
    },
    {
      id: 'hours',
      kind: 'number',
      label: 'How many hours a year does a member volunteer?',
      unit: 'hours',
      note: 'With 0, nobody has to.',
      min: 0,
      max: 100,
      value: 12,
    },
    {
      id: 'wait',
      more: true,
      kind: 'number',
      label: 'How long is someone a member before they may vote?',
      unit: 'months',
      note: 'With 0, from the day they join, as Robert’s Rules has it. Waiting a little stops a meeting being packed with people who joined last week.',
      min: 0,
      max: 24,
      value: 0,
    },
  ],
  build(answers) {
    const dues = answers.choice('dues') === 'yes'
    const byMembers = answers.choice('dues_set_by') === 'members'
    const waivable = answers.choice('waivable') === 'yes'
    const hours = answers.number('hours')
    const wait = answers.number('wait')

    const waived = byMembers
      ? factIn(MEMBER_IN_GOOD_STANDING, 'dues_waived')
      : yesNo(
          'dues_waived_by_executive',
          "the executive committee waived this year's dues for the member",
          "the executive committee did not waive this year's dues for the member"
        )
    const standing: Part[] = []
    if (dues) {
      standing.push({
        requirement: {
          id: 'dues',
          condition: all(holds('dues_paid')),
          ...(waivable ? { unless: all(holds(waived.id)) } : {}),
          reason: waivable ? "This year's dues are not paid yet. If they are hard to pay, ask: they can be waived, and nobody has to say why." : "This year's dues are not paid yet.",
        },
        facts: [factIn(MEMBER_IN_GOOD_STANDING, 'dues_paid'), ...(waivable ? [waived] : [])],
        met: { dues_paid: true, ...(waivable ? { [waived.id]: false } : {}) },
        yes: waivable ? [{ id: 'waived_this_year', title: 'Could not afford the dues this year, and had them waived', facts: { dues_paid: false, [waived.id]: true } }] : [],
        no: [{ id: 'forgot_dues', title: 'Forgot to pay this year', facts: { dues_paid: false } }],
      })
    }
    if (hours > 0) {
      standing.push({
        requirement: { id: 'hours', condition: all(atLeast('member_hours', hours)), reason: 'Volunteer a little more this year. Any task counts: ask what needs doing.' },
        facts: [factIn(MEMBER_IN_GOOD_STANDING, 'member_hours')],
        met: { member_hours: hours + 20 },
        yes: [{ id: 'exactly_enough', title: `Exactly ${hours} hours this year`, facts: { member_hours: hours } }],
        no: [{ id: 'busy_year', title: `A busy year: ${hours - 1} hours`, facts: { member_hours: hours - 1 } }],
      })
    }
    const describedStanding = {
      id: 'member_in_good_standing',
      title: 'A member in good standing',
      topic: 'membership' as const,
      purpose: MEMBER_IN_GOOD_STANDING.purpose,
    }
    const goodStanding: Policy =
      standing.length === 0
        ? always({ ...describedStanding, subject: 'Every member', verb: 'is', action: 'in good standing' })
        : permission({ ...describedStanding, subject: 'A member', verb: 'is', action: 'in good standing' }, standing, {
            id: 'keeping_up',
            title: 'Keeping up with everything',
          })

    const whoSets = whoSetsTheDues({ dues, byMembers, waivable })

    const voting: Part[] = [
      {
        requirement: { id: 'good_standing', condition: all(holds('in_good_standing')), reason: reasonOf(WHO_MAY_VOTE, 'good_standing') },
        facts: [IN_GOOD_STANDING],
        met: { in_good_standing: true },
        no: [{ id: 'lapsed', title: 'A long-time member who has let things lapse this year', facts: { in_good_standing: false } }],
      },
    ]
    if (wait > 0) {
      voting.push({
        requirement: {
          id: 'been_a_member',
          condition: all(atLeast('time_since_joined', wait)),
          reason: `New members vote once they have been members for ${months(wait)}.`,
        },
        facts: [TIME_SINCE_JOINED],
        met: { time_since_joined: wait + 36 },
        yes: [{ id: 'just_long_enough', title: `Joined exactly ${months(wait)} ago`, facts: { time_since_joined: wait } }],
        no: [
          {
            id: 'just_joined',
            title: wait > 1 ? `Joined ${months(wait - 1)} and two weeks ago` : 'Joined two weeks ago',
            facts: { time_since_joined: wait - 0.5 },
          },
        ],
      })
    }
    const mayVote = permission(
      { id: 'who_may_vote', title: 'Who may vote', topic: 'voting', purpose: WHO_MAY_VOTE.purpose, subject: 'A member', action: 'vote at a meeting' },
      voting,
      { id: 'long_time_member', title: 'A member of three years, in good standing' }
    )

    return {
      article: 'Membership',
      sections: [
        { id: 'member_in_good_standing', title: 'A member in good standing', policy: 'member_in_good_standing' },
        { id: 'who_sets_the_dues', title: 'Who sets the dues', policy: 'who_sets_the_dues' },
        { id: 'who_may_vote', title: 'Who may vote', policy: 'who_may_vote' },
      ],
      policies: [goodStanding, whoSets, mayVote],
    }
  },
  policies: ['member_in_good_standing', 'who_may_vote', 'who_sets_the_dues'],
  prompts: [
    'Whether members pay dues, and who sets them',
    'What happens when someone cannot afford them',
    'Whether members volunteer some hours a year',
    'How long someone is a member before they vote',
    'What good standing lets a member do',
  ],
}

export const MEMBERSHIP_ENDS_BASIC: Basic = {
  id: 'membership_ends',
  title: 'When membership ends',
  asks: 'How does someone stop being a member, and how can the members end it?',
  why: 'Ending someone’s membership is the hardest thing a group does. Deciding how in the middle of a falling-out makes it unfair, or makes it look so.',
  questions: [
    {
      id: 'lapse',
      kind: 'number',
      label: 'After how long out of good standing does a membership end on its own?',
      unit: 'months',
      note: 'With 0, it never ends on its own: only when the member leaves, or the members end it.',
      min: 0,
      max: 36,
      value: 12,
    },
    {
      id: 'notice',
      more: true,
      kind: 'number',
      label: 'How long before the meeting is the member told, in writing, why?',
      unit: 'days',
      note: 'About 30 gives somebody time to prepare an answer.',
      min: 0,
      max: 60,
      value: 30,
    },
    {
      id: 'hearing',
      more: true,
      kind: 'choice',
      label: 'Is the member offered a hearing first?',
      options: options({ yes: ['Yes', 'They hear what is said, can answer it, and can bring another member to speak for them.'], no: 'No' }, 'yes'),
      value: 'yes',
    },
    {
      id: 'ballot',
      more: true,
      kind: 'choice',
      label: 'How do the members vote on it?',
      options: options({ secret: ['On paper, in secret', 'So that nobody has to vote against a neighbor in front of them.'], hands: 'By a show of hands' }, 'secret'),
      value: 'secret',
    },
    {
      id: 'share',
      kind: 'choice',
      label: 'How many of the votes does it take?',
      options: options({ majority: SHARES.majority.label, two_thirds: SHARES.two_thirds.label, three_quarters: SHARES.three_quarters.label }, 'two_thirds'),
      value: 'two_thirds',
    },
  ],
  build(answers) {
    const lapse = answers.number('lapse')
    const notice = answers.number('notice')
    const hearing = answers.choice('hearing') === 'yes'
    const share = answers.choice('share') as ShareName
    const secret = answers.choice('ballot') === 'secret'

    const cast = 12
    const needed = enough(share, cast)
    const parts: Part[] = []
    if (notice > 0) {
      parts.push({
        requirement: { id: 'notice', condition: all(atLeast('notice_given', notice)) },
        facts: [factIn(ENDING_A_MEMBERSHIP, 'notice_given')],
        met: { notice_given: notice + 14 },
        yes: [{ id: 'notice_on_time', title: `Told exactly ${days(notice)} ahead`, facts: { notice_given: notice } }],
        no: [{ id: 'notice_late', title: `Told only ${days(notice - 1)} ahead`, facts: { notice_given: notice - 1 } }],
      })
    }
    if (hearing) {
      parts.push({
        requirement: { id: 'hearing', condition: all(holds('offered_hearing')) },
        facts: [factIn(ENDING_A_MEMBERSHIP, 'offered_hearing')],
        met: { offered_hearing: true },
        no: [{ id: 'no_hearing', title: 'Never offered a hearing', facts: { offered_hearing: false } }],
      })
    }
    parts.push({
      requirement: { id: 'votes', condition: all(shareTest('votes_for', share, 'votes_cast')) },
      facts: [VOTES_FOR, VOTES_CAST],
      met: { votes_for: cast, votes_cast: cast },
      yes: [{ id: 'just_enough', title: `${needed} of ${cast} agree`, facts: { votes_for: needed } }],
      no: [{ id: 'not_enough', title: `${needed - 1} of ${cast} agree`, facts: { votes_for: needed - 1 } }],
    })
    const ending = permission(
      {
        id: 'ending_a_membership',
        title: 'Ending a membership',
        topic: 'membership',
        purpose: ENDING_A_MEMBERSHIP.purpose,
        notes: ENDING_A_MEMBERSHIP.notes,
        subject: 'The members',
        action: "end someone's membership",
      },
      parts,
      { id: 'everyone_agrees', title: `Every one of the ${inWords(cast)} who vote agrees` }
    )
    return {
      article: 'Membership',
      sections: [
        { id: 'leaving', title: 'Leaving', policy: 'leaving' },
        { id: 'a_fair_hearing', title: 'A fair hearing', policy: 'a_fair_hearing' },
        { id: 'ending_a_membership', title: 'Ending a membership', policy: 'ending_a_membership' },
      ],
      policies: [leaving(lapse), aFairHearing({ hearing, secret }), ending],
    }
  },
  policies: ['ending_a_membership'],
  more: ['leaving', 'a_fair_hearing'],
  prompts: [
    'How a member leaves',
    'Whether a membership ends on its own when someone stops keeping up',
    'How much notice someone gets, and why, before the members decide',
    'Whether they are heard first, and can bring someone',
    'How many of the votes it takes',
  ],
}

