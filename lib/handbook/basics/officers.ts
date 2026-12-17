import type { Basic } from '../basics.ts'
import { idFrom, type Fact, type Position, type StatementPolicy } from '../model.ts'
import { IN_GOOD_STANDING, VOTES_CAST } from '../library/facts.ts'
import { all, atLeast, duration, fails, holds, share, yesNo } from '../library/helpers.ts'
import { ELECTING_AN_OFFICER, fillingAnOffice, OFFICES, REMOVING_AN_OFFICER, REMOVING_FOR_CAUSE, theOfficers, WHO_MAY_SERVE, type Officers } from '../library/officers.ts'
import { oneOf } from '../library/terms.ts'
import { factIn, inWords, MONTH_NAMES, MONTHS, months, options, permission, type Part } from './write.ts'

/**
 * The basics about officers: who they are, what they do and for how long,
 * and how the members elect them.
 */

/** The fact "has just served so many terms in a row", in the library's words where it has them. */
const servedTerms = (limit: number): Fact =>
  limit === 2
    ? factIn(WHO_MAY_SERVE, 'served_two_terms')
    : limit === 1
      ? yesNo('served_a_term', 'the member has just served a term in this office', 'the member has not just served a term in this office')
      : yesNo(
          `served_${inWords(limit)}_terms`.replace(/[^a-z0-9_]/g, '_'),
          `the member has just served ${inWords(limit)} terms in a row in this office`,
          `the member has not just served ${inWords(limit)} terms in a row in this office`
        )

export const OFFICERS_BASIC: Basic = {
  id: 'officers',
  title: 'Officers',
  asks: 'Who are the officers, what does each do, and for how long?',
  why: 'Without named officers and terms, the work falls on whoever is keenest, until they burn out and nobody knows what they were doing.',
  questions: [
    {
      id: 'offices',
      kind: 'rows',
      label: 'What are the officers called, and what does each do?',
      columns: [
        { id: 'title', label: 'Title' },
        { id: 'duties', label: 'What they do' },
      ],
      value: OFFICES.map(({ title, duties }) => ({ title, duties })),
      most: 8,
    },
    { id: 'term', kind: 'number', label: 'How long is a term?', unit: 'years', min: 1, max: 4, value: 1 },
    {
      id: 'successors',
      more: true,
      kind: 'choice',
      label: 'What if nobody has been elected by the end of a term?',
      note: 'The words make a difference: they also say how an officer can be removed early.',
      options: options(
        {
          or: ['They serve a term “or until” a successor is elected', 'They stay on until then. The members can also end a term early, the way they change any other decision.'],
          and: ['They serve a term “and until” a successor is elected', 'They stay on until then. They can be removed early only for something they did, after a hearing.'],
        },
        'or'
      ),
      value: 'or',
    },
    {
      id: 'begins',
      more: true,
      kind: 'choice',
      label: 'When does a new officer start?',
      options: options({ close: 'At the close of the meeting that elects them', once: 'As soon as they are elected' }, 'close'),
      value: 'close',
    },
    {
      id: 'in_a_row',
      more: true,
      kind: 'number',
      label: 'How many terms in a row can someone serve in the same office?',
      unit: 'terms',
      note: 'With 0, there is no limit. A limit gives others a turn, and stops one person becoming the group.',
      min: 0,
      max: 10,
      value: 2,
    },
    {
      id: 'two_offices',
      more: true,
      kind: 'choice',
      label: 'Can one person hold two offices at once?',
      options: options({ no: 'No, one at a time', yes: 'Yes' }, 'no'),
      value: 'no',
    },
  ],
  build(answers) {
    // One office of each name: a second row with a title already given is the same office.
    const offices = answers.rows('offices').filter(
      ({ title }, index, rows) => rows.findIndex((row) => row.title.toLowerCase() === title.toLowerCase()) === index
    )
    const term = answers.number('term')
    const limit = answers.number('in_a_row')
    const one = answers.choice('two_offices') === 'no'
    const or = answers.choice('successors') === 'or'

    const taken: string[] = []
    const positions: Position[] = offices.map(({ title, duties }) => {
      const id = idFrom(title, taken, 'officer')
      taken.push(id)
      return { id, title, ...(duties ? { duties } : {}), chosen: 'elected', on: ['officers'] }
    })

    const whoTheyAre = theOfficers({ offices: positions, term, until: or ? 'or' : 'and', begins: answers.choice('begins') as Officers['begins'], limit, two: !one })

    const parts: Part[] = [
      {
        requirement: { id: 'good_standing', condition: all(holds('in_good_standing')) },
        facts: [IN_GOOD_STANDING],
        met: { in_good_standing: true },
        no: [{ id: 'behind_on_dues', title: 'Behind on dues this year', facts: { in_good_standing: false } }],
      },
    ]
    if (limit > 0) {
      const served = servedTerms(limit)
      parts.push({
        requirement: {
          id: 'term_limit',
          condition: all(fails(served.id)),
          reason: 'After that many terms in a row, someone else gets a turn. You can stand again after a term away, or for another office.',
        },
        facts: [served],
        met: { [served.id]: false },
        no: [{ id: 'one_more_term', title: `Has served ${inWords(limit)} term${limit === 1 ? '' : 's'} in a row, and wants another`, facts: { [served.id]: true } }],
      })
    }
    if (one) {
      parts.push({
        requirement: { id: 'one_office', condition: all(fails('holds_another_office')), reason: 'Officers hold one office at a time.' },
        facts: [factIn(WHO_MAY_SERVE, 'holds_another_office')],
        met: { holds_another_office: false },
        no: [{ id: 'already_an_officer', title: 'Already holds one office, and stands for another', facts: { holds_another_office: true } }],
      })
    }
    const mayServe = permission(
      {
        id: 'who_may_serve',
        title: 'Who may serve as an officer',
        topic: 'officers',
        purpose: 'Officers act for everyone, so they should keep up their own part as members, and give others a turn.',
        subject: 'A member',
        action: 'serve as an officer',
      },
      parts,
      { id: 'never_held_office', title: 'A member who has never held office' }
    )
    return {
      article: 'Officers',
      sections: [
        { id: 'the_officers', title: 'The officers', policy: 'the_officers' },
        { id: 'who_may_serve', title: 'Who may serve as an officer', policy: 'who_may_serve' },
        { id: 'removing_an_officer', title: 'Removing an officer', policy: 'removing_an_officer' },
      ],
      policies: [whoTheyAre, mayServe, or ? REMOVING_AN_OFFICER : REMOVING_FOR_CAUSE],
      positions,
    }
  },
  policies: ['the_officers'],
  more: ['who_may_serve', 'removing_an_officer'],
  prompts: [
    'What each officer is called, and what they do',
    'How long a term is, and how many in a row',
    'Whether one person can hold two offices',
    'When a term starts, and what happens when nobody has been elected by the end of it',
    'How an officer can be removed before then',
  ],
}

const CANDIDATE_MONTHS = duration('candidate_membership', 'the time the candidate has been a member', 'months')
const MOST_VOTES = yesNo('most_votes', 'no other candidate has as many votes as the candidate', 'another candidate has as many votes or more')

export const ELECTING_BASIC: Basic = {
  id: 'electing',
  title: 'Electing officers',
  asks: 'How are the officers chosen, and who fills a gap?',
  why: 'An election whose rules are made up on the night is one the losing side never accepts.',
  questions: [
    {
      id: 'month',
      kind: 'choice',
      label: 'In which month are officers elected?',
      note: 'At the members’ meeting that month.',
      options: MONTHS.map((month) => ({ value: month.toLowerCase(), label: month })),
      value: 'january',
    },
    {
      id: 'member_for',
      more: true,
      kind: 'number',
      label: 'How long must someone be a member before they can stand?',
      unit: 'months',
      note: 'With 0, any member can stand, as Robert’s Rules has it.',
      min: 0,
      max: 24,
      value: 0,
    },
    {
      id: 'nominated',
      more: true,
      kind: 'choice',
      label: 'How is someone nominated?',
      options: options(
        {
          anyone: ['Any member can nominate anyone, themselves included', 'Nobody has to second it.'],
          seconded: 'A member nominates them, and another member seconds it',
          committee: ['A nominating committee puts names forward, and members can add more', 'Common in a larger group. The president is never on it.'],
        },
        'anyone'
      ),
      value: 'anyone',
    },
    {
      id: 'win',
      more: true,
      kind: 'choice',
      label: 'How many votes does it take to win?',
      options: options(
        {
          majority: ['More than 50% of the votes cast, voting again until someone has it', 'Everyone stays on the ballot each time, so someone who came last can still win.'],
          runoff: ['More than 50% of the votes cast, with only the two with the most in a second round', 'Quicker. Robert’s Rules allows it only where the bylaws say so, as these then will.'],
          most: ['The most votes', 'Quickest, but someone can win with less than 50% of the votes. Robert’s Rules allows it only where the bylaws say so, as these then will.'],
        },
        'majority'
      ),
      value: 'majority',
    },
    {
      id: 'ballot',
      kind: 'choice',
      label: 'How do members vote?',
      options: options({ secret: 'On paper, in secret', hands: 'By a show of hands, or on paper if anyone asks' }, 'secret'),
      value: 'secret',
    },
    {
      id: 'unopposed',
      more: true,
      kind: 'choice',
      label: 'What if only one person stands for an office?',
      options: options({ declared: 'They are declared elected, without a vote', vote: 'The members vote all the same, and can write in someone else' }, 'declared'),
      value: 'declared',
    },
    {
      id: 'vacancy',
      kind: 'choice',
      label: 'Who fills an office that empties before the term ends?',
      note: 'A vice president becomes president, whichever you pick. This is for every other office.',
      options: options({
        executive: 'The executive committee, for the rest of the term',
        members: 'The members, at their next meeting, told beforehand that they will',
      }),
      value: 'executive',
    },
  ],
  build(answers) {
    const memberFor = answers.number('member_for')
    const majority = answers.choice('win') !== 'most'
    const runoff = answers.choice('win') === 'runoff'
    const how: StatementPolicy = {
      id: 'how_officers_are_elected',
      title: 'How the officers are elected',
      topic: 'officers',
      kind: 'statement',
      purpose: 'So every member can stand, everyone knows in good time who is standing, and the result is clear.',
      text: 'The officers are elected at the members’ meeting in {month}, which is the annual meeting. {nominated} {ballot} {unopposed} {win}',
      terms: [
        oneOf('month', 'In which month the officers are elected', answers.choice('month'), MONTH_NAMES),
        oneOf('nominated', 'How somebody is nominated', answers.choice('nominated') as 'anyone' | 'seconded' | 'committee', {
          anyone: 'Any member can nominate anyone who may serve, themselves included, at the meeting before or before the vote; the list of candidates goes to every member with the notice of the election.',
          seconded: 'A member nominates a candidate, and another member seconds it, at the meeting before or before the vote; the list of candidates goes to every member with the notice of the election.',
          committee: 'A nominating committee puts names forward a month before, any member can add more then or before the vote, and the list of candidates goes to every member with the notice of the election.',
        }),
        oneOf('ballot', 'How the members vote', answers.choice('ballot') as 'secret' | 'hands', {
          secret: 'Members vote on paper, in secret, for anyone who may serve, nominated or not.',
          hands: 'Members vote by a show of hands, or on paper if any member asks.',
        }),
        oneOf('unopposed', 'What happens when only one person stands', answers.choice('unopposed') as 'declared' | 'vote', {
          declared: 'With only one candidate for an office, whoever runs the meeting declares them elected.',
          vote: 'They vote even when there is only one candidate.',
        }),
        oneOf('win', 'What it takes to win', answers.choice('win') as 'majority' | 'runoff' | 'most', {
          majority: 'To win, a candidate needs more than 50% of the votes cast. Until someone has, the members vote again, with everyone still on the ballot.',
          runoff: 'To win, a candidate needs more than 50% of the votes cast. With more than two standing, the members vote again between the two with the most, until someone has.',
          most: 'The candidate with the most votes wins. A tie is settled by voting again between those tied.',
        }),
      ],
    }

    const parts: Part[] = [
      {
        requirement: { id: 'may_serve', condition: all(holds('candidate_may_serve')) },
        facts: [factIn(ELECTING_AN_OFFICER, 'candidate_may_serve')],
        met: { candidate_may_serve: true },
        no: [{ id: 'may_not_serve', title: 'Wins easily, but may not serve this year', facts: { candidate_may_serve: false } }],
      },
    ]
    if (memberFor > 0) {
      parts.push({
        requirement: { id: 'member_long_enough', condition: all(atLeast('candidate_membership', memberFor)) },
        facts: [CANDIDATE_MONTHS],
        met: { candidate_membership: memberFor + 24 },
        yes: [{ id: 'just_long_enough', title: `A member for exactly ${months(memberFor)}`, facts: { candidate_membership: memberFor } }],
        no: [{ id: 'joined_too_recently', title: `Two weeks short of ${months(memberFor)} as a member`, facts: { candidate_membership: memberFor - 0.5 } }],
      })
    }
    if (majority) {
      parts.push({
        requirement: {
          id: 'majority',
          condition: all(share('candidate_votes', 'more_than', 1, 2, 'votes_cast')),
          reason: runoff ? 'Nobody has more than 50% of the votes yet: vote again between the two with the most.' : 'Nobody has more than 50% of the votes yet: vote again, with everyone still on the ballot.',
        },
        facts: [factIn(ELECTING_AN_OFFICER, 'candidate_votes'), VOTES_CAST],
        met: { candidate_votes: 9, votes_cast: 14 },
        yes: [{ id: 'eight_of_fourteen', title: 'Wins 8 of the 14 votes cast', facts: { candidate_votes: 8 } }],
        no: [{ id: 'half_the_votes', title: 'Wins exactly half of the votes, 7 of 14', facts: { candidate_votes: 7 } }],
      })
    } else {
      parts.push({
        requirement: { id: 'most_votes', condition: all(holds('most_votes')), reason: 'Another candidate has as many votes or more.' },
        facts: [MOST_VOTES],
        met: { most_votes: true },
        no: [{ id: 'tied', title: 'Tied with another candidate', facts: { most_votes: false } }],
      })
    }
    const electing = permission(
      {
        id: 'electing_an_officer',
        title: 'Electing an officer',
        topic: 'officers',
        purpose: majority
          ? ELECTING_AN_OFFICER.purpose
          : 'An election should end the same night, with someone in office: the candidate with the most votes takes it.',
        subject: 'A candidate',
        action: 'take office',
      },
      parts,
      { id: 'clear_winner', title: 'A clear winner, 9 of the 14 votes cast' }
    )
    return {
      article: 'Officers',
      sections: [
        { id: 'how_officers_are_elected', title: 'How the officers are elected', policy: 'how_officers_are_elected' },
        { id: 'electing_an_officer', title: 'Electing an officer', policy: 'electing_an_officer' },
        { id: 'filling_an_office', title: 'When an office is empty', policy: 'filling_an_office' },
      ],
      policies: [how, electing, fillingAnOffice(answers.choice('vacancy') as 'executive' | 'members')],
    }
  },
  policies: ['how_officers_are_elected', 'electing_an_officer'],
  more: ['filling_an_office'],
  prompts: [
    'When the officers are elected',
    'How someone is nominated, and who can stand',
    'Whether the vote is secret',
    'How many votes it takes to win, and what happens in a tie',
    'Who fills an office that empties early',
  ],
}
