import type { Policy, StatementPolicy, Term } from '../model.ts'
import { either, numberOf, oneOf, words } from './terms.ts'

/**
 * The people on a board: how many there are, how long each serves, and which
 * of them another organization appoints, as the one a charity supports, or is
 * a part of, often does.
 */

/** How many of the directors another organization appoints: so many of them, more than half, or every one. */
export type Seats = number | 'most' | 'all'

export interface Appointed {
  /** The other organization's name, as it goes in the middle of a sentence. */
  by: string
  seats: Seats
}

const ONE = 'One of the directors is appointed by {appoints}.'

/** How an appointment is made and taken back, after the other organization was named. */
const HOW = 'It tells the secretary in writing whom, can take an appointment back the same way at any time, and names somebody else whenever one of its seats is empty.'

/** Which of the directors it appoints, to be said in a text of its own or in another's, and what it settles. */
export const appointedBy = ({ by, seats }: Appointed): { text: string; how: string; terms: Term[] } => ({
  text:
    seats === 'all'
      ? 'Every director is appointed by {appoints}.'
      : seats === 'most'
        ? 'More than half of the directors are appointed by {appoints}.'
        : seats === 1
          ? ONE
          : '{appointed} are appointed by {appoints}.',
  how: HOW,
  terms: [...(typeof seats === 'number' && seats > 1 ? [numberOf('appointed', 'How many directors it appoints', seats, 'directors')] : []), words('appoints', 'Which organization appoints directors', by)],
})

export const directorsAppointed = (appointed: Appointed): StatementPolicy => {
  const { text, how, terms } = appointedBy(appointed)
  return {
    id: 'appointed-directors',
    title: 'Directors another organization appoints',
    topic: 'officers',
    kind: 'statement',
    purpose: 'So the two organizations stay close, and everyone knows which seats are the other’s to fill.',
    notes: 'Where one organization is there to support another, the law and the tax rules often say how many of its directors the other has to appoint. Check what applies where you are.',
    text: `${text} ${how}${appointed.seats === 'all' ? '' : ' The others are chosen as these bylaws say.'}`,
    terms,
  }
}

/** How many of so many directors a policy says another organization appoints: undefined where it does not say a number. */
export const seatsAppointedIn = (policy: Policy | undefined): number | undefined => {
  const seats = policy?.terms?.find(({ id }) => id === 'appointed')
  if (seats?.type === 'number') return seats.value
  // One is written out.
  return policy?.kind === 'statement' && policy.text.includes(ONE) ? 1 : undefined
}

export interface Directors {
  /** The fewest and the most there can be: nothing is said of either where something else says how many there are. */
  size?: { fewest: number; most: number }
  /** In years. */
  term: number
  /** Whether about as many terms end each year. */
  staggered: boolean
  /** How many terms in a row; none where there is no limit. */
  limit: number
  /** Who fills a seat that empties early: whoever chose the director who left, or the other directors. */
  fills: 'chose' | 'board'
  /** How few of them may be paid by it, or related to one another; nothing where that is not limited. */
  apart?: 'half' | 'none'
  /** The members elect them, all but those another organization appoints; and whether the officers are directors too, for as long as they are in office. */
  elected?: { officers: boolean }
}

/** Which seat it is that empties, where an officer's goes with the office. */
const seatOf = (elected: Directors['elected']) => (elected?.officers ? 'When the seat of a director who is not an officer empties' : 'When a seat empties')

export const theDirectors = ({ size, term, staggered, limit, fills, apart, elected }: Directors): StatementPolicy => ({
  id: 'the-directors',
  title: 'The directors and their terms',
  topic: 'officers',
  kind: 'statement',
  purpose: 'So the board is never too small to decide, nor too large to talk, and people come and go without it losing its way.',
  notes: 'The law often says how few directors an organization may have, how long one may serve, and who may be one. Check what applies where you are.',
  text: [
    size ? (size.fewest < size.most ? 'The board has no fewer than {fewest} and no more than {most}.' : 'The board has {most}.') : '',
    // True as well where another organization appoints some of them.
    elected ? 'The members elect directors the way they elect officers.' : '',
    elected?.officers ? 'An officer is a director for as long as they are in office.' : '',
    `${elected?.officers ? 'Any other director' : 'A director'} serves {term}, or until somebody else has the seat. {staggered}`,
    limit > 0 ? `After {in-a-row} in a row, ${elected?.officers ? 'such a director' : 'a director'} is away from the board for a year before serving again.` : '',
    '{fills}',
    apart ? '{apart}' : '',
  ]
    .filter(Boolean)
    .join(' '),
  terms: [
    ...(size
      ? [...(size.fewest < size.most ? [numberOf('fewest', 'The fewest directors there can be', size.fewest)] : []), numberOf('most', size.fewest < size.most ? 'The most directors there can be' : 'How many directors there are', size.most, 'directors')]
      : []),
    numberOf('term', 'How long a director serves', term, 'years'),
    either('staggered', 'Whether the terms end in different years', staggered && term > 1, 'The terms are set so that about as many end each year.'),
    ...(limit > 0 ? [numberOf('in-a-row', 'How many terms in a row somebody can serve', limit, 'terms')] : []),
    oneOf('fills', 'Who fills a seat that empties before the term ends', fills, {
      chose: `${seatOf(elected)} before the term ends, whoever chose the one who left chooses somebody for the rest of it.`,
      board: `${seatOf(elected)} before the term ends, the other directors choose somebody for the rest of it, unless it is another organization’s to fill.`,
    }),
    ...(apart
      ? [
          oneOf('apart', 'How many directors may be paid by it, or related', apart, {
            half: 'Fewer than half of the directors are paid by the organization for anything else they do, or related to somebody who is, or to another director.',
            none: 'No director is paid by the organization for anything else they do, or related to somebody who is, or to another director.',
          }),
        ]
      : []),
  ],
})
