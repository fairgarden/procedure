import { capitalize, days, options, phrase } from '../basics/write.ts'
import { quantityInEnglish } from '../english.ts'
import type { ChoicePolicy, Id, Month, PermissionPolicy, Procedure, Section, StatementPolicy, Term } from '../model.ts'
import { PLACE_BOOKERS } from '../known-answers.ts'
import { HOW_OFTEN, HOW_OFTEN_IN_SOME, minutesOn, USUAL_LENGTH, USUAL_START, WEEKDAYS, WEEKS } from '../regular-days.ts'
import { daysBefore } from '../questions.ts'
import { EXECUTIVE_MEETS, PLACE_BOOKED } from '../standards.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { MEMBERS_PRESENT, VOTES_AGAINST, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from './facts.ts'
import { all, answer, count, holds, moreThanFact, no, share, yes, yesNo } from './helpers.ts'
import { CHANGING_A_DECISION_STARTER } from './order.ts'
import { days as daysTerm, either, monthsOf, numberOf, oneOf, timeOf, words } from './terms.ts'

/**
 * Meeting: how the members come together, and what it takes for them to
 * decide something there.
 */

/** When a regular meeting is: the same day every time, and from when to when. */
export interface RegularDay {
  often: keyof typeof HOW_OFTEN
  week: keyof typeof WEEKS
  day: keyof typeof WEEKDAYS
  /** On a 24-hour clock: "18:30". */
  starts: string
  /** In minutes. */
  lasts: number
  /** All of those it is in, where that is not all year. */
  months?: Month[]
}

/** How often, where it is in some months only: in one alone, it is once a year. */
const oftenIn = ({ often, months }: Pick<RegularDay, 'often'> & { months: Month[] }): keyof typeof HOW_OFTEN => (months.length === 1 ? 'yearly' : often)

/** When it is, in the words of a policy, written with `dayTerms`: "the {week} {day} {often}". */
export const dayWords = ({ often, months }: Pick<RegularDay, 'often' | 'months'>): string => {
  const inSome = months && oftenIn({ often, months })
  const rest = !inSome ? ' {often}' : inSome === 'monthly' || inSome === 'every-two-months' ? ' {often} {months}' : ', {often}, {months}'
  return `the {week} {day}${rest}, from {starts} to {ends}`
}

/** What the words of a regular day are written with. */
export const dayTerms = (who: string, { often, week, day, starts, lasts, months }: RegularDay): Term[] => [
  // The months hang on how often it is, so there is only the one to pick beside them.
  ...(months
    ? [oneOf('often', `How often ${who}`, oftenIn({ often, months }) as string, { [oftenIn({ often, months })]: HOW_OFTEN_IN_SOME[oftenIn({ often, months })] }), monthsOf('months', 'In which months', months)]
    : [oneOf('often', `How often ${who}`, often, HOW_OFTEN)]),
  oneOf('week', 'In which week of the month', week, WEEKS),
  oneOf('day', 'On which day of the week', day, WEEKDAYS),
  timeOf('starts', 'When it starts', starts),
  timeOf('ends', 'When it is planned to end', minutesOn(starts, lasts)),
]

export interface MeetingDay extends RegularDay {
  /** Days beforehand that every member is told; 0 for no number. */
  notice: number
  /** The percentage of the members who can call a special meeting together; 0 for none. */
  special: number
  runs: string
  minutes: string
}

export const whenTheMembersMeet = ({ notice, special, runs, minutes, ...regular }: MeetingDay): StatementPolicy => ({
  id: 'monthly-meeting-day',
  title: 'When the members meet',
  topic: 'meetings',
  kind: 'statement',
  purpose: 'So nobody has to ask when the next meeting is, and everyone has time to come to the ones that matter to them.',
  text: [
    `The members meet on ${dayWords(regular)}, at the place that the notice gives. Every member may come and speak. A meeting goes on past {ends} only if the members there vote to.`,
    `Every member is told the time and the place${notice > 0 ? ' at least {notice} ahead' : ''}, with anything these bylaws say has to be announced first. Other business can come up at the meeting.`,
    `A special meeting can be called by {runs}${special > 0 ? ', or by {special} of the members together' : ''}. Every member is told of it in the same way, and what it is for, and it decides nothing else.`,
    'The meetings are run by {runs}; when they are away, by a vice president, or someone the members there choose. The minutes are taken by {minutes} and shared with every member, who approve them at the next meeting.',
    'The members can move the meetings to another day or time; the change starts with the meeting after.',
  ].join(' '),
  terms: [
    ...dayTerms('the members meet', regular),
    ...(notice > 0 ? [daysTerm('notice', 'How long beforehand every member is told', notice)] : []),
    ...(special > 0 ? [numberOf('special', 'What percentage of the members can call a special meeting', special, '%')] : []),
    words('runs', 'Who runs the meetings', phrase(runs)),
    words('minutes', 'Who takes the minutes', phrase(minutes)),
  ],
})

/** When the board that the members elect has its regular meeting, as `board` is called: a section of its own, since the members come to know it by. */
export const whenTheBoardMeets = (board: string, regular: RegularDay): StatementPolicy => ({
  id: 'when-the-board-meets',
  title: `When the ${board} meets`,
  topic: 'meetings',
  kind: 'statement',
  purpose: 'So every director keeps the time free, and anybody with something to bring before the board knows when it meets.',
  text: [
    `The ${board} has its regular meeting on ${dayWords(regular)}, at the place that the notice gives.`,
    'It can move its regular meetings to another day or time; every director and every member is told, and the change starts with the meeting after.',
  ].join(' '),
  terms: dayTerms('the board meets', regular),
})

/** The same of the executive committee, as `executive` is called: one that has a day of its own, and does not find one between them each time. */
export const whenTheExecutiveMeets = (executive: string, regular: RegularDay): StatementPolicy => ({
  id: 'when-the-executive-meets',
  title: `When the ${executive} meets`,
  topic: 'meetings',
  kind: 'statement',
  purpose: 'So everybody on it keeps the time free, and anybody with something to bring to it knows when it meets.',
  text: `The ${executive} has its regular meeting on ${dayWords(regular)}. It can move its regular meetings to another day or time, and tells the members.`,
  terms: dayTerms(`the ${executive} meets`, regular),
  standard: EXECUTIVE_MEETS,
})

export const MONTHLY_MEETING_DAY = whenTheMembersMeet({ often: 'monthly', week: 'first', day: 'tuesday', starts: USUAL_START, lasts: USUAL_LENGTH, notice: 7, special: 10, runs: 'the president', minutes: 'the secretary' })

const MOST_THERE = {
  id: 'quorum',
  condition: all(share('members-present', 'more-than', 1, 2, 'voting-members')),
  reason: 'Half of the members or fewer are here, so the meeting cannot decide anything today. It can only set another time to meet, take a break to find more members, or close.',
}
const A_THIRD_THERE = {
  id: 'quorum',
  condition: all(share('members-present', 'at-least', 1, 3, 'voting-members')),
  reason: 'Fewer than a third of the members are here, so the meeting cannot decide anything today. It can only set another time to meet, take a break to find more members, or close.',
}
const MAJORITY = {
  id: 'majority',
  condition: all(moreThanFact('votes-for', 'votes-against')),
  reason: 'There are not more votes for it than against it.',
}
const TWO_THIRDS = {
  id: 'two-thirds',
  condition: all(share('votes-for', 'at-least', 2, 3, 'votes-cast')),
  unless: all(share('members-present', 'more-than', 1, 2, 'voting-members')),
  reason: 'With half of the members or fewer here, a motion needs two-thirds of the votes.',
}

/** What Robert's Rules goes by where a group's bylaws do not say. */
export const DECIDING_AT_A_MEETING: PermissionPolicy = {
  id: 'deciding-at-a-meeting',
  title: 'What it takes to decide something',
  topic: 'voting',
  kind: 'permission',
  purpose: 'A decision of the members should have most of them in the room, and more of those who vote for it than against it.',
  notes: 'With 14 members, 8 have to be there. Someone who abstains is there, and has not voted either way: five votes to one, with two abstaining, passes.',
  subject: 'The members',
  action: 'pass a motion at a meeting',
  facts: [VOTING_MEMBERS, MEMBERS_PRESENT, VOTES_FOR, VOTES_AGAINST],
  requirements: [MOST_THERE, MAJORITY],
  examples: [
    yes('eight-come-five-to-three', 'Eight of 14 members come, and it is five votes to three', { 'voting-members': 14, 'members-present': 8, 'votes-for': 5, 'votes-against': 3 }),
    yes('most-abstain', 'Ten come, and it is three votes to one, with six abstaining', { 'voting-members': 14, 'members-present': 10, 'votes-for': 3, 'votes-against': 1 }),
    no('seven-come', 'Exactly half come, and all seven vote for it', 'quorum', { 'voting-members': 14, 'members-present': 7, 'votes-for': 7, 'votes-against': 0 }),
    no('ten-come-tie', 'Ten come, and it is a tie', 'majority', { 'voting-members': 14, 'members-present': 10, 'votes-for': 5, 'votes-against': 5 }),
  ],
}

/** The same rule, said of as many as a board that decides alone has. */
export const DECIDING_AT_A_BOARD_MEETING: PermissionPolicy = {
  ...DECIDING_AT_A_MEETING,
  notes: 'With 8 members, 5 have to be there. Someone who abstains is there, and has not voted either way: two votes to one, with two abstaining, passes.',
  examples: [
    yes('five-come-three-to-two', 'Five of 8 members come, and it is three votes to two', { 'voting-members': 8, 'members-present': 5, 'votes-for': 3, 'votes-against': 2 }),
    yes('most-abstain', 'Six come, and it is two votes to one, with three abstaining', { 'voting-members': 8, 'members-present': 6, 'votes-for': 2, 'votes-against': 1 }),
    no('four-come', 'Exactly half come, and all four vote for it', 'quorum', { 'voting-members': 8, 'members-present': 4, 'votes-for': 4, 'votes-against': 0 }),
    no('six-come-tie', 'Six come, and it is a tie', 'majority', { 'voting-members': 8, 'members-present': 6, 'votes-for': 3, 'votes-against': 3 }),
  ],
}

/**
 * The same rule for a group whose meetings are smaller than half of it: fewer
 * can decide, and more of them have to agree. It keeps the same name, as it
 * is the same rule written another way: a group has one or the other.
 */
export const DECIDING_WITH_FEWER: PermissionPolicy = {
  id: 'deciding-at-a-meeting',
  title: 'What it takes to decide something',
  topic: 'voting',
  kind: 'permission',
  purpose:
    'A meeting should not need every member, or nothing would ever be decided; but a handful of people should not decide for everyone either. So the fewer members who come, the more of them have to agree: with a third of the members there, it takes two-thirds of the votes; with more than half there, a simple majority.',
  notes: 'With 14 members: more than half is 8, and a majority of 8 is 5. A third is 5, and two-thirds of 5 is 4. Someone who abstains has not voted either way.',
  subject: 'The members',
  action: 'pass a motion at a meeting',
  facts: [VOTING_MEMBERS, MEMBERS_PRESENT, VOTES_FOR, VOTES_AGAINST, VOTES_CAST],
  requirements: [A_THIRD_THERE, MAJORITY, TWO_THIRDS],
  examples: [
    yes('five-come-four-agree', 'Five of 14 members come, and four vote for it', {
      'voting-members': 14,
      'members-present': 5,
      'votes-for': 4,
      'votes-against': 1,
      'votes-cast': 5,
    }),
    no('five-come-three-to-two', 'Five of 14 come, and it is three votes to two', 'two-thirds', {
      'voting-members': 14,
      'members-present': 5,
      'votes-for': 3,
      'votes-against': 2,
      'votes-cast': 5,
    }),
    yes('eight-come-five-to-three', 'Eight of 14 come, and it is five votes to three', {
      'voting-members': 14,
      'members-present': 8,
      'votes-for': 5,
      'votes-against': 3,
      'votes-cast': 8,
    }),
    no('seven-come-four-to-three', 'Exactly half come, and it is four votes to three', 'two-thirds', {
      'voting-members': 14,
      'members-present': 7,
      'votes-for': 4,
      'votes-against': 3,
      'votes-cast': 7,
    }),
    no('four-come', 'Only four of 14 come, and all four vote for it', 'quorum', {
      'voting-members': 14,
      'members-present': 4,
      'votes-for': 4,
      'votes-against': 0,
      'votes-cast': 4,
    }),
    no('eight-come-tie', 'Eight of 14 come, and it is a tie', 'majority', {
      'voting-members': 14,
      'members-present': 8,
      'votes-for': 4,
      'votes-against': 4,
      'votes-cast': 8,
    }),
  ],
}

/**
 * The same again, with part of the trust given to the executive committee: a
 * meeting decides only with half of them there.
 */
export const DECIDING_WITH_THE_COMMITTEE: PermissionPolicy = {
  ...DECIDING_WITH_FEWER,
  purpose:
    'A meeting should not need every member, or nothing would ever be decided; but a handful of people should not decide for everyone either. So the fewer members who come, the more of them have to agree. And the executive committee, who will carry out what is decided, should be there to hear it: at least half of them.',
  notes:
    'With 14 members and an executive committee of 3: a third of the members is 5, and half of the committee is 2. With 8 members there, a majority of 8 is 5; with 5 there, two-thirds of 5 is 4. Someone who abstains has not voted either way.',
  facts: [
    VOTING_MEMBERS,
    MEMBERS_PRESENT,
    count('committee-size', 'the number of members of the executive committee'),
    count('committee-present', 'the number of members of the executive committee who are present'),
    VOTES_FOR,
    VOTES_AGAINST,
    VOTES_CAST,
  ],
  requirements: [
    A_THIRD_THERE,
    {
      id: 'committee-there',
      condition: all(share('committee-present', 'at-least', 1, 2, 'committee-size')),
      reason: 'Fewer than half of the executive committee are here, so the meeting cannot decide anything today.',
    },
    MAJORITY,
    TWO_THIRDS,
  ],
  examples: [
    yes('five-come-with-two-officers', 'Five of 14 come, two of the three on the committee among them, and four vote for it', {
      'voting-members': 14,
      'members-present': 5,
      'committee-size': 3,
      'committee-present': 2,
      'votes-for': 4,
      'votes-against': 1,
      'votes-cast': 5,
    }),
    no('one-officer', 'Five of 14 come, but only one of the three on the committee', 'committee-there', {
      'voting-members': 14,
      'members-present': 5,
      'committee-size': 3,
      'committee-present': 1,
      'votes-for': 4,
      'votes-against': 1,
      'votes-cast': 5,
    }),
    no('four-come', 'Only four of 14 come, the whole committee among them', 'quorum', {
      'voting-members': 14,
      'members-present': 4,
      'committee-size': 3,
      'committee-present': 3,
      'votes-for': 4,
      'votes-against': 0,
      'votes-cast': 4,
    }),
    yes('eight-come-five-to-three', 'Eight of 14 come with two of the committee, and it is five votes to three', {
      'voting-members': 14,
      'members-present': 8,
      'committee-size': 3,
      'committee-present': 2,
      'votes-for': 5,
      'votes-against': 3,
      'votes-cast': 8,
    }),
    no('eight-come-tie', 'Eight of 14 come with two of the committee, and it is a tie', 'majority', {
      'voting-members': 14,
      'members-present': 8,
      'committee-size': 3,
      'committee-present': 2,
      'votes-for': 4,
      'votes-against': 4,
      'votes-cast': 8,
    }),
    no('five-come-three-to-two', 'Five of 14 come with two of the committee, and it is three votes to two', 'two-thirds', {
      'voting-members': 14,
      'members-present': 5,
      'committee-size': 3,
      'committee-present': 2,
      'votes-for': 3,
      'votes-against': 2,
      'votes-cast': 5,
    }),
  ],
}

const DECIDING_SECTION: Section = { id: 'deciding-at-a-meeting', title: 'What it takes to decide something', policy: 'deciding-at-a-meeting' }

export interface HowMeetingsRun {
  /** How long beforehand every member is told. */
  ahead: number
  /** By motions, seconds and turns to speak, or by talking it through. */
  manner: 'motions' | 'talk'
  /** How long somebody speaks for, and how soon the minutes go out. */
  minutes: number
  after: number
  /** The agenda of the next one is started before anybody goes home. */
  next: boolean
  chair: string
  secretary: string
  booker: string
}

const holdingAMeeting = ({ ahead, manner, minutes, after, next, chair, secretary, booker }: HowMeetingsRun): Procedure => {
  const [runs, writes] = [capitalize(phrase(chair)), capitalize(phrase(secretary))]
  const motions = manner === 'motions'
  return {
    id: 'holding-the-monthly-meeting',
    title: 'Holding the members’ meeting',
    purpose: 'So every member knows when it is and can have their say, business comes up in an order nobody has to argue about, and what was decided is written down.',
    trigger: `${capitalize(days(ahead))} before a members’ meeting`,
    outcome: 'Every member has the minutes: what was proposed, and what was decided',
    steps: [
      {
        id: 'book-the-place',
        actor: capitalize(phrase(booker)),
        action: 'makes sure that a place is booked, before anybody is told of the meeting',
        details: 'The notice says where it is, so a place that only might be free is not enough.',
        policies: [{ policy: WHO_BOOKS_THE_PLACE }],
      },
      {
        id: 'announce',
        actor: writes,
        action: `sends every member the time, the place and the agenda at least ${days(ahead)} ahead`,
        details: 'Whatever the bylaws say has to be announced first is in it, word for word. Other business can still come up at the meeting.',
        policies: [],
      },
      {
        id: 'open',
        actor: runs,
        action: 'opens the meeting on time, and counts the members present who may vote',
        details: 'Without enough of them there, the meeting can only set another time, take a break to find more members, or close.',
        policies: [],
      },
      { id: 'last-minutes', actor: runs, action: 'asks for corrections to the minutes of the last meeting, which are then approved', policies: [] },
      { id: 'reports', actor: 'The officers, and the heads of the committees', action: 'say what they have done since the last meeting, and what they recommend', policies: [] },
      { id: 'business', actor: runs, action: 'takes up what the last meeting left unfinished, and then asks for new business', policies: [] },
      motions
        ? {
            id: 'propose',
            actor: 'A member',
            action: 'proposes something, as a motion, and another member seconds it',
            details: 'A second only says that somebody else thinks it worth talking about. What a committee proposes does not need one.',
            policies: [],
          }
        : { id: 'propose', actor: 'A member', action: 'proposes something, and says why', policies: [] },
      motions
        ? {
            id: 'hear',
            actor: runs,
            action: 'says the motion aloud, lets whoever made it speak first, and then hears those for and against in turn',
            details: `Nobody speaks to one motion more than twice, or for longer than ${quantityInEnglish(minutes, 'minutes')}, or a second time while someone who has not spoken wants to. The members can agree to more or less, with two-thirds of the votes.`,
            policies: [],
          }
        : {
            id: 'hear',
            actor: runs,
            action: 'asks what people think, and makes sure that everybody who wants to has spoken',
            details: `Nobody speaks for longer than ${quantityInEnglish(minutes, 'minutes')} at a time. The proposal can be changed along the way, as long as whoever made it agrees.`,
            policies: [],
          },
      {
        id: 'vote',
        actor: runs,
        action: `says ${motions ? 'the motion' : 'what is proposed'} again, asks for those in favor and then those against, and says which side has it`,
        details: 'Where nobody objects, something can be agreed without counting. Any member who doubts the result can ask for a count.',
        policies: [{ policy: 'deciding-at-a-meeting', otherwise: 'It does not pass. It can come back at a later meeting, as it was or changed.' }],
      },
      ...(next ? [{ id: 'next-agenda', actor: runs, action: 'asks what has to be taken up at the next meeting, which starts its agenda', policies: [{ policy: THE_NEXT_AGENDA.id }] }] : []),
      {
        id: 'minutes',
        actor: writes,
        action: `sends every member the minutes within ${days(after)}`,
        details: 'Each proposal as it was voted on, who made it, and whether it passed, with the count if there was one. They say what was done, and not what was said.',
        policies: [{ policy: 'the-minutes-of-a-meeting' }],
      },
    ],
  }
}

/** Whoever is reminded of the minutes, each named once: somebody can both run a meeting and take its minutes. */
const remindedOf = (chair: string, secretary: string): string => {
  const [runs, writes] = [phrase(chair), phrase(secretary)]
  if (runs.toLowerCase() === writes.toLowerCase()) return runs
  // One of two is not read as one of three.
  return /,|\b(?:and|or)\b/i.test(`${runs} ${writes}`) ? `${runs}, and to ${writes}` : `${runs} and ${writes}`
}

/** What becomes of the minutes: how soon a draft goes out, to whom, who is reminded of that, and whether it says who was there. The members' first, and then every other body's, which has its own to run it and to write. */
export const minutesOfAMeeting = ({ after, remind, names, chair, secretary }: { after: number; /** Days before a draft is due; 0 for no reminder. */ remind: number; names: boolean; chair: string; secretary: string }): StatementPolicy => ({
  id: 'the-minutes-of-a-meeting',
  title: 'The minutes of a meeting',
  topic: 'records',
  kind: 'statement',
  purpose: 'What was decided is written down while people still remember it, and everybody can read it before the next meeting.',
  text: [
    `After a meeting of the members, every member is sent a draft of the minutes by ${phrase(secretary)} within {draft-due}.`,
    ...(remind > 0 ? [`A reminder goes out {remind} before it is due, to ${remindedOf(chair, secretary)}.`] : []),
    'It goes the same way in a smaller body, such as a committee: everybody on it is sent a draft by whoever took its minutes.',
    'What is sent is a draft until the next meeting of the same body approves it.',
    '{list-names}',
  ].join(' '),
  terms: [
    daysTerm('draft-due', 'How soon after a meeting a draft of the minutes goes out', after),
    ...(remind > 0 ? [daysTerm('remind', 'How long before it is due a reminder goes out', remind)] : []),
    either('list-names', 'Whether the minutes list who was there', names, 'The minutes list everybody who was there, by name.', 'The minutes say that enough members were there to decide things, and do not list them by name.'),
  ],
})

const WHO_BOOKS_THE_PLACE: Id = 'who-books-the-place'

/** Whose task it is to book the place for a meeting, and a committee's own, which its head can see to: see policies/place-keepers.rego. */
const bookerOfThePlace = (who: string, heads: boolean): ChoicePolicy => {
  const own = 'committee-meeting'
  return {
    id: WHO_BOOKS_THE_PLACE,
    title: 'Who books the place for a meeting',
    topic: 'meetings',
    kind: 'choice',
    purpose: 'Everybody who is told of a meeting is told where it is, and finds a room there when they come.',
    notes: 'They ask whether a place is free, and write down once it is booked. An officer can do it as well.',
    lead: 'Before the notice of a meeting goes out, the place for it is booked by',
    facts: heads ? [yesNo(own, 'a committee is meeting', 'it is no meeting of a committee')] : [],
    outcomes: [...(heads ? [{ id: 'its-head', label: PLACE_BOOKERS['its-head'][0] }] : []), { id: 'whoever', label: phrase(who) }],
    cases: heads ? [{ id: 'its-own', condition: all(holds(own)), outcome: 'its-head' }] : [],
    otherwise: 'whoever',
    examples: [
      answer('the-members-in-march', 'The members meet in March', 'whoever', heads ? { [own]: false } : {}),
      ...(heads ? [answer('the-tool-committee', 'The Tool Committee meets in the shed', 'its-head', { [own]: true })] : []),
    ],
  }
}

/** Whether a meeting ends by starting on the agenda of the next. */
export const THE_NEXT_AGENDA: StatementPolicy = {
  id: 'the-next-agenda',
  title: 'The next meeting’s agenda',
  topic: 'records',
  kind: 'statement',
  purpose: 'What was left for later is not forgotten, and everybody knows early what the next meeting is about.',
  text: '{at-the-meeting} More can be added after that, in the way anything is.',
  terms: [either('at-the-meeting', 'Whether the next agenda is started at the end of a meeting', true, 'Before a meeting closes, whoever is there says what the next one has to take up, and its agenda starts with that.', 'The agenda of the next meeting is put together after a meeting, and not at the end of it.')],
}

export const MEETING_STARTERS: Starter[] = [
  asked({
    id: 'monthly-meeting',
    stage: 'meeting',
    title: 'Holding the members’ meeting',
    description:
      'The meeting where the members decide things together: announced ahead, with business in the order Robert’s Rules takes it and both sides heard before anyone votes. Most groups start here.',
    topic: 'meetings',
    chapter: 'Meetings',
    questions: [
      {
        id: 'manner',
        kind: 'choice',
        label: 'How does a meeting go?',
        options: options(
          {
            motions: ['By motions', 'Somebody proposes something, somebody seconds it, and people take turns to speak before the vote.'],
            talk: ['By talking it through', 'Somebody proposes something, everyone who wants to speaks, and then you vote. Easier for a small group.'],
          },
          'motions'
        ),
        value: 'motions',
      },
      { id: 'ahead', kind: 'number', label: 'How long beforehand is everyone told?', unit: 'days', min: 1, max: 60, value: 7 },
      {
        id: 'booker',
        kind: 'text',
        who: true,
        some: true,
        saidBy: PLACE_BOOKED,
        held: ['Vice President', 'Vice Chair', 'Vice Chairperson', 'Secretary'],
        label: 'Who books the place for a meeting?',
        note: 'They see to it before the notice goes out, which says where the meeting is. An officer always can as well.',
        value: 'the vice president',
      },
      { id: 'after', kind: 'number', label: 'How soon afterwards do they get the minutes?', unit: 'days', min: 1, max: 60, value: 7 },
      {
        id: 'committees-place',
        more: true,
        kind: 'choice',
        label: 'Who books the place when a committee meets?',
        options: options({
          heads: ['The head of that committee', 'They know who comes, and what they need there.'],
          same: ['The same person', 'One person asks every place, so nothing is booked twice.'],
        }),
        value: 'heads',
      },
      {
        id: 'remind',
        more: true,
        kind: 'number',
        label: 'How long before that is a reminder sent?',
        unit: 'days',
        note: 'To whoever runs the meeting and whoever takes the minutes. With 0, nobody is reminded.',
        remindsOf: 'after',
        min: 0,
        max: 30,
        value: 2,
      },
      {
        id: 'names',
        more: true,
        kind: 'choice',
        label: 'Do the minutes list everybody who was there?',
        options: options(
          {
            no: ['No, only that enough members were there', 'What Robert’s Rules goes by: it has them say who ran the meeting, and who took the minutes.'],
            yes: ['Yes, by name', 'For a group where coming to the meetings counts for something. Everybody who gets the minutes can then see who was there.'],
          },
          'no'
        ),
        value: 'no',
      },
      {
        id: 'next',
        more: true,
        kind: 'choice',
        label: 'Is the agenda of the next meeting started before this one ends?',
        options: options(
          {
            no: ['No, it is put together later', 'What Robert’s Rules goes by. What was left unfinished comes back by itself.'],
            yes: ['Yes, everybody says what it has to take up', 'It takes a few minutes, while people still remember what was left.'],
          },
          'no'
        ),
        value: 'no',
      },
      { id: 'minutes', more: true, kind: 'number', label: 'How long can someone speak at a time?', unit: 'minutes', note: 'Robert’s Rules has ten.', min: 1, max: 60, value: 10 },
      { id: 'chair', more: true, kind: 'text', who: true, label: 'Who runs it?', value: 'the president' },
      { id: 'secretary', more: true, kind: 'text', who: true, label: 'Who sends the notice, and takes the minutes?', value: 'the secretary' },
    ],
    // A group that took this up before it asked about the minutes and the place has all of it still.
    besides: ['the-minutes-of-a-meeting', 'the-next-agenda', WHO_BOOKS_THE_PLACE],
    fill: (answers) => {
      const [after, next, chair, secretary, booker] = [answers.number('after'), answers.choice('next') === 'yes', answers.text('chair'), answers.text('secretary'), answers.text('booker')]
      return {
        procedures: [
          holdingAMeeting({
            ahead: answers.number('ahead'),
            manner: answers.choice('manner') as HowMeetingsRun['manner'],
            minutes: answers.number('minutes'),
            after,
            next,
            chair,
            secretary,
            booker,
          }),
        ],
        policies: [
          MONTHLY_MEETING_DAY,
          DECIDING_AT_A_MEETING,
          // Nobody is reminded of the minutes before there was a meeting.
          minutesOfAMeeting({ after, remind: daysBefore(answers.number('remind'), after), names: answers.choice('names') === 'yes', chair, secretary }),
          bookerOfThePlace(booker, answers.choice('committees-place') === 'heads'),
          ...(next ? [THE_NEXT_AGENDA] : []),
        ],
        bylaws: {
          article: 'Meetings',
          sections: [{ id: 'monthly-meeting-day', title: 'When the members meet', policy: 'monthly-meeting-day' }, DECIDING_SECTION],
        },
      }
    },
  }),
  {
    id: 'what-it-takes-to-decide',
    stage: 'meeting',
    title: 'What it takes to decide something',
    description:
      'How many members have to be there, and how many have to agree: more than half of them, and more votes for than against, which is what Robert’s Rules goes by where the bylaws do not say.',
    topic: 'voting',
    procedures: [],
    policies: [DECIDING_AT_A_MEETING],
    bylaws: { article: 'Meetings', sections: [DECIDING_SECTION] },
  },
  {
    id: 'deciding-with-fewer',
    stage: 'meeting',
    title: 'Deciding when fewer members come',
    description:
      'The same rule for a group that seldom has half of its members in the room. A third can decide, with two-thirds of the votes, so a small meeting decides only with most of the room behind it. Use it in place of "What it takes to decide something".',
    topic: 'voting',
    procedures: [],
    policies: [DECIDING_WITH_FEWER],
    replaces: [DECIDING_WITH_FEWER.id],
    bylaws: { article: 'Meetings', sections: [DECIDING_SECTION] },
  },
  {
    id: 'deciding-with-the-committee',
    stage: 'meeting',
    title: 'Deciding with the executive committee there',
    description:
      'Deciding when fewer members come, written so that half of the executive committee also has to be there. Use it in place of "What it takes to decide something", for a group that wants its officers to hear every decision they will carry out.',
    topic: 'voting',
    procedures: [],
    policies: [DECIDING_WITH_THE_COMMITTEE],
    replaces: [DECIDING_WITH_THE_COMMITTEE.id],
    bylaws: { article: 'Meetings', sections: [DECIDING_SECTION] },
  },
  CHANGING_A_DECISION_STARTER,
]
