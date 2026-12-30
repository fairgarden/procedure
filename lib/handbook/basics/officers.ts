import type { Basic } from '../basics.ts'
import { monthInTheYear } from '../coming-up.ts'
import { idFrom, type Fact, type Position, type Said, type StatementPolicy } from '../model.ts'
import { IN_GOOD_STANDING, KIND_OF_MEMBER, VOTES_CAST } from '../library/facts.ts'
import { all, among, atLeast, duration, fails, holds, share, yesNo } from '../library/helpers.ts'
import { ELECTING_AN_OFFICER, fillingAnOffice, OFFICES, REMOVING_AN_OFFICER, REMOVING_FOR_CAUSE, theOfficers, WHO_MAY_SERVE, type Officers } from '../library/officers.ts'
import { oneOf } from '../library/terms.ts'
import { saidFor } from '../questions.ts'
import { monthSaidFor } from '../subjects.ts'
import { factIn, inWords, MONTH_NAMES, MONTHS, months, options, orAlways, permission, type Part } from './write.ts'

/**
 * The basics about officers: who they are, what they do and for how long,
 * and how the members elect them.
 */

/** The fact "has just served so many terms in a row", in the library's words where it has them. */
const servedTerms = (limit: number): Fact =>
  limit === 2
    ? factIn(WHO_MAY_SERVE, 'served-two-terms')
    : limit === 1
      ? yesNo('served-a-term', 'the member has just served a term in this office', 'the member has not just served a term in this office')
      : yesNo(
          `served-${inWords(limit)}-terms`.replace(/[^a-z0-9-]/g, '-'),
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
      id: 'in-a-row',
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
      id: 'two-offices',
      more: true,
      kind: 'choice',
      label: 'Can one person hold two offices at once?',
      options: options({ no: 'No, one at a time', yes: 'Yes' }, 'no'),
      value: 'no',
    },
    { id: 'volunteers', more: true, kind: 'choice', label: 'May someone who volunteers, but is not a member, serve as an officer?', options: options({ no: 'No: only members', yes: 'Yes' }), value: 'yes' },
    { id: 'standing', more: true, kind: 'choice', label: 'Is an officer in good standing?', options: options({ yes: 'Yes', no: 'Not necessarily' }), value: 'yes' },
  ],
  build(answers) {
    // One office of each name: a second row with a title already given is the same office.
    const offices = answers.rows('offices').filter(
      ({ title }, index, rows) => rows.findIndex((row) => row.title.toLowerCase() === title.toLowerCase()) === index
    )
    const term = answers.number('term')
    const limit = answers.number('in-a-row')
    const one = answers.choice('two-offices') === 'no'
    const membersOnly = answers.choice('volunteers') === 'no'
    const or = answers.choice('successors') === 'or'

    const taken: string[] = []
    const positions: Position[] = offices.map(({ title, duties }) => {
      const id = idFrom(title, taken, 'officer')
      taken.push(id)
      return { id, title, ...(duties ? { duties } : {}), chosen: 'elected', on: ['officers'] }
    })

    const whoTheyAre = theOfficers({ offices: positions, term, until: or ? 'or' : 'and', begins: answers.choice('begins') as Officers['begins'], limit, two: !one })

    const parts: Part[] =
      answers.choice('standing') === 'yes'
        ? [
            {
              requirement: { id: 'good-standing', condition: all(holds('in-good-standing')) },
              facts: [IN_GOOD_STANDING],
              met: { 'in-good-standing': true },
              no: [{ id: 'behind-on-dues', title: 'Behind on dues this year', facts: { 'in-good-standing': false } }],
            },
          ]
        : []
    if (limit > 0) {
      const served = servedTerms(limit)
      parts.push({
        requirement: {
          id: 'term-limit',
          condition: all(fails(served.id)),
          reason: 'After that many terms in a row, someone else gets a turn. You can stand again after a term away, or for another office.',
        },
        facts: [served],
        met: { [served.id]: false },
        no: [{ id: 'one-more-term', title: `Has served ${inWords(limit)} term${limit === 1 ? '' : 's'} in a row, and wants another`, facts: { [served.id]: true } }],
      })
    }
    if (one) {
      parts.push({
        requirement: { id: 'one-office', condition: all(fails('holds-another-office')), reason: 'Officers hold one office at a time.' },
        facts: [factIn(WHO_MAY_SERVE, 'holds-another-office')],
        met: { 'holds-another-office': false },
        no: [{ id: 'already-an-officer', title: 'Already holds one office, and stands for another', facts: { 'holds-another-office': true } }],
      })
    }
    if (membersOnly) {
      parts.push({
        requirement: { id: 'a-member', condition: all(among('kind', 'member')), reason: 'Only members serve as officers: volunteers do not.' },
        facts: [KIND_OF_MEMBER],
        met: { kind: 'member' },
        no: [{ id: 'a-volunteer', title: 'A volunteer, keen to help run things', facts: { kind: 'volunteer' } }],
      })
    }
    const mayServe = orAlways(permission(
      {
        id: 'who-may-serve',
        title: 'Who may serve as an officer',
        topic: 'officers',
        purpose: 'Officers act for everyone, so they should keep up their own part as members, and give others a turn.',
        subject: 'A member',
        action: 'serve as an officer',
      },
      parts,
      { id: 'never-held-office', title: 'A member who has never held office' }
    ))
    return {
      article: 'Officers',
      sections: [
        { id: 'the-officers', title: 'The officers', policy: 'the-officers' },
        { id: 'who-may-serve', title: 'Who may serve as an officer', policy: 'who-may-serve' },
        { id: 'removing-an-officer', title: 'Removing an officer', policy: 'removing-an-officer' },
      ],
      policies: [whoTheyAre, mayServe, or ? REMOVING_AN_OFFICER : REMOVING_FOR_CAUSE],
      positions,
    }
  },
  policies: ['the-officers'],
  more: ['who-may-serve', 'removing-an-officer'],
  prompts: [
    'What each officer is called, and what they do',
    'How long a term is, and how many in a row',
    'Whether one person can hold two offices',
    'When a term starts, and what happens when nobody has been elected by the end of it',
    'How an officer can be removed before then',
  ],
}

const CANDIDATE_MONTHS = duration('candidate-membership', 'the time the candidate has been a member', 'months')
const MOST_VOTES = yesNo('most-votes', 'no other candidate has as many votes as the candidate', 'another candidate has as many votes or more')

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
      id: 'member-for',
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
    const memberFor = answers.number('member-for')
    const majority = answers.choice('win') !== 'most'
    const runoff = answers.choice('win') === 'runoff'
    const how: StatementPolicy = {
      id: 'how-officers-are-elected',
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
        requirement: { id: 'may-serve', condition: all(holds('candidate-may-serve')) },
        facts: [factIn(ELECTING_AN_OFFICER, 'candidate-may-serve')],
        met: { 'candidate-may-serve': true },
        no: [{ id: 'may-not-serve', title: 'Wins easily, but may not serve this year', facts: { 'candidate-may-serve': false } }],
      },
    ]
    if (memberFor > 0) {
      parts.push({
        requirement: { id: 'member-long-enough', condition: all(atLeast('candidate-membership', memberFor)) },
        facts: [CANDIDATE_MONTHS],
        met: { 'candidate-membership': memberFor + 24 },
        yes: [{ id: 'just-long-enough', title: `A member for exactly ${months(memberFor)}`, facts: { 'candidate-membership': memberFor } }],
        no: [{ id: 'joined-too-recently', title: `Two weeks short of ${months(memberFor)} as a member`, facts: { 'candidate-membership': memberFor - 0.5 } }],
      })
    }
    if (majority) {
      parts.push({
        requirement: {
          id: 'majority',
          condition: all(share('candidate-votes', 'more-than', 1, 2, 'votes-cast')),
          reason: runoff ? 'Nobody has more than 50% of the votes yet: vote again between the two with the most.' : 'Nobody has more than 50% of the votes yet: vote again, with everyone still on the ballot.',
        },
        facts: [factIn(ELECTING_AN_OFFICER, 'candidate-votes'), VOTES_CAST],
        met: { 'candidate-votes': 9, 'votes-cast': 14 },
        yes: [{ id: 'eight-of-fourteen', title: 'Wins 8 of the 14 votes cast', facts: { 'candidate-votes': 8 } }],
        no: [{ id: 'half-the-votes', title: 'Wins exactly half of the votes, 7 of 14', facts: { 'candidate-votes': 7 } }],
      })
    } else {
      parts.push({
        requirement: { id: 'most-votes', condition: all(holds('most-votes')), reason: 'Another candidate has as many votes or more.' },
        facts: [MOST_VOTES],
        met: { 'most-votes': true },
        no: [{ id: 'tied', title: 'Tied with another candidate', facts: { 'most-votes': false } }],
      })
    }
    const electing = permission(
      {
        id: 'electing-an-officer',
        title: 'Electing an officer',
        topic: 'officers',
        purpose: majority
          ? ELECTING_AN_OFFICER.purpose
          : 'An election should end the same night, with someone in office: the candidate with the most votes takes it.',
        subject: 'A candidate',
        action: 'take office',
      },
      parts,
      { id: 'clear-winner', title: 'A clear winner, 9 of the 14 votes cast' }
    )
    return {
      article: 'Officers',
      sections: [
        { id: 'how-officers-are-elected', title: 'How the officers are elected', policy: 'how-officers-are-elected' },
        { id: 'electing-an-officer', title: 'Electing an officer', policy: 'electing-an-officer' },
        { id: 'filling-an-office', title: 'When an office is empty', policy: 'filling-an-office' },
      ],
      policies: [how, electing, fillingAnOffice(answers.choice('vacancy') as 'executive' | 'members')],
    }
  },
  // Nothing says yet when it is: the month that the year has it in.
  reads: (handbook): Said => {
    const month = saidFor(handbook, 'electing') || monthSaidFor(handbook, 'election') ? undefined : monthInTheYear(handbook, 'election')
    return month ? { month } : {}
  },
  policies: ['how-officers-are-elected', 'electing-an-officer'],
  more: ['filling-an-office'],
  prompts: [
    'When the officers are elected',
    'How someone is nominated, and who can stand',
    'Whether the vote is secret',
    'How many votes it takes to win, and what happens in a tie',
    'Who fills an office that empties early',
  ],
}
