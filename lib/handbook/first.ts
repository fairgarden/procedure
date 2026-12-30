import { ABOUT_LABELS, sayAbout } from './about.ts'
import { BASICS, buildBasic } from './basics.ts'
import { whichOrganization } from './basics/directors.ts'
import { KIND_OF_ORGANIZATION, KIND_QUESTIONS, UNSAID, type Tie } from './basics/kind.ts'
import { BOARD_SPECIAL } from './basics/meetings.ts'
import { options } from './basics/write.ts'
import { FOUNDING_AGREEMENT } from './library/founding.ts'
import { keepingClear } from './meeting-days.ts'
import { isTimeZone, type About, type Handbook, type Id, type RegularMeeting, type Said } from './model.ts'
import { readAnswers, type Answers, type Question } from './questions.ts'
import { buildStarter, STARTERS } from './starters.ts'

/**
 * A first draft: the least a group needs to have bylaws at all, from one page
 * of questions. What it does not ask is written the way Robert's Rules has it,
 * or with no rule at all, so that nobody finds a rule in their bylaws that
 * they were never asked about. Where those bylaws need a number or a choice
 * Robert's Rules has no answer to, such as how many days' notice, it is asked
 * here, folded away with the answer most groups give. Everything past that is
 * on the checklist, one thing at a time.
 */

const questionOf = (basic: Id, id: Id): Question => BASICS.find((candidate) => candidate.id === basic)!.questions.find((question) => question.id === id)!

/** What a new group starts from, in place of a list of the members it has. */
const FOUNDING = STARTERS.find(({ id }) => id === FOUNDING_AGREEMENT)!
const foundingAsked = (id: Id) => FOUNDING.questions!.find((question) => question.id === id)!
const JUST_STARTING = { question: 'starting', is: ['new'] }

const OFFICERS = {
  president: { title: 'President', duties: 'Runs the meetings, and speaks for the group.' },
  'vice-president': { title: 'Vice President', duties: 'Books the place for meetings, runs the meetings when the president is away, and becomes president if that office empties.' },
  secretary: { title: 'Secretary', duties: 'Keeps the list of members and the minutes, and sends out notices.' },
  treasurer: { title: 'Treasurer', duties: 'Looks after the money, keeps the accounts, and pays the bills.' },
} as const

const VOTES = questionOf('who-belongs', 'votes') as Extract<Question, { kind: 'choice' }>
const OF_MEMBERS = { question: 'votes', is: ['members', 'elect'] }
const OF_DELEGATES = { question: 'votes', is: ['delegates'] }
const WITH_BOARD = { question: 'votes', is: ['elect'] }
const BY_ITS_BOARD = { question: 'votes', is: ['board', 'supporting'] }
const SUPPORTING = { question: 'votes', is: ['supporting'] }
const kindAsked = (id: Id) => KIND_QUESTIONS.find((question) => question.id === id)!

/** How it is tied to the one it supports, with how many of the directors that one appoints: the one answer says both. */
const TIED: Readonly<Record<string, { appointed: 'all' | 'most' | 'some' | 'no'; tie: Tie }>> = {
  most: { appointed: 'most', tie: 'chosen' },
  all: { appointed: 'all', tie: 'chosen' },
  shared: { appointed: 'no', tie: 'shared' },
  some: { appointed: 'some', tie: 'works-with' },
  none: { appointed: 'no', tie: 'works-with' },
}

const IF_THE_BOARD_MEETS = { when: WITH_BOARD, unless: { question: 'board-meets', is: ['called'] }, more: true } as const

export const FIRST_QUESTIONS: readonly Question[] = [
  { id: 'name', kind: 'text', needed: true, label: 'What is your group called?', example: 'Maple Street Community Garden', value: '' },
  { id: 'purpose', kind: 'text', needed: true, lines: 3, label: 'What is it for, in a sentence or two?', example: 'To bring neighbors together to look after a shared garden.', value: '' },
  // One that has members has a list of them, which goes in Members; nobody has ever said who those of a new one are.
  {
    id: 'starting',
    kind: 'choice',
    label: 'Is it just starting?',
    options: options({
      existing: ['No, it has members already', 'The list of them goes in Members, and not here.'],
      new: ['Yes, it is new', 'A founding agreement then names the first members. It does what articles of incorporation do, whether or not you ever file any.'],
    }),
    value: 'existing',
  },
  {
    ...foundingAsked('founders'),
    label: 'Who is starting it?',
    note: 'One person a line. Where somebody takes an office, put it after a comma. They are its first members, or its first directors where only a board votes. Only names: Members asks for their addresses, to invite them.',
    when: JUST_STARTING,
  } as Question,
  { ...foundingAsked('incorporated'), when: JUST_STARTING },
  // What a group like it comes to need is what its checklist has: nothing here goes in the bylaws.
  { id: 'about', kind: 'several', label: 'What does it do, or have?', note: 'Your checklist then has what a group like yours comes to need, and leaves out the rest. None of this goes in the bylaws, and you can change it whenever you like.', options: options(ABOUT_LABELS), value: [] },
  // Who votes is one question, and here it is the kinds people know: members alone, or with a board they elect, which is asked about with who acts between meetings on the checklist; and a board alone, or one there to support another organization, whose tax law is its own.
  {
    ...VOTES,
    label: 'What kind of organization is it?',
    note: 'Go by who decides in the end. It is as true of a group that has never filed anything.',
    options: [
      ...options({
        members: ['Directed by its members', VOTES.options[0].note!],
        elect: ['Directed by its members, who elect a board', 'As an owners’ association, a league or a large society: the board looks after things between their meetings.'],
        board: ['Directed by its board', VOTES.options[1].note!],
        supporting: ['A supporting organization', 'There to support one other organization, which often chooses some of its directors, as with a hospital’s foundation. If members of its own vote, it is directed by them.'],
        delegates: ['A federation of organizations', VOTES.options[2].note!],
      }),
    ],
  },
  { ...whichOrganization('supports', SUPPORTING, 'Which organization does it support?') },
  {
    id: 'tied',
    kind: 'choice',
    label: 'How are the two tied together?',
    note: 'The tax law has three types of supporting organization, by this.',
    options: options({
      most: ['It appoints more than half of the directors', 'Type I.'],
      all: ['It appoints all of them', 'Type I as well.'],
      shared: ['The same people direct both', 'Type II.'],
      some: ['It appoints some of them', 'Often Type III, where the two work closely together as well.'],
      none: ['It appoints none, and the two work closely together', 'Type III.'],
    }),
    when: SUPPORTING,
    value: 'most',
  },
  { id: 'tied-seats', kind: 'number', label: 'How many of the directors does it appoint?', when: { question: 'tied', is: ['some'] }, min: 1, max: 25, value: 2 },
  { ...questionOf('leading', 'directors'), label: 'How many directors are on the board?', when: WITH_BOARD },
  { ...questionOf('directors', 'fewest'), when: BY_ITS_BOARD },
  { ...questionOf('directors', 'most'), when: BY_ITS_BOARD },
  questionOf('who-belongs', 'appointed'),
  questionOf('who-belongs', 'appoints'),
  questionOf('who-belongs', 'appointed-seats'),
  // Said only where somebody says it: the rest of it is on the checklist.
  {
    ...kindAsked('kind'),
    more: true,
    label: 'Which kind of non-profit is it most like?',
    options: [...options({ [UNSAID]: ['We do not know yet', 'It is on your checklist, for when you do.'] }), ...(kindAsked('kind') as typeof VOTES).options],
    unless: SUPPORTING,
    value: UNSAID,
  } as Question,
  ...['under', 'which', 'support'].map((id) => ({ ...kindAsked(id), more: true as const })),
  { ...questionOf('who-belongs', 'called'), more: undefined, when: OF_MEMBERS },
  ...['organizations', 'sends', 'delegates', 'per', 'most-delegates'].map((id) => questionOf('who-belongs', id)),
  { ...questionOf('who-belongs', 'be'), when: { question: 'votes', is: ['members', 'elect', 'delegates'] } },
  {
    id: 'joining',
    kind: 'choice',
    label: 'How does someone become a member?',
    options: options({ welcomed: 'The members say yes at a meeting', anyone: 'Anyone who asks is a member' }),
    value: 'welcomed',
    when: OF_MEMBERS,
  },
  { id: 'joining-organizations', kind: 'choice', label: 'How does another organization join?', options: options({ welcomed: 'The delegates say yes at a meeting', anyone: 'Any that asks can join' }), value: 'welcomed', when: OF_DELEGATES },
  { id: 'organizations-dues', kind: 'choice', label: 'Does each organization pay dues?', note: 'Not how much: that can change every year, so it goes somewhere easier to change.', options: options({ yes: 'Yes', no: 'No' }), value: 'yes', when: OF_DELEGATES },
  { id: 'dues', kind: 'choice', label: 'Do members pay dues?', note: 'Not how much: that can change every year, so it goes somewhere easier to change.', options: options({ yes: 'Yes', no: 'No' }), value: 'yes', when: OF_MEMBERS },
  { ...questionOf('good-standing', 'dues-set-by'), more: true, when: { question: 'dues', is: ['yes'] } },
  // From here on, asked of a board as much as of members.
  { ...questionOf('meetings', 'often'), label: 'How often do they meet?' },
  ...['year', 'first-month', 'last-month'].map((id) => ({ ...questionOf('meetings', id), more: true as const })),
  { ...questionOf('meetings', 'day'), note: 'In the first week of the month, from 6:30 p.m. to 7:30 p.m., unless you say otherwise under the other choices.' },
  { ...questionOf('meetings', 'week'), more: true },
  { ...questionOf('meetings', 'starts'), more: true },
  { ...questionOf('meetings', 'lasts'), more: true },
  { ...questionOf('meetings', 'notice'), id: 'meeting-notice', more: true },
  { ...questionOf('meetings', 'special'), more: true, label: 'What percentage of them together can call a special meeting?', unless: BY_ITS_BOARD },
  { ...questionOf('meetings', 'special'), id: 'board-special', more: true, label: 'What percentage of the directors together can call a special meeting?', value: BOARD_SPECIAL, when: BY_ITS_BOARD } as Question,
  {
    id: 'officers',
    kind: 'several',
    label: 'Which officers do you have?',
    note: 'You can add others, or call them something else, later on.',
    options: Object.entries(OFFICERS).map(([value, { title }]) => ({ value, label: title })),
    value: Object.keys(OFFICERS),
  },
  { ...questionOf('electing', 'month'), more: true, note: 'At their meeting that month.' },
  { ...questionOf('electing', 'vacancy'), more: true },
  { ...questionOf('leading', 'meets'), id: 'executive-meets', more: true, label: 'How often do the officers meet as the executive committee?', note: 'They can always be called together in between.', when: { question: 'votes', is: ['members', 'board', 'supporting', 'delegates'] } },
  { ...questionOf('leading', 'meets'), id: 'board-meets', more: true, label: 'How often does the board meet?', when: WITH_BOARD },
  { ...questionOf('leading', 'week'), ...IF_THE_BOARD_MEETS, id: 'board-week', label: 'In which week of the month does the board meet?', note: undefined },
  { ...questionOf('leading', 'day'), ...IF_THE_BOARD_MEETS, id: 'board-day', label: 'On which day of the week does the board meet?' },
  { ...questionOf('leading', 'starts'), ...IF_THE_BOARD_MEETS, id: 'board-starts', label: 'At what time does the board’s meeting start?', note: undefined },
  { ...questionOf('leading', 'lasts'), ...IF_THE_BOARD_MEETS, id: 'board-lasts', label: 'How long is the board’s meeting planned for?', note: undefined },
  {
    id: 'quorum',
    more: true,
    kind: 'choice',
    label: 'How many of them have to be there to decide something?',
    options: options(
      {
        majority: 'More than 50% of them',
        third: ['A third of them', 'When 50% or fewer came, it takes two-thirds of the votes.'],
      },
      'majority'
    ),
    value: 'majority',
  },
  { ...questionOf('officers', 'term'), label: 'How long does an officer serve?', more: true },
  { ...questionOf('directors', 'term'), id: 'director-term', more: true, when: { question: 'votes', is: ['board', 'supporting', 'elect'] } },
  { ...questionOf('changing-the-bylaws', 'notice'), id: 'change-notice', more: true, label: 'How long before the meeting do they see a change to the bylaws, word for word?' },
  { ...questionOf('changing-the-bylaws', 'votes'), id: 'change-votes', more: true, label: 'How many of the votes does a change to the bylaws take?' },
  { ...questionOf('changing-the-bylaws', 'at-meeting'), id: 'change-at-meeting', more: true, label: 'Can the words of a change to the bylaws still be changed at the meeting?' },
]

/** The same, for a group that is a part of another organization: starting from days when that one's own board or members do not meet. */
export const firstQuestions = (handbook: Pick<Handbook, 'origins'>): Question[] => {
  const clear = keepingClear(handbook, FIRST_QUESTIONS)
  const [week, day] = ['week', 'day'].map((id) => clear.find((question) => question.id === id)?.value) as [RegularMeeting['week'], RegularMeeting['day']]
  const inWeek = clear.map((question): Question => (question.id === 'day' && question.note ? { ...question, note: question.note.replace('the first week', `the ${week} week`) } : question))
  return keepingClear(handbook, inWeek, { besides: [{ week, day }], week: 'board-week', day: 'board-day' })
}

/** What each item it settles was answered, where that is not what most groups say. */
const answersFrom = (answers: Answers): Record<Id, Said> => {
  const votes = answers.choice('votes')
  const [supporting, elected, sent] = [votes === 'supporting', votes === 'elect', votes === 'delegates']
  const alone = votes === 'board' || supporting
  const tied = TIED[answers.choice('tied')]
  const appointed = supporting
    ? { appointed: tied.appointed, appoints: answers.text('supports'), 'appointed-seats': String(answers.number('tied-seats')) }
    : { appointed: answers.choice('appointed'), appoints: answers.text('appoints'), 'appointed-seats': String(answers.number('appointed-seats')) }
  const joining = answers.choice(sent ? 'joining-organizations' : 'joining')
  return {
    'name-and-purpose': { name: answers.text('name'), purpose: answers.text('purpose'), serves: '' },
    ...(supporting
      ? { [KIND_OF_ORGANIZATION]: { kind: 'charity', support: 'supporting', supports: answers.text('supports'), tie: tied.tie } }
      : answers.choice('kind') !== UNSAID
        ? { [KIND_OF_ORGANIZATION]: { kind: answers.choice('kind'), under: answers.text('under'), which: answers.text('which'), support: answers.choice('support') } }
        : {}),
    // Asked nothing that was not said here: what somebody does before they join is on the checklist.
    'who-belongs': {
      votes: elected ? 'members' : supporting ? 'board' : votes,
      called: answers.text('called'),
      be: alone ? '' : answers.text('be'),
      age: '0',
      hours: '0',
      first: [],
      joins: [],
      decides: !alone && joining === 'anyone' ? 'nobody' : 'members',
      ...(alone ? appointed : {}),
      ...(sent
        ? { organizations: answers.text('organizations'), sends: answers.choice('sends'), delegates: String(answers.number('delegates')), per: String(answers.number('per')), 'most-delegates': String(answers.number('most-delegates')) }
        : {}),
    },
    // A board gives its time: what else it gives is on the checklist.
    'good-standing': { dues: alone ? 'no' : answers.choice(sent ? 'organizations-dues' : 'dues'), 'dues-set-by': answers.choice('dues-set-by'), hours: '0', waivable: 'no', 'kept-by': answers.several('officers').includes('treasurer') ? 'the treasurer' : 'an officer' },
    officers: {
      offices: Object.entries(OFFICERS).flatMap(([value, office]) => (answers.several('officers').includes(value) ? [{ ...office }] : [])),
      term: String(answers.number('term')),
      'in-a-row': '0',
    },
    electing: { month: answers.choice('month'), vacancy: answers.choice('vacancy') },
    meetings: { often: answers.choice('often'), year: answers.choice('year'), 'first-month': answers.choice('first-month'), 'last-month': answers.choice('last-month'), week: answers.choice('week'), day: answers.choice('day'), starts: answers.time('starts'), lasts: answers.choice('lasts'), notice: String(answers.number('meeting-notice')), special: String(answers.number(alone ? 'board-special' : 'special')) },
    deciding: { rule: answers.choice('quorum') },
    leading: elected ? { leads: 'board', directors: String(answers.number('directors')), meets: answers.choice('board-meets'), week: answers.choice('board-week'), day: answers.choice('board-day'), starts: answers.time('board-starts'), lasts: answers.choice('board-lasts') } : { seated: [], meets: answers.choice('executive-meets') },
    // Only where there is a board: what was asked, and no rule on what was not.
    ...(alone || elected
      ? { directors: { fewest: String(answers.number('fewest')), most: String(answers.number('most')), term: String(answers.number('director-term')), staggered: 'yes', 'in-a-row': '0' } }
      : {}),
    'rules-of-order': {},
    'changing-the-bylaws': { notice: String(answers.number('change-notice')), votes: answers.choice('change-votes'), 'at-meeting': answers.choice('change-at-meeting') },
  }
}

/** The items of the checklist it settles. */
export const FIRST_ITEMS: readonly Id[] = ['name-and-purpose', KIND_OF_ORGANIZATION, 'who-belongs', 'good-standing', 'officers', 'electing', 'meetings', 'deciding', 'leading', 'directors', 'rules-of-order', 'changing-the-bylaws']

/** Write it, in the order the bylaws have it. */
export const writeFirst = (handbook: Handbook, answers: Answers, timeZone?: string): void => {
  const given = answersFrom(answers)
  for (const basic of BASICS) {
    if (!FIRST_ITEMS.includes(basic.id)) continue
    const said = given[basic.id]
    if (!said) continue
    buildBasic(
      handbook,
      basic,
      readAnswers(basic.questions, (id) => {
        if (Object.hasOwn(said, id)) return said[id]
        const question = basic.questions.find((candidate) => candidate.id === id)
        return question?.kind === 'number' ? String(question.value) : question?.value
      })
    )
  }
  if (answers.choice('starting') === 'new') {
    const said: Said = { name: answers.text('name'), purpose: answers.text('purpose'), founders: answers.text('founders'), incorporated: answers.choice('incorporated') }
    buildStarter(handbook, FOUNDING, readAnswers(FOUNDING.questions!, (id) => said[id]))
  }
  sayAbout(handbook, answers.several('about') as About[])
  // Nobody is asked for it: their browser knows, and only dates turn on it.
  if (timeZone && !handbook.organization.timeZone && isTimeZone(timeZone)) handbook.organization.timeZone = timeZone
}
