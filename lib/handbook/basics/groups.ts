import type { Basic } from '../basics.ts'
import { COMMITTEE_MEETINGS, STARTING_A_COMMITTEE, whatCommitteesDecide, type WhatCommitteesDecide } from '../library/committees.ts'
import { complaintProcedure, hearingAComplaint, rightToBeHeard, type Grievances } from '../library/complaints.ts'
import { all, atLeast } from '../library/helpers.ts'
import { factIn, options, permission, type Part } from './write.ts'

/**
 * The basics about working in smaller groups, and falling out: committees,
 * and grievances.
 */

export const COMMITTEES_BASIC: Basic = {
  id: 'committees',
  title: 'Committees',
  asks: 'How is a committee started to do a part of the work, who leads it, and what can it do by itself?',
  why: 'Without committees every detail comes to the members’ meeting, which drags; with committees nobody defined, nobody knows who decided what.',
  questions: [
    {
      id: 'started-by',
      kind: 'choice',
      label: 'Who can start a committee?',
      options: options({ members: 'The members, at a meeting', executive: 'The executive committee, telling the members' }),
      value: 'members',
    },
    { id: 'members-needed', more: true, kind: 'number', label: 'How many members does a new committee need?', min: 2, max: 10, value: 2 },
    {
      id: 'head',
      kind: 'choice',
      label: 'How is its head chosen?',
      options: options({
        committee: ['The committee chooses one of the people on it', 'What happens anyway, where nobody else has named one.'],
        elected: 'The members elect them',
        appointed: 'The executive committee appoints them',
      }, 'committee'),
      value: 'committee',
    },
    {
      id: 'own-secretary',
      more: true,
      kind: 'choice',
      label: 'Can a large committee name a secretary of its own?',
      note: 'Its head chairs its meetings and keeps its minutes. A secretary keeps the minutes instead, where there is a lot to write down.',
      options: options({ yes: 'Yes', no: 'No: its head always keeps them' }, 'yes'),
      value: 'yes',
    },
    {
      id: 'own-meetings',
      more: true,
      kind: 'number',
      label: 'From how many members does a committee hold meetings of its own?',
      note: 'A smaller one agrees things between the people on it, and reports to the members’ meetings.',
      min: 2,
      max: 20,
      value: 4,
    },
    {
      id: 'may-do',
      kind: 'several',
      label: 'What can a committee do by itself?',
      note: 'Whatever is not ticked, it proposes, and the members decide.',
      options: options({
        organize: 'Organize its own work: who does what, and when',
        spend: 'Spend money, up to its budget',
        policies: 'Change its part of the policies and procedures, where it has one, as long as any member can ask the next meeting to undo it',
      }),
      value: ['organize', 'spend', 'policies'],
    },
    {
      id: 'ex-officio',
      more: true,
      kind: 'choice',
      label: 'Is whoever runs the members’ meetings on every committee?',
      options: options({ yes: ['Yes, except a nominating committee', 'They may come, and do not have to.'], no: 'No' }),
      value: 'yes',
    },
    {
      id: 'board-committees',
      more: true,
      kind: 'choice',
      label: 'Does the board have committees of its own?',
      note: 'A committee of the organization answers to the members. A committee of the board does a part of the board’s work, and answers to the board.',
      options: options({ no: 'No, or there is no board', yes: 'Yes: finance, audit or nominations, say' }),
      value: 'no',
    },
  ],
  build(answers) {
    const byMembers = answers.choice('started-by') === 'members'
    const needed = answers.number('members-needed')
    const own = answers.number('own-meetings')
    const starting = permission(
      {
        id: 'starting-a-committee',
        title: STARTING_A_COMMITTEE.title,
        topic: 'meetings',
        purpose: STARTING_A_COMMITTEE.purpose,
        subject: byMembers ? 'The members' : 'The executive committee',
        action: 'start a committee',
      },
      [
        {
          requirement: STARTING_A_COMMITTEE.requirements.find(({ id }) => id === 'purpose')!,
          facts: [factIn(STARTING_A_COMMITTEE, 'purpose-written')],
          met: { 'purpose-written': true },
          no: [{ id: 'only-an-idea', title: 'Only an idea so far', facts: { 'purpose-written': false } }],
        },
        {
          requirement: { id: 'people', condition: all(atLeast('committee-members', needed)) },
          facts: [factIn(STARTING_A_COMMITTEE, 'committee-members')],
          met: { 'committee-members': needed + 2 },
          yes: [{ id: 'just-enough-people', title: `Exactly ${needed} members, and a head`, facts: { 'committee-members': needed } }],
          no: [{ id: 'one-short', title: `${needed - 1 === 1 ? 'One member' : `${needed - 1} members`}, keen to start`, facts: { 'committee-members': needed - 1 } }],
        },
        {
          requirement: STARTING_A_COMMITTEE.requirements.find(({ id }) => id === 'head')!,
          facts: [factIn(STARTING_A_COMMITTEE, 'has-head')],
          met: { 'has-head': true },
          no: [{ id: 'nobody-to-lead', title: 'Plenty of keen members, and nobody to lead', facts: { 'has-head': false } }],
        },
      ] satisfies Part[],
      { id: 'garden-tours', title: 'A tours committee, with its work written down, people on it and a head' }
    )
    const meetings = permission(
      {
        id: 'committee-meetings',
        title: COMMITTEE_MEETINGS.title,
        topic: 'meetings',
        purpose: COMMITTEE_MEETINGS.purpose,
        subject: 'A committee',
        action: 'hold meetings of its own',
      },
      [
        {
          requirement: { id: 'big-enough', condition: all(atLeast('committee-members', own)) },
          facts: [factIn(COMMITTEE_MEETINGS, 'committee-members')],
          met: { 'committee-members': own + 2 },
          yes: [{ id: 'just-big-enough', title: `A committee of ${own}`, facts: { 'committee-members': own } }],
          no: [{ id: 'one-too-few', title: `A committee of ${own - 1}`, facts: { 'committee-members': own - 1 } }],
        },
        {
          requirement: COMMITTEE_MEETINGS.requirements.find(({ id }) => id === 'announced')!,
          facts: [factIn(COMMITTEE_MEETINGS, 'meetings-announced')],
          met: { 'meetings-announced': true },
          no: [{ id: 'quiet-meetings', title: 'A committee that meets without telling anyone', facts: { 'meetings-announced': false } }],
        },
      ],
      { id: 'open-meetings', title: 'A busy committee, with its meetings on the notice board' }
    )
    const mayDo = answers.several('may-do')
    const decides = whatCommitteesDecide({
      may: (['own-work', 'spending', 'its-policies'] as const).filter((what) => mayDo.includes({ 'own-work': 'organize', spending: 'spend', 'its-policies': 'policies' }[what])),
      head: answers.choice('head') as WhatCommitteesDecide['head'],
      ownSecretary: answers.choice('own-secretary') === 'yes',
      exOfficio: answers.choice('ex-officio') === 'yes',
      ofBoard: answers.choice('board-committees') === 'yes',
    })
    return {
      article: 'Committees',
      sections: [
        { id: 'starting-a-committee', title: 'Starting a committee', policy: 'starting-a-committee' },
        { id: 'committee-meetings', title: 'When a committee meets on its own', policy: 'committee-meetings' },
        { id: 'what-committees-decide', title: 'What committees decide', policy: 'what-committees-decide' },
      ],
      policies: [starting, meetings, decides],
    }
  },
  policies: ['starting-a-committee', 'committee-meetings', 'what-committees-decide'],
  prompts: [
    'What work a committee does, and who can start one',
    'How its head is chosen, and whether it can have a secretary of its own',
    'When it holds meetings of its own, and who may come',
    'What it can do by itself: its own work, spending, a part of the policies',
    'How it reports to the members',
  ],
}

export const GRIEVANCES_BASIC: Basic = {
  id: 'grievances',
  title: 'Grievances',
  asks: 'What happens when one member has a complaint about another?',
  why: 'A falling-out with no agreed way through splits a group into sides; and deciding the way through during one looks like taking a side.',
  questions: [
    {
      id: 'hearers',
      kind: 'choice',
      label: 'Who hears a complaint?',
      options: options({
        'two-members': ['Two members who are not part of it', 'Quick, and close to the people involved.'],
        committee: 'A grievance committee',
        executive: 'The executive committee',
      }),
      value: 'two-members',
    },
    { id: 'heard-days', kind: 'number', label: 'Within how long of raising it is someone heard?', unit: 'days', min: 1, max: 60, value: 14 },
    { id: 'decided-days', more: true, kind: 'number', label: 'Within how long of being heard is it decided?', unit: 'days', min: 1, max: 90, value: 14 },
    {
      id: 'companion',
      more: true,
      kind: 'choice',
      label: 'Can each side bring someone with them?',
      options: options({ yes: 'Yes', no: 'No' }),
      value: 'yes',
    },
    {
      id: 'appeal',
      more: true,
      kind: 'choice',
      label: 'Can a decision be taken to the members?',
      options: options({ yes: 'Yes, at their next meeting, and theirs is final', no: 'No: the decision is final' }),
      value: 'yes',
    },
    {
      id: 'about-officer',
      more: true,
      kind: 'choice',
      label: 'Who hears a complaint about an officer?',
      options: options({
        members: 'Two members who are not officers',
        executive: 'The executive committee, without that officer',
        meeting: 'The members, at a meeting',
      }),
      value: 'members',
    },
  ],
  build(answers) {
    const chosen: Grievances = {
      hearers: answers.choice('hearers') as Grievances['hearers'],
      heardDays: answers.number('heard-days'),
      decidedDays: answers.number('decided-days'),
      companion: answers.choice('companion') === 'yes',
      appeal: answers.choice('appeal') === 'yes',
      aboutOfficer: answers.choice('about-officer') as Grievances['aboutOfficer'],
    }
    return {
      article: 'Grievances',
      sections: [
        { id: 'the-right-to-be-heard', title: 'The right to be heard', policy: 'the-right-to-be-heard' },
        { id: 'hearing-a-complaint', title: 'Hearing a complaint', policy: 'hearing-a-complaint' },
      ],
      policies: [rightToBeHeard(chosen), hearingAComplaint(chosen)],
      procedures: [complaintProcedure(chosen)],
      chapter: 'Getting along',
    }
  },
  policies: ['the-right-to-be-heard', 'hearing-a-complaint'],
  prompts: [
    'Who hears a complaint, and that nobody involved does',
    'How soon someone is heard, and how soon it is decided',
    'Whether each side can bring someone',
    'Whether a decision can be appealed, and to whom',
    'What happens when the complaint is about an officer',
    'When the law has to be involved instead',
  ],
}

