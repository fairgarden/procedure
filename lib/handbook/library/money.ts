import { readNumber } from '../../forms/fields.ts'
import { capitalize, days, options, permission, phrase, type Part } from '../basics/write.ts'
import { FISCAL_YEAR, fiscalYearIn, fiscalYearOf } from '../budget.ts'
import { monthName } from '../english.ts'
import { idFrom, MONTHS, type Case, type ChoiceExample, type ChoicePolicy, type Id, type Month, type Procedure, type Said, type Step, type Term } from '../model.ts'
import { saidFor } from '../questions.ts'
import { standardsIn } from '../standards.ts'
import { numberOf, oneOf } from './terms.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { EXPENSE_COST } from './facts.ts'
import { all, amount, answer, answeredBy, atMost, duration, holds, yesNo } from './helpers.ts'

/**
 * Money: who says yes to spending it, how somebody who paid for something gets
 * it back, and what to do with a gift. The sums are asked, since no two groups
 * have the same; and they go in the policies and procedures, where they are
 * easy to change.
 */

const IN_BUDGET = yesNo('in-budget', "the expense is in this year's budget", "the expense is not in this year's budget")

export interface Spending {
  /** Up to this much, in the budget, whoever looks after the money says yes alone. */
  small: number
  /** And up to this much, the executive committee. */
  planned: number
  /** Whether the executive committee can also agree to something that is not in the budget. */
  unplanned: 'members' | 'executive'
  holder: string
  /** Routine, recurring bills, as water or supplies, are approved by whoever looks after the money, whatever they cost. */
  routine?: boolean
  /** An emergency, to protect people or property, is approved by the executive committee, whatever it costs, and reported at the next meeting. */
  emergency?: boolean
}

const ROUTINE = yesNo('routine', 'it is a routine, recurring bill, as water or supplies', 'it is not')
const EMERGENCY = yesNo('emergency', 'it is an emergency, to protect people or property', 'it is not')

const USUAL_SPENDING: Spending = { small: 250, planned: 1000, unplanned: 'members', holder: 'the treasurer' }

export const whoApprovesSpending = ({ small, planned, unplanned, holder, routine = false, emergency = false }: Spending): ChoicePolicy => {
  const described = {
    id: 'who-approves-spending',
    title: 'Who approves spending',
    topic: 'money' as const,
    purpose:
      'Small, planned costs should not wait for a meeting, and big or unplanned ones should be seen by more people. The budget, which the members agree each year, is what makes a cost planned.',
  }
  const alone = small > 0
  const committee = planned > small

  const either = committee && unplanned === 'executive'
  // Whether it is in the budget matters only where some limit asks it.
  const budgeted = alone || (committee && !either)
  // Asked first, before what it costs: a routine bill, and an emergency, which cannot wait.
  const kinds = { ...(routine ? { routine: false } : {}), ...(emergency ? { emergency: false } : {}) }
  const cases: Case[] = [
    ...(routine ? [{ id: 'routine', condition: all(holds('routine')), outcome: 'treasurer' }] : []),
    ...(emergency ? [{ id: 'emergency', condition: all(holds('emergency')), outcome: 'executive-committee' }] : []),
    ...(alone ? [{ id: 'small-and-planned', condition: all(atMost('expense-cost', small), holds('in-budget')), outcome: 'treasurer' }] : []),
    ...(committee ? [{ id: 'planned', condition: either ? all(atMost('expense-cost', planned)) : all(atMost('expense-cost', planned), holds('in-budget')), outcome: 'executive-committee' }] : []),
  ]
  const examples: ChoiceExample[] = [
    ...(alone
      ? [
          answer('well-under', 'Something small, in the budget', 'treasurer', { 'expense-cost': small / 2, 'in-budget': true }),
          answer('at-the-limit', `Exactly as much as ${phrase(holder)} can approve, in the budget`, 'treasurer', { 'expense-cost': small, 'in-budget': true }),
          answer('a-little-over', 'A little more than that, in the budget', committee ? 'executive-committee' : 'members', { 'expense-cost': small + 0.01, 'in-budget': true }),
        ]
      : []),
    ...(committee
      ? [
          answer('committee-limit', `Exactly as much as the executive committee can approve${budgeted ? ', in the budget' : ''}`, 'executive-committee', { 'expense-cost': planned, 'in-budget': true }),
          answer('too-much', `A little more than that${budgeted ? ', in the budget' : ''}`, 'members', { 'expense-cost': planned + 0.01, 'in-budget': true }),
        ]
      : []),
    answer('not-planned', 'Something small that nobody planned for', either ? 'executive-committee' : 'members', { 'expense-cost': Math.min(30, (small || planned) / 2), 'in-budget': false }),
    ...(routine ? [answer('the-water-bill', 'The water bill, bigger than any limit', 'treasurer', { 'expense-cost': Math.max(small, planned) + 100, 'in-budget': false, routine: true, ...(emergency ? { emergency: false } : {}) })] : []),
    ...(emergency ? [answer('a-burst-pipe', 'A burst pipe, bigger than any limit', 'executive-committee', { 'expense-cost': Math.max(small, planned) + 100, 'in-budget': false, emergency: true, ...(routine ? { routine: false } : {}) })] : []),
  ]
    // Where nothing turns on what it costs, or on the budget, it is not asked.
    .map((example) => ({ ...example, facts: Object.fromEntries(Object.entries({ ...kinds, ...example.facts }).filter(([id]) => (id !== 'expense-cost' || alone || committee) && (id !== 'in-budget' || budgeted))) }))
  return {
    ...described,
    kind: 'choice',
    lead: 'An expense is approved by',
    outcomes: [
      ...(alone || routine ? [{ id: 'treasurer', label: phrase(holder) }] : []),
      ...(committee || emergency ? [{ id: 'executive-committee', label: 'the executive committee' }] : []),
      { id: 'members', label: 'the members at a meeting' },
    ],
    cases,
    otherwise: 'members',
    // Nothing to ask where the answer is always the same.
    facts: cases.length > 0 ? [...(routine ? [ROUTINE] : []), ...(emergency ? [EMERGENCY] : []), ...(alone || committee ? [EXPENSE_COST] : []), ...(budgeted ? [IN_BUDGET] : [])] : [],
    examples: cases.length > 0 ? examples : [],
  }
}

const buyingSomething = (holder: string): Procedure => ({
  id: 'buying-something',
  title: 'Buying something for the group',
  purpose: 'So the right people say yes before money is spent, and nobody is left out of pocket.',
  trigger: 'A member needs to buy something for the group',
  outcome: 'It is bought, approved by the right people, and in the accounts',
  steps: [
    { id: 'ask', actor: 'The member who needs it', action: 'asks before buying: what it is, what it costs, and why', policies: [] },
    { id: 'who', actor: capitalize(phrase(holder)), action: 'checks whether it is in the budget, and who has to approve it', policies: [{ policy: 'who-approves-spending' }] },
    { id: 'approve', actor: 'Whoever has to approve it', action: `says yes or no, and tells ${phrase(holder)}`, policies: [] },
    { id: 'buy', actor: 'The member', action: 'buys it, and keeps the receipt', policies: [] },
    { id: 'pay', actor: capitalize(phrase(holder)), action: 'pays the bill, or pays the member back', policies: [] },
  ],
})

const SPENDING: Starter = asked({
  id: 'spending-money',
  stage: 'running',
  title: 'Spending money',
  description: 'Who approves spending, by how much it costs and whether it is in the budget, and how something gets bought.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'small', kind: 'number', money: true, label: 'Up to how much can the treasurer approve alone, if it is in the budget?', note: 'With 0, nobody approves anything alone.', min: 0, max: 1_000_000, value: USUAL_SPENDING.small },
    { id: 'planned', kind: 'number', money: true, label: 'And up to how much can the executive committee?', note: 'Anything above that goes to the members. With 0, everything else does.', min: 0, max: 1_000_000, value: USUAL_SPENDING.planned },
    {
      id: 'unplanned',
      kind: 'choice',
      label: 'What about something that is not in the budget?',
      options: options({ members: 'The members decide, whatever it costs', executive: 'The executive committee can approve it, up to the same amount' }),
      value: USUAL_SPENDING.unplanned,
    },
    { id: 'holder', more: true, kind: 'text', who: true, label: 'Who looks after the money?', value: USUAL_SPENDING.holder },
    { id: 'routine', more: true, kind: 'choice', label: 'Are routine, recurring bills, as water or supplies, approved by whoever looks after the money, whatever they cost?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
    { id: 'emergency', more: true, kind: 'choice', label: 'Can the executive committee approve an emergency, whatever it costs, and report it at the next meeting?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const chosen: Spending = {
      small: answers.number('small'),
      planned: answers.number('planned'),
      unplanned: answers.choice('unplanned') as Spending['unplanned'],
      holder: answers.text('holder'),
      routine: answers.choice('routine') === 'yes',
      emergency: answers.choice('emergency') === 'yes',
    }
    return { procedures: [buyingSomething(chosen.holder)], policies: [whoApprovesSpending(chosen)] }
  },
})

const PAYING_BACK: Starter = asked({
  id: 'paying-members-back',
  stage: 'running',
  title: 'Paying somebody back',
  description: 'How a member who paid for something themselves gets their money back, and by when they hand in the receipt.',
  topic: 'money',
  chapter: 'Money',
  shares: ['who-approves-spending'],
  questions: [
    {
      id: 'first',
      kind: 'choice',
      label: 'Does it have to be approved before they buy it?',
      options: options({ yes: 'Yes, by whoever approves spending', no: 'No: a receipt is enough' }),
      value: 'yes',
    },
    { id: 'receipt', kind: 'number', label: 'How long do they have to hand in the receipt?', unit: 'days', min: 1, max: 365, value: 30 },
    { id: 'paid', kind: 'number', label: 'How soon after that are they paid?', unit: 'days', min: 1, max: 90, value: 14 },
    { id: 'holder', more: true, kind: 'text', who: true, label: 'Who pays them?', value: 'the treasurer' },
  ],
  fill(answers) {
    const approved = answers.choice('first') === 'yes'
    const within = answers.number('receipt')
    const holder = phrase(answers.text('holder'))
    const parts: Part[] = [
      ...(approved
        ? [
            {
              requirement: { id: 'approved', condition: all(holds('approved-first')), reason: 'It was not approved before it was bought. Ask whoever should have approved it: they may still say yes.' },
              // Who says yes to one of that size is another policy's to say: there to go by, and not to answer it.
              facts: [answeredBy('who-approves-spending', yesNo('approved-first', 'the purchase was approved before it was made', 'the purchase was not approved before it was made'))],
              met: { 'approved-first': true },
              no: [{ id: 'bought-then-asked', title: 'Bought it first, and asked afterwards', facts: { 'approved-first': false } }],
            },
          ]
        : []),
      {
        requirement: { id: 'receipt', condition: all(holds('receipt-given')), reason: 'Hand in the receipt, or a copy of it.' },
        facts: [yesNo('receipt-given', 'the member has handed in the receipt', 'the member has not handed in the receipt')],
        met: { 'receipt-given': true },
        no: [{ id: 'lost-receipt', title: 'Lost the receipt', facts: { 'receipt-given': false } }],
      },
      {
        requirement: { id: 'in-time', condition: all(atMost('receipt-days', within)) },
        facts: [duration('receipt-days', 'the time it took to hand in the receipt', 'days')],
        met: { 'receipt-days': Math.floor(within / 2) },
        yes: [{ id: 'last-day', title: 'Handed in the receipt on the last day', facts: { 'receipt-days': within } }],
        no: [{ id: 'found-it-later', title: 'Found the receipt in a coat pocket weeks too late', facts: { 'receipt-days': within + 14 } }],
      },
    ]
    const payingBack = permission(
      {
        id: 'paying-back',
        title: 'Paying a member back',
        topic: 'money',
        purpose: 'Members often pay for things themselves and are paid back. A receipt soon after keeps the accounts right, and spares everyone an awkward conversation later.',
        subject: 'A member',
        action: 'be paid back for something they bought for the group',
      },
      parts,
      { id: 'seeds-receipt', title: 'Bought seeds, and handed in the receipt soon after' }
    )
    const steps: Step[] = [
      { id: 'hand-in', actor: 'The member who paid', action: `hands the receipt to ${holder} within ${days(within)}, with a note of what it was for`, policies: [] },
      ...(approved ? [{ id: 'who', actor: capitalize(holder), action: 'checks who had to approve it', policies: [{ policy: 'who-approves-spending' }] }] : []),
      {
        id: 'check',
        actor: capitalize(holder),
        action: approved ? 'checks that it was approved, and the receipt came in time' : 'checks that the receipt came in time',
        policies: [
          {
            policy: 'paying-back',
            otherwise: approved
              ? 'Tell the member why, kindly. If it was not approved first, it can still go to whoever should have approved it.'
              : 'Tell the member why, kindly. The members can still agree to pay it at their next meeting.',
          },
        ],
      },
      { id: 'pay', actor: capitalize(holder), action: `pays the member back within ${days(answers.number('paid'))}, and files the receipt`, policies: [] },
    ]
    return {
      procedures: [
        {
          id: 'paying-somebody-back',
          title: 'Paying somebody back',
          purpose: 'So members who spend their own money for the group get it back quickly, and the accounts stay right.',
          trigger: 'A member has paid for something for the group out of their own pocket',
          outcome: 'The member has their money back, and the receipt is in the accounts',
          steps,
        },
      ],
      policies: [...(approved ? [whoApprovesSpending(USUAL_SPENDING)] : []), payingBack],
    }
  },
})

const GIFTS: Starter = asked({
  id: 'gifts',
  stage: 'running',
  title: 'Accepting a gift',
  description: 'Who says yes to money, or to anything else somebody gives the group, and how they are thanked.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'small', kind: 'number', money: true, label: 'Up to how much can any officer accept a gift?', note: 'Above that, the executive committee decides.', min: 1, max: 1_000_000, value: 500 },
    {
      id: 'strings',
      kind: 'choice',
      label: 'Who decides on a gift that comes with conditions?',
      note: 'One that has to be spent a certain way, say, or that puts a name on something.',
      options: options({ executive: 'The executive committee', members: 'The members, at a meeting' }),
      value: 'members',
    },
    { id: 'thanks', kind: 'number', label: 'How soon is whoever gave it thanked?', unit: 'days', min: 1, max: 90, value: 14 },
    { id: 'holder', more: true, kind: 'text', who: true, label: 'Who writes it down, and says thank you?', value: 'the treasurer' },
  ],
  fill(answers) {
    const small = answers.number('small')
    const members = answers.choice('strings') === 'members'
    const holder = phrase(answers.text('holder'))
    const strings = members ? 'members' : 'executive-committee'
    const about = { 'gift-value': small / 2, 'gift-conditions': false }
    return {
      procedures: [
        {
          id: 'taking-a-gift',
          title: 'When somebody gives the group something',
          purpose: 'So the group is never bound to something it did not agree to, and whoever gave knows it arrived.',
          trigger: 'Somebody offers the group money, or anything else',
          outcome: 'It is accepted or kindly declined, written down, and they have been thanked',
          steps: [
            { id: 'ask', actor: 'Whoever it is offered to', action: 'asks what it is worth, and whether it comes with any conditions', policies: [] },
            { id: 'who', actor: 'Whoever it is offered to', action: 'finds out who can accept it, and asks them', policies: [{ policy: 'who-accepts-a-gift' }] },
            { id: 'record', actor: capitalize(holder), action: 'writes down what it was, who gave it, and anything that was promised', policies: [] },
            { id: 'thank', actor: capitalize(holder), action: `thanks them in writing within ${days(answers.number('thanks'))}`, policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'who-accepts-a-gift',
          title: 'Who accepts a gift',
          topic: 'money',
          kind: 'choice',
          purpose: 'Most gifts are simple, and a thank-you should not wait for a meeting. One that is large, or comes with conditions, can bind the group for years.',
          notes: 'The law often says what a receipt for a gift has to say, and which gifts have to be reported. Check what applies where you are.',
          lead: 'A gift is accepted by',
          outcomes: [
            { id: 'an-officer', label: 'any officer' },
            { id: 'executive-committee', label: 'the executive committee' },
            ...(members ? [{ id: 'members', label: 'the members at a meeting' }] : []),
          ],
          cases: [
            { id: 'with-conditions', condition: all(holds('gift-conditions')), outcome: strings },
            { id: 'small-gift', condition: all(atMost('gift-value', small)), outcome: 'an-officer' },
          ],
          otherwise: 'executive-committee',
          facts: [amount('gift-value', 'the value of the gift'), yesNo('gift-conditions', 'the gift comes with conditions', 'the gift comes with no conditions')],
          examples: [
            answer('box-of-tools', 'A box of old tools', 'an-officer', about),
            answer('at-the-limit', 'Exactly as much as an officer can accept', 'an-officer', { ...about, 'gift-value': small }),
            answer('large-gift', 'A little more than that', 'executive-committee', { ...about, 'gift-value': small + 0.01 }),
            answer('named-bench', 'A small gift, for a bench with a name on it', strings, { ...about, 'gift-conditions': true }),
          ],
        },
      ],
    }
  },
})

/** The lines a budget usually starts with, to change: what most small gardens take in and spend. */
const INCOME = [
  { label: 'Dues', amount: '600', reason: 'What the members pay each year.' },
  { label: 'Spring fair', amount: '300', reason: 'What it brings in.' },
]
const EXPENSES = [
  { label: 'Seeds and soil', amount: '400', category: 'Growing', 'spent-by': '', reason: 'For the shared beds.' },
  { label: 'Tools and repairs', amount: '250', category: 'Upkeep', 'spent-by': '', reason: 'Replacing what breaks.' },
  { label: 'Events', amount: '250', category: 'Events', 'spent-by': '', reason: 'The spring fair and the harvest potluck.' },
]
/** And for a group that grows nothing. */
const INCOME_ELSEWHERE = [
  { label: 'Dues', amount: '600', reason: 'What the members pay each year.' },
  { label: 'Donations', amount: '1000', reason: 'What people gave last year.' },
]
const EXPENSES_ELSEWHERE = [
  { label: 'Insurance', amount: '600', category: 'Running costs', 'spent-by': '', reason: 'What it cost last year.' },
  { label: 'Supplies', amount: '400', category: 'Programs', 'spent-by': '', reason: 'What the work itself uses up.' },
  { label: 'Events', amount: '250', category: 'Events', 'spent-by': '', reason: 'The annual meeting, and thanking everyone who helped.' },
]

/** What its answers are kept by. */
const SAID_OF_THE_BUDGET = 'example-budget'

/**
 * The budget, as a policy the members adopt for a fiscal year: each line a
 * term of it, which a committee, an officer or a task force can be given to
 * spend. See `budget.ts`.
 */
const BUDGET: Starter = asked({
  id: 'budget',
  stage: 'running',
  title: 'The budget',
  description:
    'What the group expects to take in and to spend over the year, line by line, adopted by the members or by the executive committee. A line can be given to a committee, an officer or a task force to spend, up to its amount.',
  topic: 'money',
  chapter: 'The budget',
  // Where the documents say when the fiscal year starts already, what they say stays.
  shares: ['the-fiscal-year'],
  questions: [
    { id: 'year', kind: 'number', label: 'Which fiscal year is it for?', note: 'By the year it starts in.', min: 2000, max: 2100, value: 2027 },
    {
      id: 'starts-in',
      more: true,
      kind: 'choice',
      label: 'Which month does the fiscal year start in?',
      note: 'Where the documents say so already, the budget goes by what they say.',
      options: options(Object.fromEntries(MONTHS.map((month) => [month, monthName(month)]))),
      value: 'january',
    },
    { id: 'starts-on', more: true, kind: 'number', label: 'On which day of that month?', min: 1, max: 28, value: 1 },
    {
      id: 'income',
      kind: 'rows',
      label: 'What does the group expect to take in?',
      columns: [
        { id: 'label', label: 'What' },
        { id: 'amount', label: 'How much' },
        { id: 'reason', label: 'Why' },
      ],
      value: INCOME,
      elsewhere: INCOME_ELSEWHERE,
      most: 10,
    },
    {
      id: 'expenses',
      kind: 'rows',
      label: 'What does it expect to spend?',
      note: 'Name a committee, an officer or a task force under “Who spends it” to give them that line, up to its amount. A committee’s head approves what it spends.',
      columns: [
        { id: 'label', label: 'What for' },
        { id: 'amount', label: 'How much' },
        { id: 'category', label: 'Kind of expense' },
        { id: 'spent-by', label: 'Who spends it', who: true },
        { id: 'reason', label: 'Why' },
      ],
      value: EXPENSES,
      elsewhere: EXPENSES_ELSEWHERE,
      // With the income, as many terms as a policy has.
      most: 30,
    },
    {
      id: 'adopted-by',
      more: true,
      quiet: true,
      kind: 'choice',
      label: 'Who adopts it?',
      note: 'Whoever adopts it also approves every change to it later, but for what a committee does with the lines it was given.',
      options: options({
        members: ['The members, at a meeting', 'Usual where the members run the group.'],
        executive: ['The executive committee', 'Usual where the members choose who governs, and leave the money to them.'],
      }),
      value: 'members',
    },
    { id: 'holder', more: true, kind: 'text', who: true, label: 'Who drafts it?', value: 'the treasurer' },
  ],
  // What is offered first is when their year starts by what there is: a budget of theirs, or an organization whose fiscal year they are bound to.
  reads(handbook): Said {
    const year = fiscalYearIn(handbook) ?? (saidFor(handbook, SAID_OF_THE_BUDGET) ? undefined : fiscalYearOf(handbook))
    return year ? { 'starts-in': year.month, 'starts-on': String(Math.min(year.day, 28)) } : {}
  },
  fill(answers, handbook) {
    const theirsToAdopt = answers.choice('adopted-by') === 'members'
    const holder = capitalize(phrase(answers.text('holder')))
    // The fiscal year as a policy says it starts, or else as asked; and the budget's, which starts there.
    const said = fiscalYearIn(handbook)
    const theirs = standardsIn(handbook).get(FISCAL_YEAR)
    const fiscal = said ?? { month: answers.choice('starts-in') as Month, day: answers.number('starts-on') }
    const year = answers.number('year')
    const starts = `${year}-${String(MONTHS.indexOf(fiscal.month) + 1).padStart(2, '0')}-${String(fiscal.day).padStart(2, '0')}`
    const title = fiscal.month === 'january' && fiscal.day === 1 ? `The budget for ${year}` : `The budget for ${year}–${String((year + 1) % 100).padStart(2, '0')}`
    // The budget before, kept while it is in effect, until this one's year begins: the one before that goes.
    const before = handbook.policies['the-budget']
    const kept = before && before.terms?.find((term) => term.type === 'fiscal-year')?.value !== starts ? [{ ...before, id: 'the-previous-budget' }] : []
    const taken: Id[] = ['fiscal-year']
    const lineOf = (flow: 'income' | 'expense', row: Record<string, string>): Term[] => {
      const amount = readNumber(row.amount ?? '')
      if (amount === undefined || amount < 0) return []
      const id = idFrom(row.label, taken, 'line')
      taken.push(id)
      return [
        {
          id,
          label: row.label,
          type: 'budget-line',
          value: amount,
          flow,
          ...(row.category ? { category: row.category } : {}),
          ...(row['spent-by'] ? { spentBy: phrase(row['spent-by']) } : {}),
          ...(row.reason ? { reason: row.reason } : {}),
        },
      ]
    }
    const income = answers.rows('income').flatMap((row) => lineOf('income', row))
    const expenses = answers.rows('expenses').flatMap((row) => lineOf('expense', row))
    const listed = (lines: Term[]) => lines.map(({ id }) => `- {${id}}`).join('\n')
    return {
      adoptedBy: theirsToAdopt ? 'membership' : undefined,
      procedures: [
        {
          id: 'drafting-the-budget',
          title: 'Drafting the budget',
          purpose: `So ${theirsToAdopt ? 'the members adopt' : 'the executive committee adopts'} a budget before the year begins, made with the people who will spend it.`,
          trigger: 'The fiscal year is two months from its end',
          outcome: `${theirsToAdopt ? 'The members have' : 'The executive committee has'} adopted a budget for the coming year, and everyone given a line knows what it is`,
          steps: [
            { id: 'ask', actor: holder, action: 'asks each committee what it expects to take in and to spend over the coming year, and why', policies: [] },
            { id: 'draft', actor: holder, action: 'drafts the budget from what they say, with this year’s figures beside it', policies: [] },
            { id: 'send', actor: holder, action: `sends the draft to ${theirsToAdopt ? 'every member' : 'everyone on the executive committee'} with the notice of the meeting that will adopt it`, policies: [] },
            theirsToAdopt
              ? { id: 'adopt', actor: 'The members', action: 'adopt it at a meeting before the year begins, changing any line they choose to', policies: [] }
              : { id: 'adopt', actor: 'The executive committee', action: 'adopts it at a meeting before the year begins, changing any line it chooses to', policies: [] },
            { id: 'tell', actor: holder, action: 'tells each committee, officer and task force given a line what it has to spend', policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'the-budget',
          title,
          topic: 'money',
          kind: 'statement',
          purpose: 'So everyone knows what the group expects to take in and to spend over the year, and who may spend each part of it.',
          text: [
            `${theirsToAdopt ? 'The members adopt' : 'The executive committee adopts'} this budget for the fiscal year {fiscal-year}.`,
            ...(income.length > 0 ? [`It expects to take in:\n${listed(income)}`] : []),
            ...(expenses.length > 0 ? [`It expects to spend:\n${listed(expenses)}`] : []),
            `A line given to somebody is theirs to spend, up to its amount. What a committee spends from one is approved by its head, or as a rule of its own says. A task force’s line goes back to ${theirsToAdopt ? 'the members' : 'the executive committee'} when it has reported. Anything else is spent as the policy on spending says.`,
          ].join('\n\n'),
          terms: [{ id: 'fiscal-year', label: 'The fiscal year it is for', type: 'fiscal-year', value: starts }, ...income, ...expenses],
        },
        ...kept,
        // Where nothing else says when the fiscal year starts.
        ...(theirs && theirs.id !== 'the-fiscal-year'
          ? []
          : [
              {
                id: 'the-fiscal-year',
                title: 'The fiscal year',
                topic: 'money' as const,
                kind: 'statement' as const,
                purpose: 'So every budget, account and report covers the same year.',
                text: 'The fiscal year starts on {starts-in} {starts-on}, and ends the day before, a year later.',
                terms: [
                  oneOf('starts-in', 'The month it starts in', fiscal.month, Object.fromEntries(MONTHS.map((month) => [month, monthName(month)])) as Record<Month, string>),
                  numberOf('starts-on', 'The day of the month it starts on', fiscal.day),
                ],
              },
            ]),
      ],
    }
  },
})

export const MONEY_STARTERS: readonly Starter[] = [SPENDING, BUDGET, PAYING_BACK, GIFTS]
