import type { Answers, Basic, Question } from '../basics.ts'
import { MONTHS, type ChoicePolicy, type Id, type Month, type PermissionPolicy, type StatementPolicy } from '../model.ts'
import { MEMBERS_PRESENT, VOTES_AGAINST, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from '../library/facts.ts'
import { all, among, answer, choice, fails, holds, moreThanFact, share } from '../library/helpers.ts'
import { DECIDING_AT_A_BOARD_MEETING, DECIDING_AT_A_MEETING, DECIDING_WITH_FEWER, DECIDING_WITH_THE_COMMITTEE, whenTheMembersMeet, type MeetingDay, type RegularDay } from '../library/meeting.ts'
import { TAKING_PART_IN_A_DECISION } from '../library/officers.ts'
import { CHANGING_A_DECISION } from '../library/order.ts'
import { either, oneOf } from '../library/terms.ts'
import { capitalize, days, enough, factIn, listInEnglish, MONTH_NAMES, options, orAlways, permission, phrase, shareTest, type Part, type ShareName } from './write.ts'
import { wholeFor } from '../numbers.ts'
import { LENGTHS, monthsFrom, OFTEN_PICKED, stepOf, USUAL_LENGTH, USUAL_SEASON, USUAL_START, WEEK_PICKED, WEEKDAYS } from '../regular-days.ts'

/** Of a board that decides alone, more have to ask for a special meeting than of many members: 10% of nine directors is one of them. */
export const BOARD_SPECIAL = 20

/**
 * The basics about meeting: when the members meet, what it takes to decide
 * something there, and stepping back from a decision.
 */

/** What says when a regular meeting is, besides how often: asked of the members' meetings, and of a board's. */
export const WHEN_IT_MEETS = (day: { week: RegularDay['week']; day: RegularDay['day'] }): Question[] => [
  {
    id: 'week',
    kind: 'choice',
    label: 'In which week of the month?',
    note: 'A fixed weekday, like “the first Tuesday”, is easy to remember. A date like the 2nd falls on a different day every month, and “the second or third Tuesday” leaves people guessing.',
    options: options(WEEK_PICKED),
    value: day.week,
  },
  { id: 'day', kind: 'choice', label: 'On which day of the week?', options: options(WEEKDAYS), value: day.day },
  { id: 'starts', kind: 'time', label: 'At what time does it start?', note: 'Early evening suits most people who work during the day.', value: USUAL_START },
  { id: 'lasts', more: true, kind: 'choice', label: 'How long is it planned for?', note: 'It can go on longer when whoever is there votes to.', options: Object.entries(LENGTHS).map(([value, label]) => ({ value, label })), value: String(USUAL_LENGTH) },
]

/** What is in no season: see `isInASeason`. A meeting that is called when there is something to decide has no months at all. */
const OF_ITS_OWN_MONTHS = ['quarterly', 'yearly', 'called']

/**
 * Whether something is all year or in a season, after how often it is: one
 * question for the members, a board and an executive committee alike, which
 * asks for the first and the last month where it is a season.
 */
export const WHICH_MONTHS = ({ often = 'often', ...asked }: Pick<Question, 'when' | 'more'> & { /** What asks how often. */ often?: Id } = {}): Question[] => [
  {
    id: 'year',
    // Most meet all year, as everybody did who answered before this was asked.
    quiet: true,
    ...asked,
    kind: 'choice',
    label: 'Do you meet all year?',
    options: options({ all: 'All year', some: ['Only in some months', 'From the first to the last you pick, as often as you said.'] }),
    unless: { question: often, is: OF_ITS_OWN_MONTHS },
    value: 'all',
  },
  { id: 'first-month', ...(asked.more ? { more: true } : {}), kind: 'choice', label: 'From which month?', when: { question: 'year', is: ['some'] }, options: options(MONTH_NAMES), value: USUAL_SEASON[0] },
  { id: 'last-month', ...(asked.more ? { more: true } : {}), kind: 'choice', label: 'To which month?', when: { question: 'year', is: ['some'] }, options: options(MONTH_NAMES), value: USUAL_SEASON[1] },
]

/** The months something is in, as those were answered: none, where it is all year. */
export const monthsAnswered = (answers: Answers, often: string): Month[] | undefined => {
  if (OF_ITS_OWN_MONTHS.includes(often) || answers.choice('year') !== 'some') return undefined
  const months = monthsFrom(answers.choice('first-month') as Month, answers.choice('last-month') as Month, stepOf(often as RegularDay['often']))
  return months.length === MONTHS.length ? undefined : months
}

const inMonths = (months: Month[] | undefined) => (months ? { months } : {})

/** A regular day, as those were answered. */
export const dayAnswered = (answers: Answers, often: RegularDay['often']): RegularDay => ({
  often,
  ...inMonths(monthsAnswered(answers, often)),
  week: answers.choice('week') as RegularDay['week'],
  day: answers.choice('day') as RegularDay['day'],
  starts: answers.time('starts'),
  lasts: Number(answers.choice('lasts')),
})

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
      options: options(OFTEN_PICKED),
      value: 'monthly',
    },
    ...WHICH_MONTHS(),
    ...WHEN_IT_MEETS({ week: 'first', day: 'tuesday' }),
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
    { id: 'runs', more: true, kind: 'text', who: true, label: 'Who runs the meetings?', example: 'the president', value: 'the president' },
    { id: 'minutes', more: true, kind: 'text', who: true, label: 'Who takes the minutes?', example: 'the secretary', value: 'the secretary' },
  ],
  build(answers) {
    const policy = whenTheMembersMeet({
      ...dayAnswered(answers, answers.choice('often') as MeetingDay['often']),
      notice: answers.number('notice'),
      special: answers.number('special'),
      runs: answers.text('runs'),
      minutes: answers.text('minutes'),
    })
    return {
      article: 'Meetings',
      sections: [{ id: 'monthly-meeting-day', title: 'When the members meet', policy: 'monthly-meeting-day' }],
      policies: [policy],
    }
  },
  policies: ['monthly-meeting-day'],
  prompts: [
    'How often the members meet, on a fixed weekday, and from when to when; and in which months, where that is not all year',
    'How much notice members get, and of what',
    'Who can call a special meeting',
    'Who runs the meetings, and who takes the minutes',
    'Whether every member can come and speak',
  ],
}

const QUORUMS = {
  tenth: { numerator: 1, denominator: 10, compare: 'at-least' },
  fifth: { numerator: 1, denominator: 5, compare: 'at-least' },
  quarter: { numerator: 1, denominator: 4, compare: 'at-least' },
  third: { numerator: 1, denominator: 3, compare: 'at-least' },
  'two-fifths': { numerator: 2, denominator: 5, compare: 'at-least' },
  half: { numerator: 1, denominator: 2, compare: 'more-than' },
  'three-fifths': { numerator: 3, denominator: 5, compare: 'at-least' },
  'two-thirds': { numerator: 2, denominator: 3, compare: 'at-least' },
} as const

const MEMBERS = 14

/** Percentages of a group's own choosing: so many there, and so many of the votes. */
const ownRule = (quorumName: keyof typeof QUORUMS | 'none', votes: 'majority' | 'two-thirds' | 'three-quarters'): PermissionPolicy => {
  // No quorum at all: whoever comes decides.
  const quorum = quorumName === 'none' ? undefined : QUORUMS[quorumName]
  const needed = quorum ? wholeFor(quorum, MEMBERS)! : 1
  const facts = { ...(quorum ? { 'voting-members': MEMBERS, 'members-present': MEMBERS } : {}), 'votes-for': 12, ...(votes === 'majority' ? { 'votes-against': 2 } : { 'votes-cast': 14 }) }
  const parts: Part[] = !quorum ? [] : [
    {
      requirement: {
        id: 'quorum',
        condition: all(share('members-present', quorum.compare, quorum.numerator, quorum.denominator, 'voting-members')),
        reason: 'Too few of the members are here, so the meeting cannot decide anything today. It can only set another time to meet, take a break to find more members, or close.',
      },
      facts: [VOTING_MEMBERS, MEMBERS_PRESENT],
      met: {},
      yes: [
        {
          id: 'just-enough-come',
          title: `${needed} of ${MEMBERS} members come, and all of them vote for it`,
          facts: { 'members-present': needed, 'votes-for': needed, ...(votes === 'majority' ? { 'votes-against': 0 } : { 'votes-cast': needed }) },
        },
      ],
      no: [
        {
          id: 'too-few-come',
          title: `Only ${needed - 1} of ${MEMBERS} come, and all of them vote for it`,
          facts: { 'members-present': needed - 1, 'votes-for': needed - 1, ...(votes === 'majority' ? { 'votes-against': 0 } : { 'votes-cast': needed - 1 }) },
        },
      ],
    },
  ]
  if (votes === 'majority') {
    parts.push({
      requirement: { id: 'majority', condition: all(moreThanFact('votes-for', 'votes-against')), reason: 'There are not more votes for it than against it.' },
      facts: [VOTES_FOR, VOTES_AGAINST],
      met: {},
      yes: [{ id: 'by-one-vote', title: `All ${MEMBERS} come, and it passes by one vote`, facts: { 'votes-for': 7, 'votes-against': 6 } }],
      no: [{ id: 'tie', title: `All ${MEMBERS} come, and it is a tie`, facts: { 'votes-for': 7, 'votes-against': 7 } }],
    })
  } else {
    const share = votes as ShareName
    const most = enough(share, MEMBERS)
    parts.push({
      requirement: { id: 'enough-votes', condition: all(shareTest('votes-for', share, 'votes-cast')) },
      facts: [VOTES_FOR, VOTES_CAST],
      met: {},
      yes: [{ id: 'just-enough-votes', title: `All ${MEMBERS} come, and ${most} vote for it`, facts: { 'votes-for': most } }],
      no: [{ id: 'one-vote-short', title: `All ${MEMBERS} come, and ${most - 1} vote for it`, facts: { 'votes-for': most - 1 } }],
    })
  }
  return permission(
    {
      id: 'deciding-at-a-meeting',
      title: DECIDING_AT_A_MEETING.title,
      topic: 'voting',
      purpose:
        'A meeting should not need every member, or nothing would ever be decided; but a handful of people should not decide for everyone either.',
      notes: quorum ? `With ${MEMBERS} members, ${needed} have to be there.` : 'Whoever comes to a properly called meeting decides.',
      subject: 'The members',
      action: 'pass a motion at a meeting',
    },
    parts,
    { id: 'most-agree', title: quorum ? `All ${MEMBERS} come, and 12 vote for it` : '12 vote for it, and 2 against', facts }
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
      id: 'own-quorum',
      kind: 'choice',
      label: 'How many of the members have to be there?',
      when: { question: 'rule', is: ['own'] },
      options: options({
        none: 'No quorum: whoever comes',
        tenth: '10%',
        fifth: '20%',
        quarter: '25%',
        third: 'A third (about 33%)',
        'two-fifths': '40%',
        half: 'More than 50%',
        'three-fifths': '60%',
        'two-thirds': 'Two-thirds (about 67%)',
      }),
      value: 'third',
    },
    {
      id: 'own-votes',
      kind: 'choice',
      label: 'How many of the votes does it take?',
      when: { question: 'rule', is: ['own'] },
      options: options({ majority: 'More votes for than against', 'two-thirds': 'Two-thirds (about 67%) of the votes cast', 'three-quarters': '75% of the votes cast' }, 'majority'),
      value: 'majority',
    },
    {
      id: 'going-back',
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
  kinds: [{}, { boardRun: true }],
  build(answers, organization = {}) {
    const rule = answers.choice('rule')
    const more = answers.choice('going-back') === 'more'
    const policy =
      rule === 'majority'
        ? organization.boardRun
          ? DECIDING_AT_A_BOARD_MEETING
          : DECIDING_AT_A_MEETING
        : rule === 'committee'
          ? DECIDING_WITH_THE_COMMITTEE
          : rule === 'own'
            ? ownRule(answers.choice('own-quorum') as keyof typeof QUORUMS | 'none', answers.choice('own-votes') as 'majority' | ShareName)
            : DECIDING_WITH_FEWER
    return {
      article: 'Meetings',
      sections: [
        { id: 'deciding-at-a-meeting', title: 'What it takes to decide something', policy: 'deciding-at-a-meeting' },
        ...(more ? [{ id: 'changing-a-decision', title: CHANGING_A_DECISION.title, policy: 'changing-a-decision' }] : []),
      ],
      policies: [policy, ...(more ? [CHANGING_A_DECISION] : [])],
    }
  },
  policies: ['deciding-at-a-meeting'],
  more: ['changing-a-decision'],
  prompts: [
    'How many members have to be there to decide anything',
    'How many of the votes it takes',
    'Whether fewer there means more of them have to agree',
    'What abstaining counts as',
    'What it takes to change something already decided',
  ],
}

/** The answer that lets a member send in a ballot before a meeting: nothing a board alone has a use for, whose directors decide by being there. */
export const BALLOT_BEFOREHAND = 'beforehand'

/** What can be voted on beforehand, by what a program calls it: as somebody is asked, and as the bylaws say it. */
const MATTERS = {
  'bylaws-amendment': { asked: ['A change to the bylaws', 'Its words are sent out before the meeting, so everybody votes on the same ones.'], said: 'a change to the bylaws' },
  election: { asked: 'An election', said: 'an election' },
  other: { asked: ['Any other motion that was sent out with the notice', 'Most motions are changed while they are talked about, and a ballot no longer counts then.'], said: 'another motion that was sent out with the notice' },
} as const satisfies Record<string, { asked: string | readonly [string, string]; said: string }>
type Matter = keyof typeof MATTERS

/** What each is called among those that are picked: a change to the bylaws is a motion too, and is said not to be one of them where it is not. */
const saidOf = (matter: Matter, matters: readonly Matter[]): string =>
  matter === 'other' && !matters.includes('bylaws-amendment') ? 'a motion that was sent out with the notice and does not change the bylaws' : MATTERS[matter].said

/** Who can vote before a meeting, by what is voted on: Robert's Rules has nobody do so unless the bylaws say. */
const votingBeforehand = (matters: readonly Matter[]): PermissionPolicy => {
  const never = (Object.keys(MATTERS) as Matter[]).filter((matter) => !matters.includes(matter))
  const what = choice('matter', 'what is voted on', Object.fromEntries((Object.keys(MATTERS) as Matter[]).map((matter) => [matter, saidOf(matter, matters)])))
  const shown = { 'bylaws-amendment': 'A new rule on the quorum', election: 'Electing a treasurer', other: 'Buying a wheelbarrow' }
  return orAlways(
    permission(
      {
        id: 'voting-before-a-meeting',
        title: 'Voting before a meeting',
        topic: 'voting',
        purpose: 'Somebody who has to work that evening still has a say in what changes most, and nobody can doubt afterwards that their vote counts.',
        notes: 'A ballot is for the words that were sent out. If the meeting changes them, it does not count, and only those who are there vote. Nor does it count for somebody who comes to the meeting after all, and votes there. The law may say how the members of a group like this can vote. Check what applies where you are.',
        subject: 'A member who cannot come to a meeting',
        action: 'vote by a ballot sent in before it',
      },
      never.length > 0
        ? [
            {
              requirement: { id: 'on-such-a-matter', condition: all(among('matter', ...matters)), reason: 'The bylaws have the members vote on this at the meeting only.' },
              facts: [what],
              met: { matter: matters[0] },
              yes: matters.slice(1).map((matter) => ({ id: matter, title: shown[matter], facts: { matter } })),
              no: never.map((matter) => ({ id: matter, title: shown[matter], facts: { matter } })),
            },
          ]
        : [],
      { id: matters[0], title: shown[matters[0]] }
    )
  )
}

export const FROM_ELSEWHERE_BASIC: Basic = {
  id: 'from-elsewhere',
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
          'in-person': ['No, only in person', 'What Robert’s Rules goes by unless the bylaws say otherwise.'],
          online: 'Yes, a meeting can be held that way',
          joining: 'Yes, and someone who cannot come can join a meeting in person that way',
        },
        'in-person'
      ),
      value: 'in-person',
    },
    {
      id: 'bodies',
      more: true,
      kind: 'choice',
      label: 'Can the board, the executive committee and the committees?',
      options: options({ 'in-person': 'No, only in person', online: 'Yes' }, 'in-person'),
      value: 'in-person',
    },
    {
      id: 'absent',
      kind: 'choice',
      label: 'Can a member vote without being at the meeting?',
      note: 'By Robert’s Rules nobody can, unless the bylaws say so.',
      options: options(
        {
          no: ['No', 'Whoever votes should have heard what was said first.'],
          ballot: ['On an election or a change to the bylaws, if the members decide to hold it by mail or online', 'Everyone then votes that way. It is never mixed with votes at a meeting.'],
          [BALLOT_BEFOREHAND]: ['Yes, by a ballot sent in before the meeting', 'For somebody who cannot come. Robert’s Rules advises against it, since they have not heard what was said, so you choose what it is for.'],
        },
        'no'
      ),
      value: 'no',
    },
    {
      id: 'matters',
      kind: 'several',
      label: 'What can they vote on that way?',
      note: 'A ballot counts only as long as the words voted on are the ones that were sent out. With none of these, nobody votes without being there. If your bylaws say elsewhere that a member votes in person only, change that as well.',
      when: { question: 'absent', is: [BALLOT_BEFOREHAND] },
      options: options(Object.fromEntries(Object.entries(MATTERS).map(([id, { asked }]) => [id, typeof asked === 'string' ? asked : [...asked]])) as Record<Matter, string | [string, string]>),
      value: ['bylaws-amendment'],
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
    const members = answers.choice('members') as 'in-person' | 'online' | 'joining'
    const beforehand = answers.choice('absent') === BALLOT_BEFOREHAND ? (answers.several('matters') as Matter[]) : []
    // A ballot that is good for nothing is none at all.
    const absent = answers.choice('absent') === BALLOT_BEFOREHAND && beforehand.length === 0 ? 'no' : (answers.choice('absent') as 'no' | 'ballot' | typeof BALLOT_BEFOREHAND)
    const hear = 'as long as everyone taking part can hear each other at the same time'
    const policy: StatementPolicy = {
      id: 'meeting-from-elsewhere',
      title: 'Meeting and voting from elsewhere',
      topic: 'meetings',
      kind: 'statement',
      purpose: 'So that nobody has to wonder whether a meeting held another way counts, or whose votes do.',
      notes: 'The law may say how a group like this can meet, and how its members can vote. Check what applies where you are.',
      text: '{members} {bodies} {absent} {proxies} {email}',
      terms: [
        oneOf('members', 'Whether the members can meet from elsewhere', members, {
          'in-person': 'The members meet in person.',
          online: `The members can meet by video or phone, ${hear}.`,
          joining: `The members can meet by video or phone, and someone who cannot come to a meeting in person can join it that way, ${hear}. Whoever joins that way is there, and votes.`,
        }),
        // A board is called by its name where the committee is, in a group that has it instead.
        oneOf('bodies', 'Whether the board and the committees can', answers.choice('bodies') as 'in-person' | 'online', {
          'in-person': 'The executive committee, the committees and any other body meet in person.',
          online: `The executive committee, the committees and any other body can meet by video or phone, ${hear}.`,
        }),
        oneOf('absent', 'Whether a member can vote without being at the meeting', absent, {
          no: 'A member has to be at the meeting to vote.',
          ballot:
            'A member votes by being at the meeting, except that the members can decide to hold an election, or a vote on changing these bylaws, by mail or online. Every vote on it is then given that way, and none at a meeting.',
          // Only for a group that lets somebody: the words of the others are the same as they always were.
          ...(absent === BALLOT_BEFOREHAND
            ? {
                [BALLOT_BEFOREHAND]: `A member votes by being at the meeting. One who cannot come can send in a ballot before it instead, but only for ${listInEnglish(beforehand.map((matter) => saidOf(matter, beforehand)), 'or')}. It counts only for the words that were sent out: where the meeting changes them, it does not.`,
              }
            : {}),
        } as Record<typeof absent, string>),
        either('proxies', 'Whether somebody can cast a vote for someone else', answers.choice('proxies') === 'yes', 'A member can give their vote to another member to cast, in writing, for one meeting.', 'Nobody casts a vote for someone else.'),
        oneOf('email', 'How notices are sent', answers.choice('email') as 'agreed' | 'post', {
          agreed: 'A notice can go by email to a member who has agreed to that, and goes by post or by hand to anyone else.',
          post: 'Notices go by post or by hand.',
        }),
      ],
    }
    const ballots = beforehand.length > 0 ? [votingBeforehand(beforehand)] : []
    return {
      article: 'Meetings',
      sections: [policy, ...ballots].map(({ id, title }) => ({ id, title, policy: id })),
      policies: [policy, ...ballots],
    }
  },
  policies: ['meeting-from-elsewhere'],
  more: ['voting-before-a-meeting'],
  prompts: [
    'Whether the members can meet by video or phone, and how',
    'Whether the board and the committees can',
    'Whether someone can vote without being there',
    'Whether someone can cast a vote for someone else',
    'How notices are sent',
  ],
}

const NO_GAIN = TAKING_PART_IN_A_DECISION.requirements.find(({ id }) => id === 'no-gain')!
const TOLD_FIRST = TAKING_PART_IN_A_DECISION.requirements.find(({ id }) => id === 'told-first')!

/** What somebody who stands to gain does, after "what a member does is". */
const STEPS = {
  abstain: 'to say so first, and not to vote on it, though nobody can make them abstain',
  quiet: 'to say so first, and then to stay without speaking to it or voting on it',
  leave: 'to say so first, and then to leave the room while it is discussed and decided',
} as const

export const CONFLICTS_BASIC: Basic = {
  id: 'conflicts-of-interest',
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
      id: 'like-everyone',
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
    const fine = answers.choice('like-everyone') === 'fine'
    const step = answers.choice('step') as keyof typeof STEPS
    const who = officers ? 'an officer or committee head' : 'a member'
    const gain = factIn(TAKING_PART_IN_A_DECISION, 'stands-to-gain')
    const like = factIn(TAKING_PART_IN_A_DECISION, 'gains-like-everyone')
    const says: ChoicePolicy = {
      id: 'conflicts-of-interest',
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
        { id: 'takes-part', label: 'to take part like anyone' },
      ],
      cases: [{ id: 'gains-from-it', condition: fine ? all(holds('stands-to-gain'), fails('gains-like-everyone')) : all(holds('stands-to-gain')), outcome: step }],
      otherwise: 'takes-part',
      facts: [gain, ...(fine ? [like] : [])],
      examples: [
        answer('own-business', 'Their own business would be paid to do the work', step, { 'stands-to-gain': true, ...(fine ? { 'gains-like-everyone': false } : {}) }),
        answer('nothing-to-do-with-them', 'Nothing to do with them either way', 'takes-part', { 'stands-to-gain': false, ...(fine ? { 'gains-like-everyone': true } : {}) }),
        ...(fine ? [answer('a-tap-for-all', 'A new tap beside every plot, theirs included', 'takes-part', { 'stands-to-gain': true, 'gains-like-everyone': true })] : []),
      ],
    }
    const base = { 'stands-to-gain': false, 'gains-like-everyone': true, 'told-the-meeting': true }
    const parts: Part[] = [
      {
        requirement: fine ? NO_GAIN : { id: 'no-gain', condition: all(fails('stands-to-gain')), reason: NO_GAIN.reason },
        facts: [factIn(TAKING_PART_IN_A_DECISION, 'stands-to-gain'), ...(fine ? [factIn(TAKING_PART_IN_A_DECISION, 'gains-like-everyone')] : [])],
        met: fine ? { 'stands-to-gain': false, 'gains-like-everyone': true } : { 'stands-to-gain': false },
        yes: fine ? [{ id: 'tap-for-every-plot', title: 'A new tap beside every plot, theirs included', facts: { 'stands-to-gain': true } }] : [],
        no: [
          {
            id: 'own-business',
            title: "The member's own business would be paid to do the work",
            facts: fine ? { 'stands-to-gain': true, 'gains-like-everyone': false } : { 'stands-to-gain': true },
          },
        ],
      },
      {
        requirement: TOLD_FIRST,
        facts: [factIn(TAKING_PART_IN_A_DECISION, 'told-the-meeting')],
        met: { 'told-the-meeting': true },
        no: [{ id: 'did-not-say', title: 'Did not mention they once worked for the supplier', facts: { 'told-the-meeting': false } }],
      },
    ]
    const policy = permission(
      {
        id: 'taking-part-in-a-decision',
        title: TAKING_PART_IN_A_DECISION.title,
        topic: 'voting',
        purpose: TAKING_PART_IN_A_DECISION.purpose,
        notes: TAKING_PART_IN_A_DECISION.notes,
        subject: officers ? 'An officer or committee head' : 'A member',
        action: 'vote on a decision',
      },
      parts,
      { id: 'nothing-to-gain', title: 'Nothing to gain either way', facts: fine ? base : { 'stands-to-gain': false, 'told-the-meeting': true } }
    )
    // What somebody should do, and cannot be made to, is nothing to answer yes or no to.
    const must = step !== 'abstain'
    return {
      article: 'Meetings',
      sections: [
        { id: 'conflicts-of-interest', title: 'Conflicts of interest', policy: 'conflicts-of-interest' },
        ...(must ? [{ id: 'taking-part-in-a-decision', title: 'Stepping back from a decision', policy: 'taking-part-in-a-decision' }] : []),
      ],
      policies: [says, ...(must ? [policy] : [])],
    }
  },
  policies: ['taking-part-in-a-decision', 'conflicts-of-interest'],
  prompts: [
    'Who it applies to',
    'Who counts as close to someone',
    'What they say, and when',
    'Whether they leave the room or stay quiet',
    'What the minutes record',
  ],
}

