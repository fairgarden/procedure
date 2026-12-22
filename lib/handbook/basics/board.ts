import type { Basic } from '../basics.ts'
import { boardName, hasBoard, hasExecutive, USUAL_BOARD, USUAL_EXECUTIVE, type Leads } from '../bodies.ts'
import { actingBetweenMeetings, type Between } from '../library/between.ts'
import type { Handbook, Position } from '../model.ts'
import { saidFor } from '../questions.ts'
import { appointedAsked, appointedIn } from './directors.ts'
import { options } from './write.ts'

/** The basic about who acts between the members' meetings: a board, an executive committee, or both. */

const WITH_BOARD = { question: 'leads', is: ['board', 'both'] }
const WITH_EXECUTIVE = { question: 'leads', is: ['executive', 'both'] }

const bare = (name: string) => name.trim().replace(/^the\s+/i, '')

/** What the executive committee is called, as it is asked. */
const CALLED = 'Executive Committee'

export const LEADING_BASIC: Basic = {
  id: 'leading',
  title: 'The board or executive committee',
  asks: 'Who looks after things between the members’ meetings, and what may it decide?',
  why: 'Something always comes up between meetings. If nobody may decide it, it waits; and if nobody said who may, whoever decided it is blamed.',
  questions: [
    {
      id: 'leads',
      kind: 'choice',
      label: 'Who acts between the members’ meetings?',
      options: options({
        executive: ['An executive committee', 'The officers, and whoever sits with them. Most small groups have this. Robert’s Rules calls it an executive board.'],
        board: ['A board of directors', 'Directors the members elect, who look after the organization. Usual once it is incorporated, and the law may ask for one.'],
        both: ['A board of directors, with an executive committee', 'For a board too large, or too spread out, to meet often. The executive committee acts for it in between.'],
      }),
      value: 'executive',
    },
    { id: 'board', kind: 'text', label: 'What is the board called?', when: WITH_BOARD, value: USUAL_BOARD },
    { id: 'directors', kind: 'number', label: 'How many directors are on it?', when: WITH_BOARD, min: 1, max: 25, value: 5 },
    {
      id: 'officers-direct',
      more: true,
      kind: 'choice',
      label: 'Are the officers on the board?',
      when: WITH_BOARD,
      options: options({ yes: 'Yes, as directors', no: 'No: they come to its meetings, and do not vote there' }, 'yes'),
      value: 'yes',
    },
    ...appointedAsked(WITH_BOARD, { every: false, more: true }),
    { id: 'executive', kind: 'text', label: 'What is the executive committee called?', when: WITH_EXECUTIVE, example: 'Steering Committee', value: CALLED },
    {
      id: 'seated',
      kind: 'several',
      label: 'Who sits on the executive committee besides the officers?',
      when: WITH_EXECUTIVE,
      note: 'With nobody, it is the officers alone.',
      options: options({ heads: 'The head of each committee', 'at-large': 'Members elected to it at large' }),
      value: ['heads'],
    },
    {
      id: 'meets',
      more: true,
      kind: 'choice',
      label: 'How often does it meet?',
      note: 'It can always be called together in between.',
      options: options({ monthly: 'Every month', quarterly: 'Four times a year', called: 'Only when it is called together' }),
      value: 'monthly',
    },
    {
      id: 'limits',
      more: true,
      kind: 'choice',
      label: 'What may it decide?',
      note: 'Either way, it cannot undo what the members have decided, or change these bylaws.',
      options: options({ given: 'What these bylaws and the members give it to decide', full: 'Anything the members could, between their meetings' }, 'given'),
      value: 'given',
    },
  ],
  build(answers) {
    const leads = answers.choice('leads') as Leads
    const [withBoard, withExecutive] = [leads !== 'executive', leads !== 'board']
    const seated = withExecutive ? answers.several('seated') : []
    const named = bare(answers.text('executive')) || USUAL_EXECUTIVE
    const choices: Between = {
      leads,
      board: bare(answers.text('board')) || USUAL_BOARD,
      directors: answers.number('directors'),
      direct: answers.choice('officers-direct') === 'yes',
      // As everything else says it, unless it has a name of its own.
      executive: named.toLowerCase() === USUAL_EXECUTIVE ? USUAL_EXECUTIVE : named,
      heads: seated.includes('heads'),
      atLarge: seated.includes('at-large'),
      meets: answers.choice('meets') as Between['meets'],
      full: answers.choice('limits') === 'full',
    }
    const appointed = withBoard ? appointedIn(answers) : undefined
    const acting = actingBetweenMeetings({ ...choices, ...(appointed ? { appointed } : {}) })
    const positions: Position[] = []
    if (withBoard) {
      positions.push({ id: 'director', title: 'Director', duties: `Sits on the ${choices.board}, and decides with the others what is best for the organization.`, chosen: 'elected', on: ['board'] })
    }
    if (choices.atLarge) {
      positions.push({ id: 'member-at-large', title: 'Member at large', duties: `Sits on the ${choices.executive} for the members, and brings their view.`, chosen: 'elected', on: ['executive'] })
    }
    return {
      article: 'Between the members’ meetings',
      sections: [{ id: acting.id, title: acting.title, policy: acting.id }],
      policies: [acting],
      positions,
      leads: { leads, board: choices.board, executive: choices.executive, officersApart: withBoard && !choices.direct },
    }
  },
  policies: ['acting-between-meetings'],
  prompts: [
    'Who acts between the members’ meetings: an executive committee, a board of directors, or both',
    'Who sits on it, and how they come to',
    'What it may decide, and that it cannot go against the members',
    'How often it meets, who can call it together, and how many have to be there',
    'What it tells the members afterwards',
  ],
}

/**
 * Changes `handbook`: what it answered about who acts between meetings says
 * what its structure does, once that is changed there instead. So the basic
 * is asked again, and writes, with the names there are now.
 */
export const answerAsLed = (handbook: Handbook): void => {
  const said = saidFor(handbook, LEADING_BASIC.id)
  if (!said) return
  const { organization } = handbook
  handbook.answers = {
    ...handbook.answers,
    [LEADING_BASIC.id]: {
      ...said,
      leads: organization.leads ?? 'executive',
      ...(hasBoard(organization) ? { board: boardName(organization), 'officers-direct': organization.officersApart ? 'no' : 'yes' } : {}),
      ...(hasExecutive(organization) ? { executive: organization.executive ?? CALLED } : {}),
    },
  }
}
