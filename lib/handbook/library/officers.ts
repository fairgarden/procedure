import { capitalize, clause, days, inWords, options, phrase } from '../basics/write.ts'
import type { ChoicePolicy, Id, PermissionPolicy, Procedure, Section, StatementPolicy } from '../model.ts'
import { saidFor, type Question } from '../questions.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { actingBetweenMeetings, USUAL_BETWEEN } from './between.ts'
import { TIME_SINCE_JOINED, IN_GOOD_STANDING, VOTES_AGAINST, VOTES_CAST, VOTES_FOR } from './facts.ts'
import { all, answer, answeredBy, atLeast, count, duration, fails, holds, moreThanFact, no, share, yes, yesNo } from './helpers.ts'
import { GOING_BACK } from './order.ts'
import { either, listOf, numberOf, oneOf } from './terms.ts'

/**
 * Officers: who they are, who may serve, how they are chosen and replaced,
 * and when anyone steps back from a decision.
 */

export interface Officers {
  offices: readonly { id: Id; title: string; duties?: string }[]
  /** Years. */
  term: number
  /** "or until a successor is elected", or "and until": the second is for cause alone. */
  until: 'or' | 'and'
  begins: 'close' | 'once'
  /** Terms in a row in one office; 0 for no limit. */
  limit: number
  two: boolean
}

/** "a President", "an Outreach Coordinator". */
const article = (title: string) => (/^[aeiou]/i.test(title) ? `an ${title}` : `a ${title}`)

export const theOfficers = ({ offices, term, until, begins, limit, two }: Officers): StatementPolicy => ({
  id: 'the_officers',
  title: 'The officers',
  topic: 'officers',
  kind: 'statement',
  purpose: 'So everyone knows who does what, and who to ask.',
  text:
    offices.length === 0
      ? 'The group has no officers: the members run it together, at their meetings. {offices}'
      : [
          `The group has ${inWords(offices.length)} officer${offices.length === 1 ? '' : 's'}: {offices}.`,
          'Each serves a term of {term} {until} until a successor is elected, from {begins}.',
          limit > 0 ? 'Nobody serves more than {in_a_row} in a row in the same office, where more than half of a term counts as a whole one.' : '',
          '{two_offices}',
        ]
          .filter(Boolean)
          .join(' '),
  terms: [
    listOf(
      'offices',
      'The officers',
      // "Runs the meetings" goes after "who"; "IT and the website", after "in charge of".
      offices.map(({ id, title, duties }) => ({
        id,
        label: !duties ? article(title) : /^[A-Za-z]+s\b/.test(duties.trim()) ? `${article(title)}, who ${clause(duties)}` : `${article(title)}, in charge of ${clause(duties)}`,
      }))
    ),
    ...(offices.length === 0
      ? []
      : [
          numberOf('term', 'How long a term is', term, 'years'),
          oneOf('until', 'Whether an officer can be removed as any decision is made, or only for something they did', until, { or: 'or', and: 'and' }),
          oneOf('begins', 'When a new officer starts', begins, { close: 'the close of the meeting that elects them', once: 'the moment they are elected' }),
          ...(limit > 0 ? [numberOf('in_a_row', 'How many terms somebody can serve in a row in one office', limit, 'terms')] : []),
          either('two_offices', 'Whether one person can hold two offices at once', two, '', 'Nobody holds two offices at once.'),
        ]),
  ],
})

export const OFFICES = [
  { id: 'president', title: 'President', duties: 'Runs the meetings, and speaks for the group.' },
  { id: 'vice_president', title: 'Vice President', duties: 'Runs the meetings when the president is away, and becomes president if that office empties.' },
  { id: 'secretary', title: 'Secretary', duties: 'Keeps the list of members and the minutes, and sends out notices.' },
  { id: 'treasurer', title: 'Treasurer', duties: 'Looks after the money, keeps the accounts, and pays the bills.' },
]

export const THE_OFFICERS = theOfficers({ offices: OFFICES, term: 1, until: 'or', begins: 'close', limit: 2, two: false })

export const WHO_MAY_SERVE: PermissionPolicy = {
  id: 'who_may_serve',
  title: 'Who may serve as an officer',
  topic: 'officers',
  kind: 'permission',
  purpose:
    'Officers act for everyone, so they should know the group, keep up their own part, and give others a turn. Holding one office at a time spreads both the work and the say.',
  subject: 'A member',
  action: 'serve as an officer',
  facts: [
    IN_GOOD_STANDING,
    TIME_SINCE_JOINED,
    yesNo(
      'served_two_terms',
      'the member has just served two terms in a row in this office',
      'the member has not just served two terms in a row in this office'
    ),
    yesNo('holds_another_office', 'the member holds another office', 'the member holds no other office'),
  ],
  requirements: [
    { id: 'good_standing', condition: all(holds('in_good_standing')) },
    { id: 'six_months', condition: all(atLeast('time_since_joined', 6)) },
    {
      id: 'term_limit',
      condition: all(fails('served_two_terms')),
      reason: 'After two terms in a row, someone else gets a turn. You can stand again after a year, or for another office.',
    },
    { id: 'one_office', condition: all(fails('holds_another_office')), reason: 'Officers hold one office at a time.' },
  ],
  examples: [
    yes('two_years_in', 'A member of two years who has never held office', {
      in_good_standing: true,
      time_since_joined: 24,
      served_two_terms: false,
      holds_another_office: false,
    }),
    no('joined_in_spring', 'Joined three months ago', 'six_months', {
      in_good_standing: true,
      time_since_joined: 3,
      served_two_terms: false,
      holds_another_office: false,
    }),
    no('third_year', 'Has been treasurer two years running, and wants a third', 'term_limit', {
      in_good_standing: true,
      time_since_joined: 50,
      served_two_terms: true,
      holds_another_office: false,
    }),
    no('already_secretary', 'Already the secretary, and standing for president', 'one_office', {
      in_good_standing: true,
      time_since_joined: 33,
      served_two_terms: false,
      holds_another_office: true,
    }),
    no('behind_on_dues', 'Behind on dues this year', 'good_standing', {
      in_good_standing: false,
      time_since_joined: 33,
      served_two_terms: false,
      holds_another_office: false,
    }),
  ],
}

export const ELECTING_AN_OFFICER: PermissionPolicy = {
  id: 'electing_an_officer',
  title: 'Electing an officer',
  topic: 'officers',
  kind: 'permission',
  purpose: 'An officer acts for the whole group, so they need more than 50% of the votes, and not only more than anyone else.',
  subject: 'A candidate',
  action: 'take office',
  facts: [
    answeredBy('who_may_serve', yesNo('candidate_may_serve', 'the candidate may serve as an officer', 'the candidate may not serve as an officer')),
    count('candidate_votes', 'the number of votes for the candidate'),
    VOTES_CAST,
  ],
  requirements: [
    { id: 'may_serve', condition: all(holds('candidate_may_serve')) },
    {
      id: 'majority',
      condition: all(share('candidate_votes', 'more_than', 1, 2, 'votes_cast')),
      reason: 'Nobody has more than 50% of the votes yet: vote again, with everyone still on the ballot.',
    },
  ],
  examples: [
    yes('nine_of_fourteen', 'Wins 9 of the 14 votes cast', { candidate_may_serve: true, candidate_votes: 9, votes_cast: 14 }),
    no('seven_of_fourteen', 'Wins exactly half of the votes, 7 of 14', 'majority', { candidate_may_serve: true, candidate_votes: 7, votes_cast: 14 }),
    no('most_of_three', 'The most votes of three candidates, but only 6 of 14', 'majority', {
      candidate_may_serve: true,
      candidate_votes: 6,
      votes_cast: 14,
    }),
    no('joined_last_month', 'Wins easily, but joined last month', 'may_serve', { candidate_may_serve: false, candidate_votes: 10, votes_cast: 14 }),
  ],
}

export interface Election {
  /** How long before the election every member has the list of candidates. */
  list: number
  counters: string
  speak: boolean
  chair: string
  secretary: string
  /** What the bylaws say of it. */
  hands: boolean
  seconded: boolean
  runoff: boolean
  declared: boolean
}

/** Whether somebody's words are for more than one person: "two members", "the tellers". */
const several = (who: string) => /s$|\b(two|three|four|people|members)\b/i.test(who.trim())

const electingOfficers = ({ list, counters, speak, chair, secretary, hands, seconded, runoff, declared }: Election): Procedure => {
  const [runs, writes] = [capitalize(phrase(chair)), capitalize(phrase(secretary))]
  return {
    id: 'electing_officers',
    title: 'Electing officers',
    purpose: 'So any member can stand, everyone knows in good time who is standing, and the result is clear.',
    trigger: 'The members’ meeting before the election',
    outcome: 'Every office has an officer, and every member knows who',
    steps: [
      {
        id: 'nominate',
        actor: runs,
        action: 'asks for nominations at the meeting before the election',
        details: seconded ? 'A member may nominate anyone who may serve, and another member seconds it.' : 'A member may nominate anyone who may serve, themselves included. Nobody has to second it.',
        policies: [],
      },
      {
        id: 'check',
        actor: writes,
        action: 'checks that each person nominated may serve',
        policies: [{ policy: 'who_may_serve', otherwise: 'Thank them, and tell them why they cannot stand this time.' }],
      },
      { id: 'share', actor: writes, action: `sends every member the list of candidates at least ${days(list)} before the election`, policies: [] },
      {
        id: 'again',
        actor: runs,
        action: `asks at the election whether there are any more nominations${speak ? ', and lets each candidate say a few words' : ''}`,
        ...(declared ? { details: 'With only one person standing for an office, whoever runs the meeting says they are elected, without a vote.' } : {}),
        policies: [],
      },
      {
        id: 'vote',
        actor: 'The members present',
        action: hands ? 'vote for each office by a show of hands, or on paper if any member asks' : 'vote for each office on paper, for anyone who may serve, nominated or not',
        policies: [],
      },
      { id: 'count', actor: capitalize(phrase(counters)), action: `${several(counters) ? 'count the votes, and write' : 'counts the votes, and writes'} down how many were cast, how many it takes, and how many each person has`, policies: [] },
      {
        id: 'declare',
        actor: runs,
        action: 'reads the count aloud, and says who is elected',
        policies: [
          {
            policy: 'electing_an_officer',
            otherwise: runoff ? 'Nobody has won yet: vote again, between the two with the most votes.' : 'Nobody has won yet: vote again, with everyone still on the ballot.',
            goTo: 'vote',
          },
        ],
      },
      { id: 'record', actor: writes, action: 'puts the count in the minutes, and tells every member who was elected', policies: [] },
    ],
  }
}

/** The questions about holding one. What the bylaws were answered about elections, the steps follow. */
const HOLDING_AN_ELECTION: readonly Question[] = [
  { id: 'list', kind: 'number', label: 'How long before the election does everyone get the list of candidates?', unit: 'days', min: 1, max: 90, value: 14 },
  { id: 'counters', kind: 'text', label: 'Who counts the votes?', value: 'two members who are not standing' },
  { id: 'speak', kind: 'choice', label: 'Does each candidate say a few words first?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
  { id: 'chair', more: true, kind: 'text', label: 'Who runs the election?', value: 'the president' },
  { id: 'secretary', more: true, kind: 'text', label: 'Who keeps the list of candidates, and the count?', value: 'the secretary' },
]

export const TAKING_PART_IN_A_DECISION: PermissionPolicy = {
  id: 'taking_part_in_a_decision',
  title: 'Stepping back from a decision',
  topic: 'voting',
  kind: 'permission',
  purpose:
    'Members should be able to trust that a decision was made for the group, and not for whoever made it. Saying what ties you to a decision, and stepping back when you stand to gain from it, keeps that trust.',
  notes:
    'The law often has a say in conflicts of interest at a non-profit, especially where money or a paid job is involved. Check what applies where you are.',
  subject: 'A member',
  action: 'vote on a decision',
  facts: [
    yesNo(
      'stands_to_gain',
      'the member, or someone close to them, stands to gain from the decision',
      'neither the member nor anyone close to them stands to gain from the decision'
    ),
    yesNo('gains_like_everyone', 'the member would gain no more from it than any other member', 'the member would gain more from it than other members'),
    yesNo(
      'told_the_meeting',
      'the member told the meeting first about anything that ties them to the decision',
      'the member did not tell the meeting first about something that ties them to the decision'
    ),
  ],
  requirements: [
    {
      id: 'no_gain',
      condition: all(fails('stands_to_gain')),
      unless: all(holds('gains_like_everyone')),
      reason: 'You, or someone close to you, stand to gain from this. Step out while it is decided.',
    },
    {
      id: 'told_first',
      condition: all(holds('told_the_meeting')),
      reason: 'Say first what ties you to this decision; then the meeting can go on.',
    },
  ],
  examples: [
    yes('nothing_to_gain', 'Nothing to gain either way', { stands_to_gain: false, gains_like_everyone: true, told_the_meeting: true }),
    yes('tap_for_every_plot', 'A new tap beside every plot, theirs included', { stands_to_gain: true, gains_like_everyone: true, told_the_meeting: true }),
    no('own_business', "The member's own business would be paid to do the work", 'no_gain', {
      stands_to_gain: true,
      gains_like_everyone: false,
      told_the_meeting: true,
    }),
    no('did_not_say', 'Did not mention they once worked for the supplier', 'told_first', {
      stands_to_gain: false,
      gains_like_everyone: true,
      told_the_meeting: false,
    }),
  ],
}

export const STEPPING_BACK: Procedure = {
  id: 'stepping_back',
  title: 'Stepping back from a decision',
  purpose: 'So nobody has to wonder whether a decision was made for the group.',
  trigger: 'Something on the agenda touches a member, their family, their work or their money',
  outcome: 'The minutes show who stepped back, and why',
  steps: [
    { id: 'say', actor: 'The member', action: 'tells the meeting, in a sentence, what ties them to it, before it is discussed', policies: [] },
    { id: 'ask', actor: 'The president', action: 'asks whether they would gain more from it than any other member', policies: [] },
    {
      id: 'step_back',
      actor: 'The member',
      action: 'answers any questions, then votes or steps out as the policy says',
      policies: [
        {
          policy: 'taking_part_in_a_decision',
          otherwise: 'The member steps out of the room while it is discussed and decided, and does not vote on it.',
        },
      ],
    },
    { id: 'record', actor: 'The secretary', action: 'notes in the minutes who stepped back, and why', policies: [] },
  ],
}

/**
 * An officer who serves "or until a successor is elected": the members undo
 * the election as they would any decision.
 */
export const REMOVING_AN_OFFICER: PermissionPolicy = {
  id: 'removing_an_officer',
  title: 'Removing an officer',
  topic: 'officers',
  kind: 'permission',
  purpose:
    'Sometimes an officer stops doing the job, or does it badly, and will not step down. The members chose them, and can choose again: the same way they go back on any other decision, with everyone told first or most of the members behind it.',
  notes: 'Give the officer a chance to speak before the vote, as anyone would want.',
  subject: 'The members',
  action: 'remove an officer before the end of their term',
  ...GOING_BACK,
  examples: [
    yes('accounts_not_kept', 'A treasurer who stopped keeping the accounts; everyone was told, and it is seven votes to five', {
      members_told: true,
      voting_members: 20,
      votes_for: 7,
      votes_against: 5,
      votes_cast: 12,
    }),
    yes('untold_two_thirds', 'Nobody was told, and it is eight votes to four', { members_told: false, voting_members: 20, votes_for: 8, votes_against: 4, votes_cast: 12 }),
    yes('untold_most_of_all', 'Nobody was told, and 11 of all 20 members vote for it', { members_told: false, voting_members: 20, votes_for: 11, votes_against: 7, votes_cast: 18 }),
    no('sprung_on_them', 'Nobody was told, and it is seven votes to five', 'told', { members_told: false, voting_members: 20, votes_for: 7, votes_against: 5, votes_cast: 12 }),
    no('members_split', 'Everyone was told, and it is six votes to six', 'majority', { members_told: true, voting_members: 20, votes_for: 6, votes_against: 6, votes_cast: 12 }),
  ],
}

/** An officer who serves "and until a successor is elected", or simply for a term: only for something they did, and after a hearing. */
export const REMOVING_FOR_CAUSE: PermissionPolicy = {
  id: 'removing_an_officer',
  title: 'Removing an officer',
  topic: 'officers',
  kind: 'permission',
  purpose: 'An officer was chosen for a term, so ending it early takes a reason: what they did, told to them in writing, with time to answer it and a hearing before the members decide.',
  notes: 'Only members are at the hearing, and what is said there stays there. The officer may bring another member to speak for them.',
  subject: 'The members',
  action: 'remove an officer before the end of their term',
  facts: [
    duration('officer_notice', 'the notice the officer was given in writing of what they are said to have done', 'days'),
    yesNo('officer_heard', 'the officer was offered a hearing first, to answer it', 'the officer was not offered a hearing first'),
    yesNo('found_so', 'the members found at the hearing that the officer did it', 'the members did not find at the hearing that the officer did it'),
    VOTES_FOR,
    VOTES_AGAINST,
  ],
  requirements: [
    { id: 'notice', condition: all(atLeast('officer_notice', 30)) },
    { id: 'heard', condition: all(holds('officer_heard')) },
    { id: 'found', condition: all(holds('found_so')), reason: 'The members did not find that the officer did it, so the officer stays.' },
    { id: 'majority', condition: all(moreThanFact('votes_for', 'votes_against')), reason: 'There are not more votes for it than against it.' },
  ],
  examples: [
    yes('accounts_not_kept', 'A treasurer who stopped keeping the accounts, told a month ahead and heard', { officer_notice: 30, officer_heard: true, found_so: true, votes_for: 9, votes_against: 3 }),
    no('two_weeks', 'Told only two weeks ahead', 'notice', { officer_notice: 14, officer_heard: true, found_so: true, votes_for: 9, votes_against: 3 }),
    no('never_asked', 'Never offered a hearing', 'heard', { officer_notice: 30, officer_heard: false, found_so: true, votes_for: 9, votes_against: 3 }),
    no('not_shown', 'The hearing did not show that they did it', 'found', { officer_notice: 30, officer_heard: true, found_so: false, votes_for: 9, votes_against: 3 }),
    no('members_split', 'The members are split, six votes to six', 'majority', { officer_notice: 30, officer_heard: true, found_so: true, votes_for: 6, votes_against: 6 }),
  ],
}

export const REPLACING_AN_OFFICER: Procedure = {
  id: 'replacing_an_officer',
  title: 'Replacing an officer',
  purpose: 'So the work carries on, and nothing gets lost, when an officer leaves before their term is up.',
  trigger: 'An officer is leaving early, or the members want to remove one',
  outcome: 'Someone holds the office for the rest of the term, with everything they need to do it',
  steps: [
    { id: 'tell', actor: 'The officer who is leaving', action: 'tells the president in writing as early as they can, or the secretary if they are the president', policies: [] },
    {
      id: 'remove',
      actor: 'The members',
      action: 'decide at a meeting whether to remove an officer who will not step down, after hearing from them',
      details: 'Only when an officer is being removed. Most leave on their own, and this step is skipped.',
      policies: [{ policy: 'removing_an_officer', otherwise: 'The officer keeps the office until the end of their term.', goTo: 'end' }],
    },
    { id: 'hand_over', actor: 'The officer who is leaving', action: 'hands over keys, passwords, records and money within a week', policies: [] },
    {
      id: 'ask',
      actor: 'The executive committee',
      action: 'chooses a member who may serve to take the office for the rest of the term',
      details: 'If it is the president who leaves, the vice president becomes president, and it is the vice presidency that is filled.',
      policies: [{ policy: 'who_may_serve', otherwise: 'Choose someone else.' }],
    },
    { id: 'announce', actor: 'The secretary', action: 'tells every member who holds the office now', policies: [] },
  ],
}

/** Who takes over an office that empties early. */
export const fillingAnOffice = (by: 'executive' | 'members'): ChoicePolicy => ({
  id: 'filling_an_office',
  title: 'When an office is empty',
  topic: 'officers',
  kind: 'choice',
  purpose: 'So the work carries on when an officer leaves early, without waiting for the next election.',
  notes: `Whoever fills it is a member who may serve, and does so for the rest of the term. ${by === 'members' ? 'The members are told beforehand that they will choose.' : 'Every member is told.'}`,
  lead: 'An office that empties before the term ends is filled by',
  outcomes: [
    { id: 'vice_president', label: 'the vice president' },
    by === 'members' ? { id: 'members', label: 'the members at their next meeting' } : { id: 'executive_committee', label: 'the executive committee' },
  ],
  cases: [{ id: 'the_presidency', condition: all(holds('is_presidency'), holds('has_vice_president')), outcome: 'vice_president' }],
  otherwise: by === 'members' ? 'members' : 'executive_committee',
  facts: [
    yesNo('is_presidency', 'it is the president’s office that is empty', 'it is not the president’s office that is empty'),
    yesNo('has_vice_president', 'there is a vice president', 'there is no vice president'),
  ],
  examples: [
    answer('president_moves', 'The president moves away in June', 'vice_president', { is_presidency: true, has_vice_president: true }),
    answer('treasurer_leaves', 'The treasurer steps down', by === 'members' ? 'members' : 'executive_committee', { is_presidency: false, has_vice_president: true }),
    answer('no_vice', 'The president leaves, and there is no vice president', by === 'members' ? 'members' : 'executive_committee', { is_presidency: true, has_vice_president: false }),
  ],
})
export const FILLING_AN_OFFICE = fillingAnOffice('executive')

const ACTING_BETWEEN_MEETINGS = actingBetweenMeetings(USUAL_BETWEEN)

const WHO_MAY_SERVE_SECTION: Section = { id: 'who_may_serve', title: 'Who may serve as an officer', policy: 'who_may_serve' }

export const OFFICERS_STARTERS: Starter[] = [
  asked({
    id: 'officers',
    stage: 'officers',
    title: 'Officers',
    description: 'A president, a vice president, a secretary and a treasurer, and the executive committee they sit on: who may serve, for how long, and how the members elect them.',
    topic: 'officers',
    chapter: 'Officers',
    questions: HOLDING_AN_ELECTION,
    fill: (answers, handbook) => {
      const said = saidFor(handbook, 'electing') ?? {}
      return {
        procedures: [
          electingOfficers({
            list: answers.number('list'),
            counters: answers.text('counters'),
            speak: answers.choice('speak') === 'yes',
            chair: answers.text('chair'),
            secretary: answers.text('secretary'),
            hands: said.ballot === 'hands',
            seconded: said.nominated === 'seconded',
            runoff: said.win === 'runoff',
            declared: said.unopposed !== 'vote',
          }),
        ],
        policies: [THE_OFFICERS, WHO_MAY_SERVE, ELECTING_AN_OFFICER],
        bylaws: {
          article: 'Officers',
          sections: [
            { id: 'the_officers', title: 'The officers', policy: 'the_officers' },
            WHO_MAY_SERVE_SECTION,
            { id: 'electing_an_officer', title: 'Electing an officer', policy: 'electing_an_officer' },
          ],
        },
      }
    },
  }),
  {
    id: 'an_executive_committee',
    stage: 'officers',
    title: 'An executive committee',
    description: 'The officers and the heads of the committees, who look after things between the members’ meetings: what they may decide, and that they never go against the members.',
    topic: 'officers',
    procedures: [],
    policies: [ACTING_BETWEEN_MEETINGS],
    bylaws: { article: 'Between the members’ meetings', sections: [{ id: ACTING_BETWEEN_MEETINGS.id, title: ACTING_BETWEEN_MEETINGS.title, policy: ACTING_BETWEEN_MEETINGS.id }] },
  },
  {
    id: 'conflicts_of_interest',
    stage: 'officers',
    title: 'Stepping back from a decision',
    description: 'When a member stands to gain from a decision, they say so and step out. Stricter than Robert’s Rules, which ask a member not to vote and leave it to them.',
    topic: 'voting',
    chapter: 'Meetings',
    procedures: [STEPPING_BACK],
    policies: [TAKING_PART_IN_A_DECISION],
    bylaws: {
      article: 'Meetings',
      sections: [{ id: 'taking_part_in_a_decision', title: 'Stepping back from a decision', policy: 'taking_part_in_a_decision' }],
    },
  },
  {
    id: 'an_officer_leaves',
    stage: 'officers',
    title: 'Replacing an officer',
    description: 'What happens when an officer leaves early, or has to be removed: how the members decide it, and who carries on the work.',
    topic: 'officers',
    chapter: 'Officers',
    procedures: [REPLACING_AN_OFFICER],
    policies: [WHO_MAY_SERVE, REMOVING_AN_OFFICER, FILLING_AN_OFFICE],
    bylaws: {
      article: 'Officers',
      sections: [
        WHO_MAY_SERVE_SECTION,
        { id: 'removing_an_officer', title: 'Removing an officer', policy: 'removing_an_officer' },
        { id: 'filling_an_office', title: 'When an office is empty', policy: 'filling_an_office' },
      ],
    },
  },
]
