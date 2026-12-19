import { BASICS, buildBasic } from './basics.ts'
import { options } from './basics/write.ts'
import { isTimeZone, type Handbook, type Id, type Said } from './model.ts'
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

export const FIRST_QUESTIONS: readonly Question[] = [
  { id: 'name', kind: 'text', needed: true, label: 'What is your group called?', example: 'Maple Street Community Garden', value: '' },
  { id: 'purpose', kind: 'text', needed: true, lines: 3, label: 'What is it for, in a sentence or two?', example: 'To bring neighbors together to look after a shared garden.', value: '' },
  {
    id: 'joining',
    kind: 'choice',
    label: 'How does someone become a member?',
    options: options({ welcomed: 'The members say yes at a meeting', anyone: 'Anyone who asks is a member' }),
    value: 'welcomed',
  },
  { id: 'dues', kind: 'choice', label: 'Do members pay dues?', note: 'Not how much: that can change every year, so it goes somewhere easier to change.', options: options({ yes: 'Yes, once a year', no: 'No' }), value: 'yes' },
  { ...questionOf('good-standing', 'dues-set-by'), more: true, when: { question: 'dues', is: ['yes'] } },
  { ...questionOf('meetings', 'often'), label: 'How often do the members meet?' },
  { ...questionOf('meetings', 'day'), note: 'In the first week of the month.' },
  { ...questionOf('meetings', 'notice'), id: 'meeting-notice', more: true },
  { ...questionOf('meetings', 'special'), more: true },
  {
    id: 'officers',
    kind: 'several',
    label: 'Which officers do you have?',
    note: 'You can add others, or call them something else, later on.',
    options: Object.entries(OFFICERS).map(([value, { title }]) => ({ value, label: title })),
    value: Object.keys(OFFICERS),
  },
  questionOf('electing', 'month'),
  { ...questionOf('electing', 'vacancy'), more: true },
  { ...questionOf('leading', 'meets'), id: 'executive-meets', more: true, label: 'How often do the officers meet as the executive committee?', note: 'They can always be called together in between.' },
  {
    id: 'quorum',
    more: true,
    kind: 'choice',
    label: 'How many members have to be there to decide something?',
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
  { ...questionOf('changing-the-bylaws', 'notice'), id: 'change-notice', more: true, label: 'How long before the meeting do members see a change to the bylaws, word for word?' },
  { ...questionOf('changing-the-bylaws', 'votes'), id: 'change-votes', more: true, label: 'How many of the votes does a change to the bylaws take?' },
]

/** What each item it settles was answered, where that is not what most groups say. */
const answersFrom = (answers: Answers): Record<Id, Said> => ({
  'name-and-purpose': { name: answers.text('name'), purpose: answers.text('purpose'), serves: '' },
  // Asked nothing that was not said here: what somebody does before they join is on the checklist.
  'who-belongs': { age: '0', hours: '0', first: [], decides: answers.choice('joining') === 'anyone' ? 'nobody' : 'members' },
  'good-standing': { dues: answers.choice('dues'), 'dues-set-by': answers.choice('dues-set-by'), hours: '0', waivable: 'no' },
  officers: {
    offices: Object.entries(OFFICERS).flatMap(([value, office]) => (answers.several('officers').includes(value) ? [{ ...office }] : [])),
    term: String(answers.number('term')),
    'in-a-row': '0',
  },
  electing: { month: answers.choice('month'), vacancy: answers.choice('vacancy') },
  meetings: { often: answers.choice('often'), day: answers.choice('day'), notice: String(answers.number('meeting-notice')), special: String(answers.number('special')) },
  deciding: { rule: answers.choice('quorum') },
  leading: { seated: [], meets: answers.choice('executive-meets') },
  'rules-of-order': {},
  'changing-the-bylaws': { notice: String(answers.number('change-notice')), votes: answers.choice('change-votes') },
})

/** The items of the checklist it settles. */
export const FIRST_ITEMS: readonly Id[] = ['name-and-purpose', 'who-belongs', 'good-standing', 'officers', 'electing', 'meetings', 'deciding', 'leading', 'rules-of-order', 'changing-the-bylaws']

/** Write it, in the order the bylaws have it. */
export const writeFirst = (handbook: Handbook, answers: Answers, timeZone?: string): void => {
  const given = answersFrom(answers)
  for (const basic of BASICS) {
    if (!FIRST_ITEMS.includes(basic.id)) continue
    const said = given[basic.id]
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
  // Nobody is asked for it: their browser knows, and only dates turn on it.
  if (timeZone && !handbook.organization.timeZone && isTimeZone(timeZone)) handbook.organization.timeZone = timeZone
}
