import { USUAL_BOARD, USUAL_EXECUTIVE, type Leads } from '../bodies.ts'
import { capitalize, listInEnglish } from '../english.ts'
import { idFrom, type Id, type Month, type StatementPolicy } from '../model.ts'
import { appointedBy, type Appointed } from './directors.ts'
import type { RegularDay } from './meeting.ts'
import { either, listOf, monthsOf, numberOf, oneOf, shareOf } from './terms.ts'

/**
 * Who acts between the members' meetings, what they may do, and what they may
 * not: the board, or the executive committee. Written from a few choices, so
 * the example and the checklist's questions are one thing.
 */
export interface Between {
  leads: Leads
  board: string
  directors: number
  /** Whether the officers are directors too. */
  direct: boolean
  executive: string
  /** Who sits on the executive committee besides the officers: the heads of the committees the bylaws name for it, and how those come to be; and members elected to it for that alone. */
  heads?: { of: readonly string[]; chosen: 'officers' | 'committee' | 'shared' }
  atLarge: boolean
  meets: 'monthly' | 'quarterly' | 'called'
  /** All the months it meets in, where that is not all year. */
  months?: Month[]
  /** Its regular meeting, where it has a day for one: a policy of its own then says when, see `whenTheBoardMeets` and `whenTheExecutiveMeets`. */
  regular?: RegularDay
  /** Whether it may do anything the members could, between their meetings, rather than only what it was given. */
  full: boolean
  /** The directors another organization appoints, where one does. */
  appointed?: Appointed
}

export const USUAL_BETWEEN: Between = {
  leads: 'executive',
  board: USUAL_BOARD,
  directors: 5,
  direct: true,
  executive: USUAL_EXECUTIVE,
  heads: { of: ['Membership Committee', 'Events Committee'], chosen: 'officers' },
  atLarge: false,
  meets: 'monthly',
  full: false,
}

export const actingBetweenMeetings = ({ leads, board, directors, direct, executive, heads, atLarge, meets, months, regular, full, appointed }: Between): StatementPolicy => {
  const sitting = capitalize(listInEnglish(['the officers', ...(heads ? ['the heads of these committees'] : []), ...(atLarge ? ['members elected to it at large'] : [])], 'and'))
  const seats = heads ? 'The committees with a seat on it are {committees}. {heads} Any other committee has none.' : ''
  const taken: Id[] = []
  const withBoard = leads !== 'executive'
  const others = withBoard && appointed ? appointedBy(appointed) : undefined
  // Two, which every committee of more than one has: three could be all of a small one, or more than there are.
  const called = 'whenever two of the people on it, or the person who runs the members’ meetings, call it together'
  return {
    id: 'acting-between-meetings',
    title: `The ${withBoard ? board : executive}`,
    topic: 'officers',
    kind: 'statement',
    purpose: 'So that somebody looks after things between the members’ meetings, and everyone knows what they can decide and what they cannot.',
    ...(withBoard ? { notes: 'Where a group is incorporated, the law often says how many directors it has and what they are answerable for. Check what applies where you are.' } : {}),
    text: [
      others
        ? `The ${board} has {directors}{officers-direct}. ${others.text} ${others.how} The members elect the others.`
        : withBoard
          ? `The members elect the ${board}, of {directors}{officers-direct}.`
          : `${sitting} are the ${executive}. ${seats}`.trim(),
      '{leads} {powers}',
      `It meets ${regular ? `on its regular day, and ${called}` : months ? `{meets} {months}, and ${called}` : '{meets}'}. To decide anything it takes {quorum} of the people on it being there.`,
      'It tells each members’ meeting what it has done since the last.',
      leads === 'both'
        ? `${sitting} are the ${executive}, which acts for the ${board} between the board’s own meetings, tells the next one what it did, and cannot change what the board has decided. ${seats}`.trim()
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    terms: [
      // Which it is turns on more than these words, so there is only the one to pick.
      oneOf('leads', 'Who acts between the members’ meetings', leads as string, { [leads]: 'It looks after things from one members’ meeting to the next, and whatever no committee does.' }),
      ...(withBoard
        ? [
            numberOf('directors', 'How many directors there are', directors, 'directors'),
            either('officers-direct', 'Whether the officers are directors', direct, ', the officers among them', '. The officers come to its meetings, and do not vote there'),
            ...(others?.terms ?? []),
          ]
        : []),
      oneOf('powers', 'What it may decide', full ? 'full' : 'given', {
        given: 'It has only the powers the members and these bylaws give it, and nothing it does can go against what the members have decided.',
        full: 'It may do whatever the members could, except change these bylaws or go against what the members have decided.',
      }),
      ...(regular
        ? []
        : months
          ? // The months hang on how often it is, so there is only the one to pick beside them.
            [oneOf('meets', 'How often it meets', meets as string, { [meets]: 'every month' }), monthsOf('months', 'In which months', months)]
          : [oneOf('meets', 'How often it meets', meets, { monthly: `every month, and ${called}`, quarterly: `four times a year, and ${called}`, called })]),
      shareOf('quorum', 'How many of the people on it have to be there', 'majority'),
      ...(heads
        ? [
            listOf(
              'committees',
              'The committees whose heads sit on it',
              heads.of.map((name) => {
                const id = idFrom(name, taken, 'committee')
                taken.push(id)
                return { id, label: name }
              })
            ),
            oneOf('heads', 'How those heads are chosen', heads.chosen, {
              officers: 'The members elect the head of each as they elect the officers.',
              committee: 'Each names somebody to head it, and the members vote on them.',
              shared: 'The members elect somebody to it for each, and those they elect settle among themselves who heads which.',
            }),
          ]
        : []),
    ],
  }
}
