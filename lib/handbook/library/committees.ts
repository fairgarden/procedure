import { capitalize, options, permission, phrase } from '../basics/write.ts'
import type { ChoicePolicy, PermissionPolicy, Procedure } from '../model.ts'
import { saidFor } from '../questions.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { EXPENSE_COST, IN_GOOD_STANDING } from './facts.ts'
import { all, among, answer, atLeast, atMost, choice, count, holds, no, yes, yesNo } from './helpers.ts'
import { either, oneOf, shareOf } from './terms.ts'

/**
 * Committees: a few people who care about something take its detail out of
 * the members’ meeting. And what can be agreed before the next meeting, which
 * is approving, never voting.
 */

const COMMITTEE_MEMBERS = count('committee-members', 'the number of members on the committee')

export const STARTING_A_COMMITTEE: PermissionPolicy = {
  id: 'starting-a-committee',
  title: 'Starting a committee',
  topic: 'meetings',
  kind: 'permission',
  purpose:
    'A committee does a part of the group’s work: the tool shed, the events, the books. A few people who care about it get on with it, and the members’ meeting hears what they did. It needs a clear job and people to do it, or it is only a name.',
  subject: 'The members',
  action: 'start a committee',
  facts: [
    yesNo('purpose-written', 'what the committee will do is written down', 'what the committee will do is not written down'),
    COMMITTEE_MEMBERS,
    yesNo('has-head', 'a member has agreed to head the committee', 'no member has agreed to head the committee'),
  ],
  requirements: [
    { id: 'purpose', condition: all(holds('purpose-written')), reason: 'Write down what the committee will do, in a sentence or two.' },
    { id: 'people', condition: all(atLeast('committee-members', 2)) },
    { id: 'head', condition: all(holds('has-head')), reason: 'Someone has to agree to head it.' },
  ],
  examples: [
    yes('tours', 'A garden tours committee, with three members and a head', { 'purpose-written': true, 'committee-members': 3, 'has-head': true }),
    no('only-an-idea', 'Only an idea so far', 'purpose', { 'purpose-written': false, 'committee-members': 3, 'has-head': true }),
    no('one-person', 'One member who would do it all', 'people', { 'purpose-written': true, 'committee-members': 1, 'has-head': true }),
    no('nobody-to-lead', 'Four keen members, and nobody to lead', 'head', { 'purpose-written': true, 'committee-members': 4, 'has-head': false }),
  ],
}

export const COMMITTEE_MEETINGS: PermissionPolicy = {
  id: 'committee-meetings',
  title: 'When a committee meets on its own',
  topic: 'meetings',
  kind: 'permission',
  purpose:
    'A committee of four or more is big enough to need meetings of its own. Telling every member when they are keeps it open to anyone who cares. A smaller committee agrees things between the people on it, and reports to the members’ meeting.',
  subject: 'A committee',
  action: 'hold meetings of its own',
  facts: [
    COMMITTEE_MEMBERS,
    yesNo('meetings-announced', 'every member is told when and where the committee meets', 'not every member is told when and where the committee meets'),
  ],
  requirements: [
    { id: 'four-or-more', condition: all(atLeast('committee-members', 4)) },
    { id: 'announced', condition: all(holds('meetings-announced')), reason: 'Tell every member when and where the committee meets. Anyone may come.' },
  ],
  examples: [
    yes('four-announced', 'Four members, with their meetings on the notice board', { 'committee-members': 4, 'meetings-announced': true }),
    no('three-members', 'A committee of three', 'four-or-more', { 'committee-members': 3, 'meetings-announced': true }),
    no('quiet-meetings', 'Six members who meet without telling anyone', 'announced', { 'committee-members': 6, 'meetings-announced': false }),
  ],
}

const ITS_OWN = {
  'own-work': 'how its own work is shared out',
  spending: 'spending within its budget',
  'its-policies': 'a change to its part of the policies and procedures',
} as const

export interface WhatCommitteesDecide {
  /** What a committee decides by itself. */
  may: readonly (keyof typeof ITS_OWN)[]
  head: 'committee' | 'elected' | 'appointed'
  /** A large one can name a secretary of its own, to keep its minutes in its head's place. */
  ownSecretary: boolean
  /** Whoever runs the members' meetings is on every one. */
  exOfficio: boolean
  ofBoard: boolean
}

export const whatCommitteesDecide = ({ may, head, ownSecretary, exOfficio, ofBoard }: WhatCommitteesDecide): ChoicePolicy => {
  return {
    id: 'what-committees-decide',
    title: 'What committees decide',
    topic: 'amendments',
    kind: 'choice',
    purpose: 'The members’ meeting is for what matters to everyone. The details of a part of the work go better among the people who do it.',
    notes: [
      'Each committee does a part of the group’s work, named when it is started: looking after the tool shed, say, putting on events, or keeping the books. A standing committee goes on until the members end it; a special one is for a single job, and is done once it has reported on it. It has a head, {head}, who chairs its meetings and keeps its minutes. {own-secretary}',
      may.includes('its-policies') ? 'When it changes its part of the policies and procedures, it tells every member what changed, and any member can ask the next meeting to undo it.' : '',
      'To decide anything, a committee takes {quorum} of the people on it being there. {ex-officio}',
      'What it may not decide itself, it proposes. An argument about the details of its work goes to the committee first, not to the members’ meeting. {of-board}',
    ]
      .filter(Boolean)
      .join(' '),
    terms: [
      oneOf('head', 'How the head of a committee is chosen', head, {
        committee: 'chosen by the committee from among the people on it',
        elected: 'elected by the members',
        appointed: 'appointed by the executive committee',
      }),
      either(
        'own-secretary',
        'Whether a large committee can name a secretary of its own',
        ownSecretary,
        'A large committee can name one of the people on it its secretary, to keep the minutes instead.'
      ),
      shareOf('quorum', 'How many of the people on it have to be there', 'majority'),
      either(
        'ex-officio',
        'Whether whoever runs the members’ meetings is on every committee',
        exOfficio,
        'Whoever runs the members’ meetings is a member of every committee except a nominating committee, and is not counted among those who have to be there.'
      ),
      either(
        'of-board',
        'Whether the board has committees of its own',
        ofBoard,
        'The board can have committees of its own besides, for a part of its work, such as finance or nominations. The board starts them and chooses who is on them, and they answer to the board.'
      ),
    ],
    lead: 'Something that comes up in a committee is decided by',
    outcomes: [...(may.length > 0 ? [{ id: 'committee', label: 'the committee itself' }] : []), { id: 'members', label: 'the members at a meeting' }],
    cases: may.length > 0 ? [{ id: 'its-own', condition: all(among('matter', ...may)), outcome: 'committee' }] : [],
    otherwise: 'members',
    facts: may.length > 0 ? [choice('matter', 'the matter', { ...ITS_OWN, 'anything-else': 'anything else' })] : [],
    examples:
      may.length > 0
        ? [
            ...may.map((matter) => answer(matter, { 'own-work': 'Who opens the tool shed on Saturday', spending: 'New hoses, out of its budget', 'its-policies': 'A new rule on lending tools' }[matter], 'committee', { matter })),
            answer('anything-else', 'A new shed', 'members', { matter: 'anything-else' }),
          ]
        : [],
  }
}
export const WHAT_COMMITTEES_DECIDE = whatCommitteesDecide({ may: ['own-work', 'spending', 'its-policies'], head: 'committee', ownSecretary: true, exOfficio: false, ofBoard: false })

export interface Forming {
  reports: 'each' | 'quarterly' | 'yearly'
  budget: boolean
  secretary: string
  /** Who starts one, and how its head is chosen, as the bylaws have it. */
  by: 'members' | 'executive'
  head: 'committee' | 'elected' | 'appointed'
  /** A large one can name a secretary of its own, as the bylaws have it. */
  ownSecretary: boolean
}

const REPORTS = { each: 'at each members’ meeting', quarterly: 'to the members four times a year', yearly: 'to the members once a year' } as const

const formingACommittee = ({ reports, budget, secretary, by, head, ownSecretary }: Forming): Procedure => {
  const members = by === 'members'
  return {
    id: 'forming-a-committee',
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
        policies: [{ policy: 'starting-a-committee', otherwise: 'Say what is missing. The proposal can come back once it is there.' }],
      },
      ...(head === 'committee'
        ? []
        : [{ id: 'head', actor: head === 'elected' ? 'The members' : 'The executive committee', action: head === 'elected' ? 'elect its head' : 'appoints its head', policies: [] }]),
      {
        id: 'meet',
        actor: 'The committee',
        action: `${head === 'committee' ? 'chooses its head, ' : ''}${ownSecretary ? 'names a secretary of its own if it is large, ' : ''}and says when it will meet`.replace(/^and /, ''),
        policies: [{ policy: 'committee-meetings', otherwise: 'It does not hold meetings of its own: the people on it agree things among themselves.' }],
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
  id: 'urgent-decisions',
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
    const approving = officers ? count('officers-approving', 'the number of officers who approve the expense') : count('members-approving', 'the number of members who approve the expense')
    return {
      procedures: [
        {
          id: 'paying-for-something-urgent',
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
              policies: [{ policy: 'urgent-spending', otherwise: 'It waits for the members’ meeting. If it is not safe to leave, close off whatever is broken until then.' }],
            },
            { id: 'pay', actor: 'The member', action: 'pays for it, and keeps the receipt', policies: [] },
            { id: 'report', actor: capitalize(holder), action: 'pays the member back, and tells the next members’ meeting what it was for and who approved it', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'urgent-spending',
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
              requirement: { id: 'small', condition: all(atMost('expense-cost', most)), reason: 'This is too much to approve this way. Bring it to the members’ meeting.' },
              facts: [EXPENSE_COST],
              met: { 'expense-cost': most / 2 },
              yes: [{ id: 'just-small-enough', title: 'A part for the water pump, for exactly as much as that', facts: { 'expense-cost': most } }],
              no: [{ id: 'too-much', title: 'A hose reel that costs a little more', facts: { 'expense-cost': most + 0.01 } }],
            },
            {
              requirement: { id: 'enough-approve', condition: all(atLeast(approving.id, needed)) },
              facts: [approving],
              met: { [approving.id]: needed },
              no: [{ id: 'one-short', title: 'One too few could be reached', facts: { [approving.id]: needed - 1 } }],
            },
            {
              requirement: { id: 'urgent', condition: all(holds('cannot-wait')), reason: 'It can wait, so it goes to the members’ meeting.' },
              facts: [yesNo('cannot-wait', 'it cannot wait until the next members’ meeting', 'it can wait until the next members’ meeting')],
              met: { 'cannot-wait': true },
              no: [{ id: 'spring-seeds', title: 'Seeds for next spring', facts: { 'cannot-wait': false } }],
            },
            {
              requirement: { id: 'told', condition: all(holds('holder-told')), reason: `Tell ${holder} first.` },
              facts: [yesNo('holder-told', `${holder} has been told`, `${holder} has not been told`)],
              met: { 'holder-told': true },
              no: [{ id: 'nobody-said', title: `Nobody told ${holder}`, facts: { 'holder-told': false } }],
            },
          ],
          { id: 'broken-lock', title: 'A lock for the shed, the morning after a break-in' }
        ),
      ],
    }
  },
})

/**
 * Joining a committee: a member in good standing, who comes to one of its
 * meetings first where the group asks it, so they know its work before they
 * take a part in it.
 */
const JOINING_A_COMMITTEE: Starter = asked({
  id: 'committee-membership',
  stage: 'committees',
  title: 'Joining a committee',
  description: 'Who may join a committee, and whether they come to one of its meetings first, so they know its work before they take a part in it.',
  topic: 'meetings',
  chapter: 'Committees',
  questions: [
    { id: 'meeting', kind: 'choice', label: 'Does someone come to one of its meetings before joining?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'everyone', more: true, kind: 'choice', label: 'Is every member on a committee, or on the executive committee?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const meeting = answers.choice('meeting') === 'yes'
    const everyone = answers.choice('everyone') === 'yes'
    return {
      procedures: [
        {
          id: 'signing-up-for-a-committee',
          title: 'Signing up for a committee',
          purpose: 'So a member joins a committee knowing what it does, and the committee knows who is on it.',
          trigger: 'A member wants to join a committee',
          outcome: 'They are on the committee, or know what to do first',
          steps: [
            ...(meeting ? [{ id: 'come', actor: 'The member', action: 'comes to one of the committee’s meetings', policies: [] }] : []),
            { id: 'ask', actor: 'The member', action: 'asks the committee’s head to join', policies: [] },
            { id: 'add', actor: 'The committee’s head', action: 'adds them to the committee’s list of members', policies: [{ policy: 'joining-a-committee', otherwise: 'Tell them what to do first.' }] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'joining-a-committee',
            title: 'Joining a committee',
            topic: 'meetings',
            purpose: 'A committee is the members who do a part of the group’s work. Anyone in good standing can take a part in it, once they know what it does.',
            subject: 'A member',
            action: 'join a committee',
          },
          [
            {
              requirement: { id: 'standing', condition: all(holds('in-good-standing')), reason: 'Only a member in good standing joins a committee.' },
              facts: [IN_GOOD_STANDING],
              met: { 'in-good-standing': true },
              no: [{ id: 'lapsed', title: 'A member whose dues are unpaid', facts: { 'in-good-standing': false } }],
            },
            ...(meeting
              ? [
                  {
                    requirement: { id: 'came', condition: all(holds('attended-a-committee-meeting')), reason: 'They come to one of its meetings first.' },
                    facts: [yesNo('attended-a-committee-meeting', 'they came to one of the committee’s meetings', 'they have not come to one of its meetings')],
                    met: { 'attended-a-committee-meeting': true },
                    no: [{ id: 'never-came', title: 'Signed up online, never came', facts: { 'attended-a-committee-meeting': false } }],
                  },
                ]
              : []),
          ],
          { id: 'came-to-a-meeting', title: 'A member who came to its last meeting' }
        ),
        ...(everyone
          ? [
              permission(
                { id: 'serving-on-a-committee', title: 'Serving on a committee', topic: 'meetings', purpose: 'The work is shared: every member takes a part of it.', subject: 'A member', verb: 'is', action: 'doing their part' },
                [
                  {
                    requirement: { id: 'on-one', condition: { match: 'any' as const, tests: [holds('on-a-committee'), holds('on-the-executive')] }, reason: 'Every member is on a committee, or on the executive committee.' },
                    facts: [yesNo('on-a-committee', 'they are on a committee', 'they are on no committee'), yesNo('on-the-executive', 'they serve on the executive committee', 'they do not')],
                    met: { 'on-a-committee': true, 'on-the-executive': false },
                    yes: [{ id: 'on-the-executive', title: 'The treasurer, on no committee but the executive', facts: { 'on-a-committee': false, 'on-the-executive': true } }],
                    no: [{ id: 'on-none', title: 'A member on no committee at all', facts: { 'on-a-committee': false } }],
                  },
                ],
                { id: 'on-the-compost-committee', title: 'A member of the compost committee' }
              ),
            ]
          : []),
      ],
      bylaws: {
        article: 'Committees',
        sections: [
          { id: 'joining-a-committee', title: 'Joining a committee', policy: 'joining-a-committee' },
          ...(everyone ? [{ id: 'serving-on-a-committee', title: 'Serving on a committee', policy: 'serving-on-a-committee' }] : []),
        ],
      },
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
            by: said['started-by'] === 'executive' ? 'executive' : 'members',
            head: said.head === 'elected' || said.head === 'appointed' ? said.head : 'committee',
            ownSecretary: said['own-secretary'] !== 'no',
          }),
        ],
        policies: [STARTING_A_COMMITTEE, COMMITTEE_MEETINGS, WHAT_COMMITTEES_DECIDE],
        bylaws: {
          article: 'Committees',
          sections: [
            { id: 'starting-a-committee', title: 'Starting a committee', policy: 'starting-a-committee' },
            { id: 'committee-meetings', title: 'When a committee meets on its own', policy: 'committee-meetings' },
            { id: 'what-committees-decide', title: 'What committees decide', policy: 'what-committees-decide' },
          ],
        },
      }
    },
  }),
  JOINING_A_COMMITTEE,
  URGENT,
]
