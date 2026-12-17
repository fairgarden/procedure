import { capitalize, options, permission, phrase } from '../basics/write.ts'
import type { ChoicePolicy, PermissionPolicy, Procedure } from '../model.ts'
import { saidFor } from '../questions.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { EXPENSE_COST } from './facts.ts'
import { all, among, answer, atLeast, atMost, choice, count, holds, no, yes, yesNo } from './helpers.ts'
import { either, oneOf, shareOf } from './terms.ts'

/**
 * Committees: a few people who care about something take its detail out of
 * the members’ meeting. And what can be agreed before the next meeting, which
 * is approving, never voting.
 */

const COMMITTEE_MEMBERS = count('committee_members', 'the number of members on the committee')

export const STARTING_A_COMMITTEE: PermissionPolicy = {
  id: 'starting_a_committee',
  title: 'Starting a committee',
  topic: 'meetings',
  kind: 'permission',
  purpose:
    'A committee does a part of the group’s work: the tool shed, the events, the books. A few people who care about it get on with it, and the members’ meeting hears what they did. It needs a clear job and people to do it, or it is only a name.',
  subject: 'The members',
  action: 'start a committee',
  facts: [
    yesNo('purpose_written', 'what the committee will do is written down', 'what the committee will do is not written down'),
    COMMITTEE_MEMBERS,
    yesNo('has_head', 'a member has agreed to head the committee', 'no member has agreed to head the committee'),
  ],
  requirements: [
    { id: 'purpose', condition: all(holds('purpose_written')), reason: 'Write down what the committee will do, in a sentence or two.' },
    { id: 'people', condition: all(atLeast('committee_members', 2)) },
    { id: 'head', condition: all(holds('has_head')), reason: 'Someone has to agree to head it.' },
  ],
  examples: [
    yes('tours', 'A garden tours committee, with three members and a head', { purpose_written: true, committee_members: 3, has_head: true }),
    no('only_an_idea', 'Only an idea so far', 'purpose', { purpose_written: false, committee_members: 3, has_head: true }),
    no('one_person', 'One member who would do it all', 'people', { purpose_written: true, committee_members: 1, has_head: true }),
    no('nobody_to_lead', 'Four keen members, and nobody to lead', 'head', { purpose_written: true, committee_members: 4, has_head: false }),
  ],
}

export const COMMITTEE_MEETINGS: PermissionPolicy = {
  id: 'committee_meetings',
  title: 'When a committee meets on its own',
  topic: 'meetings',
  kind: 'permission',
  purpose:
    'A committee of four or more is big enough to need meetings of its own. Telling every member when they are keeps it open to anyone who cares. A smaller committee agrees things among its members, and reports to the members’ meeting.',
  subject: 'A committee',
  action: 'hold meetings of its own',
  facts: [
    COMMITTEE_MEMBERS,
    yesNo('meetings_announced', 'every member is told when and where the committee meets', 'not every member is told when and where the committee meets'),
  ],
  requirements: [
    { id: 'four_or_more', condition: all(atLeast('committee_members', 4)) },
    { id: 'announced', condition: all(holds('meetings_announced')), reason: 'Tell every member when and where the committee meets. Anyone may come.' },
  ],
  examples: [
    yes('four_announced', 'Four members, with their meetings on the notice board', { committee_members: 4, meetings_announced: true }),
    no('three_members', 'A committee of three', 'four_or_more', { committee_members: 3, meetings_announced: true }),
    no('quiet_meetings', 'Six members who meet without telling anyone', 'announced', { committee_members: 6, meetings_announced: false }),
  ],
}

const ITS_OWN = {
  own_work: 'how its own work is shared out',
  spending: 'spending within its budget',
  its_policies: 'a change to its part of the policies and procedures',
} as const

export interface WhatCommitteesDecide {
  /** What a committee decides by itself. */
  may: readonly (keyof typeof ITS_OWN)[]
  head: 'committee' | 'elected' | 'appointed'
  /** Whoever runs the members' meetings is on every one. */
  exOfficio: boolean
  ofBoard: boolean
}

export const whatCommitteesDecide = ({ may, head, exOfficio, ofBoard }: WhatCommitteesDecide): ChoicePolicy => {
  return {
    id: 'what_committees_decide',
    title: 'What committees decide',
    topic: 'amendments',
    kind: 'choice',
    purpose: 'The members’ meeting is for what matters to everyone. The details of a part of the work go better among the people who do it.',
    notes: [
      'Each committee does a part of the group’s work, named when it is started: looking after the tool shed, say, putting on events, or keeping the books. A standing committee goes on until the members end it; a special one is for a single job, and is done once it has reported on it. It has a head, {head}.',
      may.includes('its_policies') ? 'When it changes its part of the policies and procedures, it tells every member what changed, and any member can ask the next meeting to undo it.' : '',
      'To decide anything, a committee takes {quorum} of its members being there. {ex_officio}',
      'What it may not decide itself, it proposes. An argument about the details of its work goes to the committee first, not to the members’ meeting. {of_board}',
    ]
      .filter(Boolean)
      .join(' '),
    terms: [
      oneOf('head', 'How the head of a committee is chosen', head, {
        committee: 'chosen by the committee from among its members',
        elected: 'elected by the members',
        appointed: 'appointed by the executive committee',
      }),
      shareOf('quorum', 'How many of its members have to be there', 'majority'),
      either(
        'ex_officio',
        'Whether whoever runs the members’ meetings is on every committee',
        exOfficio,
        'Whoever runs the members’ meetings is a member of every committee except a nominating committee, and is not counted among those who have to be there.'
      ),
      either(
        'of_board',
        'Whether the board has committees of its own',
        ofBoard,
        'The board can have committees of its own besides, for a part of its work, such as finance or nominations. The board starts them and chooses who is on them, and they answer to the board.'
      ),
    ],
    lead: 'Something that comes up in a committee is decided by',
    outcomes: [...(may.length > 0 ? [{ id: 'committee', label: 'the committee itself' }] : []), { id: 'members', label: 'the members at a meeting' }],
    cases: may.length > 0 ? [{ id: 'its_own', condition: all(among('matter', ...may)), outcome: 'committee' }] : [],
    otherwise: 'members',
    facts: may.length > 0 ? [choice('matter', 'the matter', { ...ITS_OWN, anything_else: 'anything else' })] : [],
    examples:
      may.length > 0
        ? [
            ...may.map((matter) => answer(matter, { own_work: 'Who opens the tool shed on Saturday', spending: 'New hoses, out of its budget', its_policies: 'A new rule on lending tools' }[matter], 'committee', { matter })),
            answer('anything_else', 'A new shed', 'members', { matter: 'anything_else' }),
          ]
        : [],
  }
}
export const WHAT_COMMITTEES_DECIDE = whatCommitteesDecide({ may: ['own_work', 'spending', 'its_policies'], head: 'committee', exOfficio: false, ofBoard: false })

export interface Forming {
  reports: 'each' | 'quarterly' | 'yearly'
  budget: boolean
  secretary: string
  /** Who starts one, and how its head is chosen, as the bylaws have it. */
  by: 'members' | 'executive'
  head: 'committee' | 'elected' | 'appointed'
}

const REPORTS = { each: 'at each members’ meeting', quarterly: 'to the members four times a year', yearly: 'to the members once a year' } as const

const formingACommittee = ({ reports, budget, secretary, by, head }: Forming): Procedure => {
  const members = by === 'members'
  return {
    id: 'forming_a_committee',
    title: 'Forming a committee',
    purpose: 'So a committee starts with a job to do, people to do it, and someone to lead it.',
    trigger: 'A member thinks some part of the work needs a committee',
    outcome: 'The committee exists, everyone knows what it looks after, and when it meets',
    steps: [
      { id: 'write', actor: 'The member who wants a committee', action: 'writes down what work the committee would do, in a sentence or two, and finds others to serve on it', policies: [] },
      { id: 'propose', actor: 'The member', action: members ? 'brings it to the next members’ meeting' : 'brings it to the executive committee', policies: [] },
      {
        id: 'decide',
        actor: members ? 'The members' : 'The executive committee',
        action: `${members ? 'decide' : 'decides'} whether to start it, and what work it does${budget ? ', and gives it a budget if it needs one' : ''}`,
        policies: [{ policy: 'starting_a_committee', otherwise: 'Say what is missing. The proposal can come back once it is there.' }],
      },
      ...(head === 'committee'
        ? []
        : [{ id: 'head', actor: head === 'elected' ? 'The members' : 'The executive committee', action: head === 'elected' ? 'elect its head' : 'appoints its head', policies: [] }]),
      {
        id: 'meet',
        actor: 'The committee',
        action: head === 'committee' ? 'chooses its head, and says when it will meet' : 'says when it will meet',
        policies: [{ policy: 'committee_meetings', otherwise: 'It does not hold meetings of its own: its members agree things among themselves.' }],
      },
      { id: 'list', actor: capitalize(phrase(secretary)), action: 'adds the committee, its head and its work to the list of committees', policies: [] },
      { id: 'report', actor: 'The head of the committee', action: `says what it has done ${REPORTS[reports]}`, policies: [] },
    ],
  }
}

/*
 * Something that cannot wait.
 */

const URGENT: Starter = asked({
  id: 'urgent_decisions',
  stage: 'committees',
  title: 'Something urgent before the next meeting',
  description:
    'When something small cannot wait for a meeting, a few people can approve the cost. They approve, and never vote: a vote is for a meeting, where both sides are heard.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'most', kind: 'number', money: true, label: 'Up to how much can be spent this way?', min: 1, max: 1_000_000, value: 100 },
    {
      id: 'by',
      kind: 'choice',
      label: 'Who approves it?',
      options: options({ members: 'A few members together', officers: 'Any two officers' }),
      value: 'members',
    },
    { id: 'members', kind: 'number', label: 'How many members?', when: { question: 'by', is: ['members'] }, min: 2, max: 50, value: 5 },
    { id: 'holder', more: true, kind: 'text', label: 'Who is told, and pays for it?', value: 'the treasurer' },
  ],
  fill(answers) {
    const most = answers.number('most')
    const officers = answers.choice('by') === 'officers'
    const needed = officers ? 2 : answers.number('members')
    const holder = phrase(answers.text('holder'))
    const approving = officers ? count('officers_approving', 'the number of officers who approve the expense') : count('members_approving', 'the number of members who approve the expense')
    return {
      procedures: [
        {
          id: 'paying_for_something_urgent',
          title: 'Paying for something urgent',
          purpose: 'So something that cannot wait gets fixed, and everyone still hears what was spent and why.',
          trigger: 'Something breaks, or goes wrong, and cannot wait for the next members’ meeting',
          outcome: 'It is fixed and paid for, and the members hear about it at the next meeting',
          steps: [
            { id: 'ask', actor: 'The member who finds it', action: `tells ${holder}, and asks ${officers ? 'the officers' : 'other members'} to approve the cost, in person or in the group chat`, policies: [] },
            {
              id: 'check',
              actor: capitalize(holder),
              action: 'checks it can be approved this way',
              policies: [{ policy: 'urgent_spending', otherwise: 'It waits for the members’ meeting. If it is not safe to leave, close off whatever is broken until then.' }],
            },
            { id: 'pay', actor: 'The member', action: 'pays for it, and keeps the receipt', policies: [] },
            { id: 'report', actor: capitalize(holder), action: 'pays the member back, and tells the next members’ meeting what it was for and who approved it', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'urgent_spending',
            title: 'Spending on something urgent',
            topic: 'money',
            purpose:
              'Some things cannot wait: a broken lock, a burst pipe. This lets a few people approve a small, urgent cost so it gets fixed, while anything bigger still waits for the members’ meeting, where everyone can have their say.',
            notes: 'Call this agreeing or approving, never voting. When a rule once said five members could vote for a small expense, people took it to mean that five members could decide anything.',
            subject: officers ? 'Officers' : 'Members',
            action: 'approve an urgent expense without waiting for the members’ meeting',
          },
          [
            {
              requirement: { id: 'small', condition: all(atMost('expense_cost', most)), reason: 'This is too much to approve this way. Bring it to the members’ meeting.' },
              facts: [EXPENSE_COST],
              met: { expense_cost: most / 2 },
              yes: [{ id: 'just_small_enough', title: 'A part for the water pump, for exactly as much as that', facts: { expense_cost: most } }],
              no: [{ id: 'too_much', title: 'A hose reel that costs a little more', facts: { expense_cost: most + 0.01 } }],
            },
            {
              requirement: { id: 'enough_approve', condition: all(atLeast(approving.id, needed)) },
              facts: [approving],
              met: { [approving.id]: needed },
              no: [{ id: 'one_short', title: 'One too few could be reached', facts: { [approving.id]: needed - 1 } }],
            },
            {
              requirement: { id: 'urgent', condition: all(holds('cannot_wait')), reason: 'It can wait, so it goes to the members’ meeting.' },
              facts: [yesNo('cannot_wait', 'it cannot wait until the next members’ meeting', 'it can wait until the next members’ meeting')],
              met: { cannot_wait: true },
              no: [{ id: 'spring_seeds', title: 'Seeds for next spring', facts: { cannot_wait: false } }],
            },
            {
              requirement: { id: 'told', condition: all(holds('holder_told')), reason: `Tell ${holder} first.` },
              facts: [yesNo('holder_told', `${holder} has been told`, `${holder} has not been told`)],
              met: { holder_told: true },
              no: [{ id: 'nobody_said', title: `Nobody told ${holder}`, facts: { holder_told: false } }],
            },
          ],
          { id: 'broken_lock', title: 'A lock for the shed, the morning after a break-in' }
        ),
      ],
    }
  },
})

export const COMMITTEES_STARTERS: readonly Starter[] = [
  asked({
    id: 'committees',
    stage: 'committees',
    title: 'Starting a committee',
    description:
      'How the members start a committee to do a part of the group’s work, when it holds meetings of its own, and what it may decide by itself, so the details stay out of the members’ meeting.',
    topic: 'meetings',
    chapter: 'Committees',
    questions: [
      { id: 'reports', kind: 'choice', label: 'How often does a committee say what it has done?', options: options({ each: 'At each members’ meeting', quarterly: 'Four times a year', yearly: 'Once a year' }), value: 'each' },
      { id: 'budget', kind: 'choice', label: 'Can a committee have a budget of its own?', options: options({ yes: 'Yes, if it needs one', no: 'No' }), value: 'yes' },
      { id: 'secretary', more: true, kind: 'text', label: 'Who keeps the list of committees?', value: 'the secretary' },
    ],
    fill: (answers, handbook) => {
      const said = saidFor(handbook, 'committees') ?? {}
      return {
        procedures: [
          formingACommittee({
            reports: answers.choice('reports') as Forming['reports'],
            budget: answers.choice('budget') === 'yes',
            secretary: answers.text('secretary'),
            by: said.started_by === 'executive' ? 'executive' : 'members',
            head: said.head === 'elected' || said.head === 'appointed' ? said.head : 'committee',
          }),
        ],
        policies: [STARTING_A_COMMITTEE, COMMITTEE_MEETINGS, WHAT_COMMITTEES_DECIDE],
        bylaws: {
          article: 'Committees',
          sections: [
            { id: 'starting_a_committee', title: 'Starting a committee', policy: 'starting_a_committee' },
            { id: 'committee_meetings', title: 'When a committee meets on its own', policy: 'committee_meetings' },
            { id: 'what_committees_decide', title: 'What committees decide', policy: 'what_committees_decide' },
          ],
        },
      }
    },
  }),
  URGENT,
]
