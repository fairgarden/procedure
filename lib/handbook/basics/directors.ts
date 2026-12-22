import type { Basic } from '../basics.ts'
import { hasBoard } from '../bodies.ts'
import { LONGEST_NAME } from '../limits.ts'
import type { Appointed, Directors } from '../library/directors.ts'
import { theDirectors } from '../library/directors.ts'
import type { Answers, Question } from '../questions.ts'
import { options, phrase } from './write.ts'

/** The basic about the people on a board, whether it is all there is or the members elect it; and what is asked wherever another organization has a say. */

type When = Question['when']

/** Which organization it is: asked once, and there for every other question that asks it. */
export const whichOrganization = (id: string, when: When, label = 'Which organization?'): Question => ({
  id,
  kind: 'text',
  needed: true,
  most: LONGEST_NAME,
  theirs: true,
  label,
  example: 'Maple Street Foundation',
  when,
  value: '',
})

/** The name of another organization, in the middle of a sentence. */
export const organizationIn = (answers: Answers, id: string): string => phrase(answers.text(id)) || 'another organization'

const SOME: Record<string, string> = { no: 'No', some: 'Yes, some of them', most: 'Yes, more than half of them' }

/** Whether another organization appoints any of the directors, how many, and which organization that is. `every`: it can be all of them. */
export const appointedAsked = (when: When, { every, more }: { every: boolean; more?: true }): Question[] => [
  {
    id: 'appointed',
    ...(more ? { more } : {}),
    quiet: true,
    kind: 'choice',
    label: 'Does another organization appoint any of the directors?',
    note: 'The one it supports, or is a part of, often does.',
    options: options(every ? { ...SOME, all: 'Yes, all of them' } : SOME),
    when,
    value: 'no',
  },
  { ...(more ? { more } : {}), ...whichOrganization('appoints', { question: 'appointed', is: every ? ['some', 'most', 'all'] : ['some', 'most'] }) },
  { id: 'appointed-seats', ...(more ? { more } : {}), kind: 'number', label: 'How many of them does it appoint?', when: { question: 'appointed', is: ['some'] }, min: 1, max: 25, value: 2 },
]

export const appointedIn = (answers: Answers): Appointed | undefined => {
  const how = answers.choice('appointed')
  if (how === 'no') return undefined
  return { by: organizationIn(answers, 'appoints'), seats: how === 'some' ? answers.number('appointed-seats') : how === 'all' ? 'all' : 'most' }
}

/** Whether another organization has to agree before something is done, and which. */
export const agreementAsked = (label: string): Question[] => [
  { id: 'agrees', more: true, quiet: true, kind: 'choice', label, note: 'Sometimes the one it supports, or is a part of, does.', options: options({ no: 'No', yes: 'Yes, in writing' }), value: 'no' },
  { more: true, ...whichOrganization('agrees-who', { question: 'agrees', is: ['yes'] }) },
]

export const agreementIn = (answers: Answers): string | undefined => (answers.choice('agrees') === 'yes' ? organizationIn(answers, 'agrees-who') : undefined)

export const DIRECTORS_BASIC: Basic = {
  id: 'directors',
  title: 'The directors and their terms',
  asks: 'How many directors are there, how long does each serve, and who fills an empty seat?',
  why: 'A board nobody ever leaves runs out of ideas, and one everybody leaves at once forgets how things are done. And below the fewest the law allows, it cannot decide anything.',
  questions: [
    { id: 'fewest', kind: 'number', label: 'What is the fewest directors there can be?', note: 'The law often says: at least three, in many places.', min: 1, max: 50, value: 3 },
    { id: 'most', kind: 'number', label: 'And the most?', min: 1, max: 50, value: 9 },
    { id: 'term', kind: 'number', label: 'How long does a director serve?', unit: 'years', min: 1, max: 6, value: 3 },
    {
      id: 'staggered',
      more: true,
      kind: 'choice',
      label: 'Do they all finish in the same year?',
      options: options({ no: ['No: about as many finish each year', 'So there are always some who know how things are done.'], yes: 'Yes, or it is not settled' }),
      value: 'no',
    },
    { id: 'in-a-row', kind: 'number', label: 'How many terms in a row can someone serve?', unit: 'terms', note: 'With 0, there is no limit. After that many, they are away for a year, and can come back.', min: 0, max: 10, value: 2 },
    {
      id: 'fills',
      more: true,
      kind: 'choice',
      label: 'Who fills a seat that empties before the term ends?',
      options: options(
        {
          chose: ['Whoever chose the director who left', 'The members, for one they elected.'],
          board: ['The other directors', 'Quicker, as nobody else has to meet. A seat another organization appoints is still its own to fill.'],
        },
        'chose'
      ),
      value: 'chose',
    },
    {
      id: 'apart',
      more: true,
      kind: 'choice',
      label: 'How many directors may be paid by the organization, or related to one another?',
      note: 'Those who give money, and some laws, look at this. Being paid back for what they spent is not being paid.',
      options: options({ any: 'It is not limited', half: 'Fewer than half of them', none: 'None of them' }),
      value: 'any',
    },
  ],
  kinds: [{ boardRun: true }, { leads: 'board' }, { leads: 'board', officersApart: true }],
  build(answers, organization = {}) {
    const [fewest, most] = [answers.number('fewest'), answers.number('most')]
    const apart = answers.choice('apart')
    // Where the members elect a board, how many it has is said with it, and there is nothing here to say it twice.
    const elected = !organization.boardRun && hasBoard(organization)
    return {
      article: elected ? 'Between the members’ meetings' : 'Membership',
      sections: [{ id: 'the-directors', title: 'The directors and their terms', policy: 'the-directors' }],
      policies: [
        theDirectors({
          ...(elected ? {} : { size: { fewest: Math.min(fewest, most), most: Math.max(fewest, most) } }),
          term: answers.number('term'),
          staggered: answers.choice('staggered') === 'no',
          limit: answers.number('in-a-row'),
          fills: answers.choice('fills') as Directors['fills'],
          ...(apart === 'any' ? {} : { apart: apart as Directors['apart'] }),
          ...(elected ? { elected: { officers: !organization.officersApart } } : {}),
        }),
      ],
    }
  },
  policies: ['the-directors'],
  prompts: [
    'The fewest directors there can be, and the most',
    'How long each serves, and how many terms in a row',
    'Whether they all finish at once',
    'Who fills a seat that empties early',
    'Whether a director may be paid, or related to another',
  ],
}
