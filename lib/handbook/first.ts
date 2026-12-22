import { ABOUT_LABELS, sayAbout } from './about.ts'
import { BASICS, buildBasic } from './basics.ts'
import { BOARD_SPECIAL } from './basics/meetings.ts'
import { options } from './basics/write.ts'
import { isTimeZone, type About, type Handbook, type Id, type Said } from './model.ts'
import { readAnswers, type Answers, type Question } from './questions.ts'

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

const OFFICERS = {
  president: { title: 'President', duties: 'Runs the meetings, and speaks for the group.' },
  'vice-president': { title: 'Vice President', duties: 'Runs the meetings when the president is away, and becomes president if that office empties.' },
  secretary: { title: 'Secretary', duties: 'Keeps the list of members and the minutes, and sends out notices.' },
  treasurer: { title: 'Treasurer', duties: 'Looks after the money, keeps the accounts, and pays the bills.' },
} as const

const VOTES = questionOf('who-belongs', 'votes') as Extract<Question, { kind: 'choice' }>
const OF_MEMBERS = { question: 'votes', is: ['members', 'elect'] }
const OF_DELEGATES = { question: 'votes', is: ['delegates'] }
const WITH_BOARD = { question: 'votes', is: ['elect'] }
const BY_ITS_BOARD = { question: 'votes', is: ['board'] }

export const FIRST_QUESTIONS: readonly Question[] = [
  { id: 'name', kind: 'text', needed: true, label: 'What is your group called?', example: 'Maple Street Community Garden', value: '' },
  { id: 'purpose', kind: 'text', needed: true, lines: 3, label: 'What is it for, in a sentence or two?', example: 'To bring neighbors together to look after a shared garden.', value: '' },
  // What a group like it comes to need is what its checklist has: nothing here goes in the bylaws.
  { id: 'about', kind: 'several', label: 'What does it do, or have?', note: 'Your checklist then has what a group like yours comes to need, and leaves out the rest. None of this goes in the bylaws, and you can change it whenever you like.', options: options(ABOUT_LABELS), value: [] },
  // The two that have a vote apart, and between them what most groups with members come to: they elect a board, which is asked about with who acts between meetings on the checklist.
  {
    ...VOTES,
    options: [VOTES.options[0], ...options({ elect: ['Everyone who belongs to it, and they elect a board', 'As in an owners’ association, a league or a large club: the board looks after things between their meetings.'] }), ...VOTES.options.slice(1)],
  },
  { ...questionOf('leading', 'directors'), label: 'How many directors are on the board?', when: WITH_BOARD },
  { ...questionOf('directors', 'fewest'), when: BY_ITS_BOARD },
  { ...questionOf('directors', 'most'), when: BY_ITS_BOARD },
  questionOf('who-belongs', 'appointed'),
  questionOf('who-belongs', 'appoints'),
  questionOf('who-belongs', 'appointed-seats'),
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
  { id: 'organizations-dues', kind: 'choice', label: 'Does each organization pay dues?', note: 'Not how much: that can change every year, so it goes somewhere easier to change.', options: options({ yes: 'Yes, once a year', no: 'No' }), value: 'yes', when: OF_DELEGATES },
  { id: 'dues', kind: 'choice', label: 'Do members pay dues?', note: 'Not how much: that can change every year, so it goes somewhere easier to change.', options: options({ yes: 'Yes, once a year', no: 'No' }), value: 'yes', when: OF_MEMBERS },
  { ...questionOf('good-standing', 'dues-set-by'), more: true, when: { question: 'dues', is: ['yes'] } },
  // From here on, asked of a board as much as of members.
  { ...questionOf('meetings', 'often'), label: 'How often do they meet?' },
  { ...questionOf('meetings', 'day'), note: 'In the first week of the month.' },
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
  { ...questionOf('electing', 'month'), note: 'At their meeting that month.' },
  { ...questionOf('electing', 'vacancy'), more: true },
  { ...questionOf('leading', 'meets'), id: 'executive-meets', more: true, label: 'How often do the officers meet as the executive committee?', note: 'They can always be called together in between.', when: { question: 'votes', is: ['members', 'board', 'delegates'] } },
  { ...questionOf('leading', 'meets'), id: 'board-meets', more: true, label: 'How often does the board meet?', when: WITH_BOARD },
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
  { ...questionOf('directors', 'term'), id: 'director-term', more: true, when: { question: 'votes', is: ['board', 'elect'] } },
  { ...questionOf('changing-the-bylaws', 'notice'), id: 'change-notice', more: true, label: 'How long before the meeting do they see a change to the bylaws, word for word?' },
  { ...questionOf('changing-the-bylaws', 'votes'), id: 'change-votes', more: true, label: 'How many of the votes does a change to the bylaws take?' },
]

/** What each item it settles was answered, where that is not what most groups say. */
const answersFrom = (answers: Answers): Record<Id, Said> => {
  const votes = answers.choice('votes')
  const [alone, elected, sent] = [votes === 'board', votes === 'elect', votes === 'delegates']
  const joining = answers.choice(sent ? 'joining-organizations' : 'joining')
  return {
    'name-and-purpose': { name: answers.text('name'), purpose: answers.text('purpose'), serves: '' },
    // Asked nothing that was not said here: what somebody does before they join is on the checklist.
    'who-belongs': {
      votes: elected ? 'members' : votes,
      called: answers.text('called'),
      be: alone ? '' : answers.text('be'),
      age: '0',
      hours: '0',
      first: [],
      joins: [],
      decides: !alone && joining === 'anyone' ? 'nobody' : 'members',
      ...(alone ? { appointed: answers.choice('appointed'), appoints: answers.text('appoints'), 'appointed-seats': String(answers.number('appointed-seats')) } : {}),
      ...(sent
        ? { organizations: answers.text('organizations'), sends: answers.choice('sends'), delegates: String(answers.number('delegates')), per: String(answers.number('per')), 'most-delegates': String(answers.number('most-delegates')) }
        : {}),
    },
    // A board gives its time: what else it gives is on the checklist.
    'good-standing': { dues: alone ? 'no' : answers.choice(sent ? 'organizations-dues' : 'dues'), 'dues-set-by': answers.choice('dues-set-by'), hours: '0', waivable: 'no' },
    officers: {
      offices: Object.entries(OFFICERS).flatMap(([value, office]) => (answers.several('officers').includes(value) ? [{ ...office }] : [])),
      term: String(answers.number('term')),
      'in-a-row': '0',
    },
    electing: { month: answers.choice('month'), vacancy: answers.choice('vacancy') },
    meetings: { often: answers.choice('often'), day: answers.choice('day'), notice: String(answers.number('meeting-notice')), special: String(answers.number(alone ? 'board-special' : 'special')) },
    deciding: { rule: answers.choice('quorum') },
    leading: elected ? { leads: 'board', directors: String(answers.number('directors')), meets: answers.choice('board-meets') } : { seated: [], meets: answers.choice('executive-meets') },
    // Only where there is a board: what was asked, and no rule on what was not.
    ...(alone || elected
      ? { directors: { fewest: String(answers.number('fewest')), most: String(answers.number('most')), term: String(answers.number('director-term')), staggered: 'yes', 'in-a-row': '0' } }
      : {}),
    'rules-of-order': {},
    'changing-the-bylaws': { notice: String(answers.number('change-notice')), votes: answers.choice('change-votes') },
  }
}

/** The items of the checklist it settles. */
export const FIRST_ITEMS: readonly Id[] = ['name-and-purpose', 'who-belongs', 'good-standing', 'officers', 'electing', 'meetings', 'deciding', 'leading', 'directors', 'rules-of-order', 'changing-the-bylaws']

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
  sayAbout(handbook, answers.several('about') as About[])
  // Nobody is asked for it: their browser knows, and only dates turn on it.
  if (timeZone && !handbook.organization.timeZone && isTimeZone(timeZone)) handbook.organization.timeZone = timeZone
}
