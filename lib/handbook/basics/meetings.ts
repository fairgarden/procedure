import type { Basic } from '../basics.ts'
import type { ChoicePolicy, PermissionPolicy, StatementPolicy } from '../model.ts'
import { MEMBERS_PRESENT, VOTES_AGAINST, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from '../library/facts.ts'
import { all, answer, fails, holds, moreThanFact, share } from '../library/helpers.ts'
import { DECIDING_AT_A_MEETING, DECIDING_WITH_FEWER, DECIDING_WITH_THE_COMMITTEE, WEEKDAYS, whenTheMembersMeet, type MeetingDay } from '../library/meeting.ts'
import { TAKING_PART_IN_A_DECISION } from '../library/officers.ts'
import { CHANGING_A_DECISION } from '../library/order.ts'
import { either, oneOf } from '../library/terms.ts'
import { capitalize, days, enough, factIn, options, permission, phrase, shareTest, type Part, type ShareName } from './write.ts'
import { wholeFor } from '../numbers.ts'

/**
 * The basics about meeting: when the members meet, what it takes to decide
 * something there, and stepping back from a decision.
 */

export const MEETINGS_BASIC: Basic = {
  id: 'meetings',
  title: 'Meetings',
  asks: 'How often do the members meet, and how?',
  why: 'Without a fixed day, every meeting has to be arranged, people miss the ones that matter, and nobody is sure what was decided.',
  questions: [
    {
      id: 'often',
      kind: 'choice',
      label: 'How often do the members meet?',
      options: options({ monthly: 'Every month', every_two_months: 'Every two months', quarterly: 'Four times a year', yearly: 'Once a year' }),
      value: 'monthly',
    },
    {
      id: 'week',
      kind: 'choice',
      label: 'In which week of the month?',
      note: 'A fixed weekday, like “the first Tuesday”, is easy to remember. A date like the 2nd falls on a different day every month, and “the second or third Tuesday” leaves people guessing.',
      options: options({ first: 'The first', second: 'The second', third: 'The third', fourth: 'The fourth', last: 'The last' }),
      value: 'first',
    },
    { id: 'day', kind: 'choice', label: 'On which day of the week?', options: options(WEEKDAYS), value: 'tuesday' },
    {
      id: 'notice',
      more: true,
      kind: 'number',
      label: 'How long before a meeting are members told of it?',
      unit: 'days',
      min: 0,
      max: 60,
      value: 7,
    },
    {
      id: 'special',
      more: true,
      kind: 'number',
      label: 'What percentage of the members together can call a special meeting?',
      unit: '%',
      note: 'With 0, only whoever runs the meetings can call one.',
      min: 0,
      max: 100,
      value: 10,
    },
    { id: 'runs', more: true, kind: 'text', label: 'Who runs the meetings?', example: 'the president', value: 'the president' },
    { id: 'minutes', more: true, kind: 'text', label: 'Who takes the minutes?', example: 'the secretary', value: 'the secretary' },
  ],
  build(answers) {
    const policy = whenTheMembersMeet({
      often: answers.choice('often') as MeetingDay['often'],
      week: answers.choice('week') as MeetingDay['week'],
      day: answers.choice('day') as MeetingDay['day'],
      notice: answers.number('notice'),
      special: answers.number('special'),
      runs: answers.text('runs'),
      minutes: answers.text('minutes'),
    })
    return {
      article: 'Meetings',
      sections: [{ id: 'monthly_meeting_day', title: 'When the members meet', policy: 'monthly_meeting_day' }],
      policies: [policy],
    }
  },
  policies: ['monthly_meeting_day'],
  prompts: [
    'How often the members meet, on a fixed weekday',
    'How much notice members get, and of what',
    'Who can call a special meeting',
    'Who runs the meetings, and who takes the minutes',
    'Whether every member can come and speak',
  ],
}

const QUORUMS = {
  tenth: { numerator: 1, denominator: 10, compare: 'at_least' },
  fifth: { numerator: 1, denominator: 5, compare: 'at_least' },
  quarter: { numerator: 1, denominator: 4, compare: 'at_least' },
  third: { numerator: 1, denominator: 3, compare: 'at_least' },
  two_fifths: { numerator: 2, denominator: 5, compare: 'at_least' },
  half: { numerator: 1, denominator: 2, compare: 'more_than' },
  three_fifths: { numerator: 3, denominator: 5, compare: 'at_least' },
  two_thirds: { numerator: 2, denominator: 3, compare: 'at_least' },
} as const

const MEMBERS = 14

/** Percentages of a group's own choosing: so many there, and so many of the votes. */
const ownRule = (quorumName: keyof typeof QUORUMS, votes: 'majority' | 'two_thirds' | 'three_quarters'): PermissionPolicy => {
  const quorum = QUORUMS[quorumName]
  const needed = wholeFor(quorum, MEMBERS)!
  const facts = { voting_members: MEMBERS, members_present: MEMBERS, votes_for: 12, ...(votes === 'majority' ? { votes_against: 2 } : { votes_cast: 14 }) }
  const parts: Part[] = [
    {
      requirement: {
        id: 'quorum',
        condition: all(share('members_present', quorum.compare, quorum.numerator, quorum.denominator, 'voting_members')),
        reason: 'Too few of the members are here, so the meeting cannot decide anything today. It can only set another time to meet, take a break to find more members, or close.',
      },
      facts: [VOTING_MEMBERS, MEMBERS_PRESENT],
      met: {},
      yes: [
        {
          id: 'just_enough_come',
          title: `${needed} of ${MEMBERS} members come, and all of them vote for it`,
          facts: { members_present: needed, votes_for: needed, ...(votes === 'majority' ? { votes_against: 0 } : { votes_cast: needed }) },
        },
      ],
      no: [
        {
          id: 'too_few_come',
          title: `Only ${needed - 1} of ${MEMBERS} come, and all of them vote for it`,
          facts: { members_present: needed - 1, votes_for: needed - 1, ...(votes === 'majority' ? { votes_against: 0 } : { votes_cast: needed - 1 }) },
        },
      ],
    },
  ]
  if (votes === 'majority') {
    parts.push({
      requirement: { id: 'majority', condition: all(moreThanFact('votes_for', 'votes_against')), reason: 'There are not more votes for it than against it.' },
      facts: [VOTES_FOR, VOTES_AGAINST],
      met: {},
      yes: [{ id: 'by_one_vote', title: `All ${MEMBERS} come, and it passes by one vote`, facts: { votes_for: 7, votes_against: 6 } }],
      no: [{ id: 'tie', title: `All ${MEMBERS} come, and it is a tie`, facts: { votes_for: 7, votes_against: 7 } }],
    })
  } else {
    const share = votes as ShareName
    const most = enough(share, MEMBERS)
    parts.push({
      requirement: { id: 'enough_votes', condition: all(shareTest('votes_for', share, 'votes_cast')) },
      facts: [VOTES_FOR, VOTES_CAST],
      met: {},
      yes: [{ id: 'just_enough_votes', title: `All ${MEMBERS} come, and ${most} vote for it`, facts: { votes_for: most } }],
      no: [{ id: 'one_vote_short', title: `All ${MEMBERS} come, and ${most - 1} vote for it`, facts: { votes_for: most - 1 } }],
    })
  }
  return permission(
    {
      id: 'deciding_at_a_meeting',
      title: DECIDING_AT_A_MEETING.title,
      topic: 'voting',
      purpose:
        'A meeting should not need every member, or nothing would ever be decided; but a handful of people should not decide for everyone either.',
      notes: `With ${MEMBERS} members, ${needed} have to be there.`,
      subject: 'The members',
      action: 'pass a motion at a meeting',
    },
    parts,
    { id: 'most_agree', title: `All ${MEMBERS} come, and 12 vote for it`, facts }
  )
}

export const DECIDING_BASIC: Basic = {
  id: 'deciding',
  title: 'Deciding',
  asks: 'How many members have to be there, and how many have to agree?',
  why: 'Without it, a decision can always be undone by someone saying too few were there, or that it did not really pass.',
  questions: [
    {
      id: 'rule',
      kind: 'choice',
      label: 'What does it take for the members to decide something?',
      options: options({
        majority: ['More than 50% of the members there, and more votes for than against', 'What Robert’s Rules goes by where the bylaws do not say. It also advises a smaller number where that many seldom come.'],
        third: [
          'A third of the members there, and two-thirds of the votes when 50% or fewer came',
          'With 14 members, 5 can decide if 4 of them agree; with 8 there, 5 of 8 is enough. The fewer who come, the more of them have to agree.',
        ],
        committee: [
          'The same, with 50% of the executive committee there too',
          'With 14 members and a committee of 3: 5 there, 2 of the committee among them, and 4 of 5 agree.',
        ],
        own: ['Set your own percentages', 'Pick a number of members you can count on to come, even to a quiet meeting.'],
      }, 'majority'),
      value: 'majority',
    },
    {
      id: 'own_quorum',
      kind: 'choice',
      label: 'How many of the members have to be there?',
      when: { question: 'rule', is: ['own'] },
      options: options({
        tenth: '10%',
        fifth: '20%',
        quarter: '25%',
        third: 'A third (about 33%)',
        two_fifths: '40%',
        half: 'More than 50%',
        three_fifths: '60%',
        two_thirds: 'Two-thirds (about 67%)',
      }),
      value: 'third',
    },
    {
      id: 'own_votes',
      kind: 'choice',
      label: 'How many of the votes does it take?',
      when: { question: 'rule', is: ['own'] },
      options: options({ majority: 'More votes for than against', two_thirds: 'Two-thirds (about 67%) of the votes cast', three_quarters: '75% of the votes cast' }, 'majority'),
      value: 'majority',
    },
    {
      id: 'going_back',
      more: true,
      kind: 'choice',
      label: 'What does it take to change something already decided?',
      options: options(
        {
          more: ['More than the first time, unless everyone was told it was coming', 'Two-thirds of the votes, or more than 50% of all the members; or, with notice, more votes for than against.'],
          same: ['The same as any decision', 'Simpler, but what one meeting decides a different few can undo at the next.'],
        },
        'more'
      ),
      value: 'more',
    },
  ],
  build(answers) {
    const rule = answers.choice('rule')
    const more = answers.choice('going_back') === 'more'
    const policy =
      rule === 'majority'
        ? DECIDING_AT_A_MEETING
        : rule === 'committee'
          ? DECIDING_WITH_THE_COMMITTEE
          : rule === 'own'
            ? ownRule(answers.choice('own_quorum') as keyof typeof QUORUMS, answers.choice('own_votes') as 'majority' | ShareName)
            : DECIDING_WITH_FEWER
    return {
      article: 'Meetings',
      sections: [
        { id: 'deciding_at_a_meeting', title: 'What it takes to decide something', policy: 'deciding_at_a_meeting' },
        ...(more ? [{ id: 'changing_a_decision', title: CHANGING_A_DECISION.title, policy: 'changing_a_decision' }] : []),
      ],
      policies: [policy, ...(more ? [CHANGING_A_DECISION] : [])],
    }
  },
  policies: ['deciding_at_a_meeting'],
  more: ['changing_a_decision'],
  prompts: [
    'How many members have to be there to decide anything',
    'How many of the votes it takes',
    'Whether fewer there means more of them have to agree',
    'What abstaining counts as',
    'What it takes to change something already decided',
  ],
}

export const FROM_ELSEWHERE_BASIC: Basic = {
  id: 'from_elsewhere',
  title: 'Online meetings and absent members',
  asks: 'Can the members meet online, or vote without being there?',
  why: 'Unless the bylaws allow it, what is decided at an online meeting, or with votes sent in, can be undone by anyone who points that out.',
  questions: [
    {
      id: 'members',
      kind: 'choice',
      label: 'Can the members meet by video or phone?',
      note: 'Only if everyone taking part can hear each other at the same time. A chat or a string of emails is not a meeting.',
      options: options(
        {
          in_person: ['No, only in person', 'What Robert’s Rules goes by unless the bylaws say otherwise.'],
          online: 'Yes, a meeting can be held that way',
          joining: 'Yes, and someone who cannot come can join a meeting in person that way',
        },
        'in_person'
      ),
      value: 'in_person',
    },
    {
      id: 'bodies',
      more: true,
      kind: 'choice',
      label: 'Can the board, the executive committee and the committees?',
      options: options({ in_person: 'No, only in person', online: 'Yes' }, 'in_person'),
      value: 'in_person',
    },
    {
      id: 'absent',
      kind: 'choice',
      label: 'Can a member vote without being at the meeting?',
      options: options(
        {
          no: ['No', 'Whoever votes should have heard what was said first.'],
          ballot: ['On an election or a change to the bylaws, if the members decide to hold it by mail or online', 'Everyone then votes that way. It is never mixed with votes at a meeting.'],
        },
        'no'
      ),
      value: 'no',
    },
    {
      id: 'proxies',
      more: true,
      kind: 'choice',
      label: 'Can a member give their vote to someone else to cast?',
      note: 'The law in some places gives members of a corporation this right unless the bylaws say otherwise. Check what applies where you are.',
      options: options({ no: 'No', yes: 'Yes, in writing, to another member, for one meeting' }, 'no'),
      value: 'no',
    },
    {
      id: 'email',
      more: true,
      kind: 'choice',
      label: 'Can notices be sent by email?',
      options: options({ agreed: 'To members who have agreed to it', post: 'No, by post or by hand' }, 'agreed'),
      value: 'agreed',
    },
  ],
  build(answers) {
    const members = answers.choice('members') as 'in_person' | 'online' | 'joining'
    const hear = 'as long as everyone taking part can hear each other at the same time'
    const policy: StatementPolicy = {
      id: 'meeting_from_elsewhere',
      title: 'Meeting and voting from elsewhere',
      topic: 'meetings',
      kind: 'statement',
      purpose: 'So that nobody has to wonder whether a meeting held another way counts, or whose votes do.',
      notes: 'The law may say how a group like this can meet, and how its members can vote. Check what applies where you are.',
      text: '{members} {bodies} {absent} {proxies} {email}',
      terms: [
        oneOf('members', 'Whether the members can meet from elsewhere', members, {
          in_person: 'The members meet in person.',
          online: `The members can meet by video or phone, ${hear}.`,
          joining: `The members can meet by video or phone, and someone who cannot come to a meeting in person can join it that way, ${hear}. Whoever joins that way is there, and votes.`,
        }),
        oneOf('bodies', 'Whether the board and the committees can', answers.choice('bodies') as 'in_person' | 'online', {
          in_person: 'The board, the executive committee and the committees meet in person.',
          online: `The board, the executive committee and the committees can meet by video or phone, ${hear}.`,
        }),
        oneOf('absent', 'Whether a member can vote without being at the meeting', answers.choice('absent') as 'no' | 'ballot', {
          no: 'A member has to be at the meeting to vote.',
          ballot:
            'A member votes by being at the meeting, except that the members can decide to hold an election, or a vote on changing these bylaws, by mail or online. Every vote on it is then given that way, and none at a meeting.',
        }),
        either('proxies', 'Whether somebody can cast a vote for someone else', answers.choice('proxies') === 'yes', 'A member can give their vote to another member to cast, in writing, for one meeting.', 'Nobody casts a vote for someone else.'),
        oneOf('email', 'How notices are sent', answers.choice('email') as 'agreed' | 'post', {
          agreed: 'A notice can go by email to a member who has agreed to that, and goes by post or by hand to anyone else.',
          post: 'Notices go by post or by hand.',
        }),
      ],
    }
    return {
      article: 'Meetings',
      sections: [{ id: policy.id, title: policy.title, policy: policy.id }],
      policies: [policy],
    }
  },
  policies: ['meeting_from_elsewhere'],
  prompts: [
    'Whether the members can meet by video or phone, and how',
    'Whether the board and the committees can',
    'Whether someone can vote without being there',
    'Whether someone can cast a vote for someone else',
    'How notices are sent',
  ],
}

const NO_GAIN = TAKING_PART_IN_A_DECISION.requirements.find(({ id }) => id === 'no_gain')!
const TOLD_FIRST = TAKING_PART_IN_A_DECISION.requirements.find(({ id }) => id === 'told_first')!

/** What somebody who stands to gain does, after "what a member does is". */
const STEPS = {
  abstain: 'to say so first, and not to vote on it, though nobody can make them abstain',
  quiet: 'to say so first, and then to stay without speaking to it or voting on it',
  leave: 'to say so first, and then to leave the room while it is discussed and decided',
} as const

export const CONFLICTS_BASIC: Basic = {
  id: 'conflicts_of_interest',
  title: 'Conflicts of interest',
  asks: 'What does someone do when they stand to gain from a decision?',
  why: 'One decision that looks made for a friend costs a group more trust than a hundred good ones earn.',
  questions: [
    {
      id: 'applies',
      more: true,
      kind: 'choice',
      label: 'Who does it apply to?',
      options: options({ everyone: 'Every member, on any decision', officers: 'Officers and committee heads, on what they decide' }),
      value: 'everyone',
    },
    {
      id: 'close',
      more: true,
      kind: 'choice',
      label: 'Who counts as close to someone?',
      options: options({ household: 'Their family and household', wider: 'Their family and household, and anyone they work for or with' }),
      value: 'wider',
    },
    {
      id: 'like_everyone',
      more: true,
      kind: 'choice',
      label: 'What if they would gain no more than anyone else?',
      options: options({ fine: 'Then they take part like anyone', still: 'They step back all the same' }, 'fine'),
      value: 'fine',
    },
    {
      id: 'step',
      kind: 'choice',
      label: 'What does someone who steps back do?',
      note: 'The law often asks more of directors and officers, especially where money is involved. Check what applies where you are.',
      options: options(
        {
          abstain: ['Says so, and does not vote', 'They should not vote, and nobody can stop them if they do.'],
          quiet: 'Stays, and may not speak to it or vote on it',
          leave: 'Leaves the room while it is discussed and decided, and may not vote on it',
        },
        'abstain'
      ),
      value: 'abstain',
    },
  ],
  build(answers) {
    const officers = answers.choice('applies') === 'officers'
    const fine = answers.choice('like_everyone') === 'fine'
    const step = answers.choice('step') as keyof typeof STEPS
    const who = officers ? 'an officer or committee head' : 'a member'
    const gain = factIn(TAKING_PART_IN_A_DECISION, 'stands_to_gain')
    const like = factIn(TAKING_PART_IN_A_DECISION, 'gains_like_everyone')
    const says: ChoicePolicy = {
      id: 'conflicts_of_interest',
      title: 'Conflicts of interest',
      topic: 'voting',
      kind: 'choice',
      purpose: TAKING_PART_IN_A_DECISION.purpose,
      notes: `Close to them means {close}. The minutes say who stepped back, and why.\n\n${TAKING_PART_IN_A_DECISION.notes}`,
      terms: [
        oneOf('close', 'Who counts as close to somebody', answers.choice('close') as 'household' | 'wider', {
          household: 'their family or household',
          wider: 'their family, their household, or anyone they work for or with',
        }),
      ],
      lead: `What ${who} does when something is decided is`,
      outcomes: [
        { id: step, label: STEPS[step] },
        { id: 'takes_part', label: 'to take part like anyone' },
      ],
      cases: [{ id: 'gains_from_it', condition: fine ? all(holds('stands_to_gain'), fails('gains_like_everyone')) : all(holds('stands_to_gain')), outcome: step }],
      otherwise: 'takes_part',
      facts: [gain, ...(fine ? [like] : [])],
      examples: [
        answer('own_business', 'Their own business would be paid to do the work', step, { stands_to_gain: true, ...(fine ? { gains_like_everyone: false } : {}) }),
        answer('nothing_to_do_with_them', 'Nothing to do with them either way', 'takes_part', { stands_to_gain: false, ...(fine ? { gains_like_everyone: true } : {}) }),
        ...(fine ? [answer('a_tap_for_all', 'A new tap beside every plot, theirs included', 'takes_part', { stands_to_gain: true, gains_like_everyone: true })] : []),
      ],
    }
    const base = { stands_to_gain: false, gains_like_everyone: true, told_the_meeting: true }
    const parts: Part[] = [
      {
        requirement: fine ? NO_GAIN : { id: 'no_gain', condition: all(fails('stands_to_gain')), reason: NO_GAIN.reason },
        facts: [factIn(TAKING_PART_IN_A_DECISION, 'stands_to_gain'), ...(fine ? [factIn(TAKING_PART_IN_A_DECISION, 'gains_like_everyone')] : [])],
        met: fine ? { stands_to_gain: false, gains_like_everyone: true } : { stands_to_gain: false },
        yes: fine ? [{ id: 'tap_for_every_plot', title: 'A new tap beside every plot, theirs included', facts: { stands_to_gain: true } }] : [],
        no: [
          {
            id: 'own_business',
            title: "The member's own business would be paid to do the work",
            facts: fine ? { stands_to_gain: true, gains_like_everyone: false } : { stands_to_gain: true },
          },
        ],
      },
      {
        requirement: TOLD_FIRST,
        facts: [factIn(TAKING_PART_IN_A_DECISION, 'told_the_meeting')],
        met: { told_the_meeting: true },
        no: [{ id: 'did_not_say', title: 'Did not mention they once worked for the supplier', facts: { told_the_meeting: false } }],
      },
    ]
    const policy = permission(
      {
        id: 'taking_part_in_a_decision',
        title: TAKING_PART_IN_A_DECISION.title,
        topic: 'voting',
        purpose: TAKING_PART_IN_A_DECISION.purpose,
        notes: TAKING_PART_IN_A_DECISION.notes,
        subject: officers ? 'An officer or committee head' : 'A member',
        action: 'vote on a decision',
      },
      parts,
      { id: 'nothing_to_gain', title: 'Nothing to gain either way', facts: fine ? base : { stands_to_gain: false, told_the_meeting: true } }
    )
    // What somebody should do, and cannot be made to, is nothing to answer yes or no to.
    const must = step !== 'abstain'
    return {
      article: 'Meetings',
      sections: [
        { id: 'conflicts_of_interest', title: 'Conflicts of interest', policy: 'conflicts_of_interest' },
        ...(must ? [{ id: 'taking_part_in_a_decision', title: 'Stepping back from a decision', policy: 'taking_part_in_a_decision' }] : []),
      ],
      policies: [says, ...(must ? [policy] : [])],
    }
  },
  policies: ['taking_part_in_a_decision', 'conflicts_of_interest'],
  prompts: [
    'Who it applies to',
    'Who counts as close to someone',
    'What they say, and when',
    'Whether they leave the room or stay quiet',
    'What the minutes record',
  ],
}

