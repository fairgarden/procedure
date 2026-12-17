import { capitalize, days, options, permission, phrase, type Part } from '../basics/write.ts'
import type { Case, ChoiceExample, ChoicePolicy, Procedure, Step } from '../model.ts'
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

const IN_BUDGET = yesNo('in_budget', "the expense is in this year's budget", "the expense is not in this year's budget")

export interface Spending {
  /** Up to this much, in the budget, whoever looks after the money says yes alone. */
  small: number
  /** And up to this much, the executive committee. */
  planned: number
  /** Whether the executive committee can also agree to something that is not in the budget. */
  unplanned: 'members' | 'executive'
  holder: string
}

const USUAL_SPENDING: Spending = { small: 250, planned: 1000, unplanned: 'members', holder: 'the treasurer' }

export const whoApprovesSpending = ({ small, planned, unplanned, holder }: Spending): ChoicePolicy => {
  const described = {
    id: 'who_approves_spending',
    title: 'Who approves spending',
    topic: 'money' as const,
    purpose:
      'Small, planned costs should not wait for a meeting, and big or unplanned ones should be seen by more people. The budget, which the members agree each year, is what makes a cost planned.',
  }
  const alone = small > 0
  const committee = planned > small

  const either = committee && unplanned === 'executive'
  const cases: Case[] = [
    ...(alone ? [{ id: 'small_and_planned', condition: all(atMost('expense_cost', small), holds('in_budget')), outcome: 'treasurer' }] : []),
    ...(committee ? [{ id: 'planned', condition: either ? all(atMost('expense_cost', planned)) : all(atMost('expense_cost', planned), holds('in_budget')), outcome: 'executive_committee' }] : []),
  ]
  const examples: ChoiceExample[] = [
    ...(alone
      ? [
          answer('well_under', 'Something small, in the budget', 'treasurer', { expense_cost: small / 2, in_budget: true }),
          answer('at_the_limit', `Exactly as much as ${phrase(holder)} can approve, in the budget`, 'treasurer', { expense_cost: small, in_budget: true }),
          answer('a_little_over', 'A little more than that, in the budget', committee ? 'executive_committee' : 'members', { expense_cost: small + 0.01, in_budget: true }),
        ]
      : []),
    ...(committee
      ? [
          answer('committee_limit', 'Exactly as much as the executive committee can approve, in the budget', 'executive_committee', { expense_cost: planned, in_budget: true }),
          answer('too_much', 'A little more than that, in the budget', 'members', { expense_cost: planned + 0.01, in_budget: true }),
        ]
      : []),
    answer('not_planned', 'Something small that nobody planned for', either ? 'executive_committee' : 'members', { expense_cost: Math.min(30, (small || planned) / 2), in_budget: false }),
  ]
  return {
    ...described,
    kind: 'choice',
    lead: 'An expense is approved by',
    outcomes: [
      ...(alone ? [{ id: 'treasurer', label: phrase(holder) }] : []),
      ...(committee ? [{ id: 'executive_committee', label: 'the executive committee' }] : []),
      { id: 'members', label: 'the members at a meeting' },
    ],
    cases,
    otherwise: 'members',
    // Nothing to ask where the answer is always the same.
    facts: cases.length > 0 ? [EXPENSE_COST, IN_BUDGET] : [],
    examples: cases.length > 0 ? examples : [],
  }
}

const buyingSomething = (holder: string): Procedure => ({
  id: 'buying_something',
  title: 'Buying something for the group',
  purpose: 'So the right people say yes before money is spent, and nobody is left out of pocket.',
  trigger: 'A member needs to buy something for the group',
  outcome: 'It is bought, approved by the right people, and in the accounts',
  steps: [
    { id: 'ask', actor: 'The member who needs it', action: 'asks before buying: what it is, what it costs, and why', policies: [] },
    { id: 'who', actor: capitalize(phrase(holder)), action: 'checks whether it is in the budget, and who has to approve it', policies: [{ policy: 'who_approves_spending' }] },
    { id: 'approve', actor: 'Whoever has to approve it', action: `says yes or no, and tells ${phrase(holder)}`, policies: [] },
    { id: 'buy', actor: 'The member', action: 'buys it, and keeps the receipt', policies: [] },
    { id: 'pay', actor: capitalize(phrase(holder)), action: 'pays the bill, or pays the member back', policies: [] },
  ],
})

const SPENDING: Starter = asked({
  id: 'spending_money',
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
    { id: 'holder', more: true, kind: 'text', label: 'Who looks after the money?', value: USUAL_SPENDING.holder },
  ],
  fill(answers) {
    const chosen: Spending = {
      small: answers.number('small'),
      planned: answers.number('planned'),
      unplanned: answers.choice('unplanned') as Spending['unplanned'],
      holder: answers.text('holder'),
    }
    return { procedures: [buyingSomething(chosen.holder)], policies: [whoApprovesSpending(chosen)] }
  },
})

const PAYING_BACK: Starter = asked({
  id: 'paying_members_back',
  stage: 'running',
  title: 'Paying somebody back',
  description: 'How a member who paid for something themselves gets their money back, and by when they hand in the receipt.',
  topic: 'money',
  chapter: 'Money',
  shares: ['who_approves_spending'],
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
    { id: 'holder', more: true, kind: 'text', label: 'Who pays them?', value: 'the treasurer' },
  ],
  fill(answers) {
    const approved = answers.choice('first') === 'yes'
    const within = answers.number('receipt')
    const holder = phrase(answers.text('holder'))
    const parts: Part[] = [
      ...(approved
        ? [
            {
              requirement: { id: 'approved', condition: all(holds('approved_first')), reason: 'It was not approved before it was bought. Ask whoever should have approved it: they may still say yes.' },
              // Who says yes to one of that size is another policy's to say: there to go by, and not to answer it.
              facts: [answeredBy('who_approves_spending', yesNo('approved_first', 'the purchase was approved before it was made', 'the purchase was not approved before it was made'))],
              met: { approved_first: true },
              no: [{ id: 'bought_then_asked', title: 'Bought it first, and asked afterwards', facts: { approved_first: false } }],
            },
          ]
        : []),
      {
        requirement: { id: 'receipt', condition: all(holds('receipt_given')), reason: 'Hand in the receipt, or a copy of it.' },
        facts: [yesNo('receipt_given', 'the member has handed in the receipt', 'the member has not handed in the receipt')],
        met: { receipt_given: true },
        no: [{ id: 'lost_receipt', title: 'Lost the receipt', facts: { receipt_given: false } }],
      },
      {
        requirement: { id: 'in_time', condition: all(atMost('receipt_days', within)) },
        facts: [duration('receipt_days', 'the time it took to hand in the receipt', 'days')],
        met: { receipt_days: Math.floor(within / 2) },
        yes: [{ id: 'last_day', title: 'Handed in the receipt on the last day', facts: { receipt_days: within } }],
        no: [{ id: 'found_it_later', title: 'Found the receipt in a coat pocket weeks too late', facts: { receipt_days: within + 14 } }],
      },
    ]
    const payingBack = permission(
      {
        id: 'paying_back',
        title: 'Paying a member back',
        topic: 'money',
        purpose: 'Members often pay for things themselves and are paid back. A receipt soon after keeps the accounts right, and spares everyone an awkward conversation later.',
        subject: 'A member',
        action: 'be paid back for something they bought for the group',
      },
      parts,
      { id: 'seeds_receipt', title: 'Bought seeds, and handed in the receipt soon after' }
    )
    const steps: Step[] = [
      { id: 'hand_in', actor: 'The member who paid', action: `hands the receipt to ${holder} within ${days(within)}, with a note of what it was for`, policies: [] },
      ...(approved ? [{ id: 'who', actor: capitalize(holder), action: 'checks who had to approve it', policies: [{ policy: 'who_approves_spending' }] }] : []),
      {
        id: 'check',
        actor: capitalize(holder),
        action: approved ? 'checks that it was approved, and the receipt came in time' : 'checks that the receipt came in time',
        policies: [
          {
            policy: 'paying_back',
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
          id: 'paying_somebody_back',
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
    { id: 'holder', more: true, kind: 'text', label: 'Who writes it down, and says thank you?', value: 'the treasurer' },
  ],
  fill(answers) {
    const small = answers.number('small')
    const members = answers.choice('strings') === 'members'
    const holder = phrase(answers.text('holder'))
    const strings = members ? 'members' : 'executive_committee'
    const about = { gift_value: small / 2, gift_conditions: false }
    return {
      procedures: [
        {
          id: 'taking_a_gift',
          title: 'When somebody gives the group something',
          purpose: 'So the group is never bound to something it did not agree to, and whoever gave knows it arrived.',
          trigger: 'Somebody offers the group money, or anything else',
          outcome: 'It is accepted or kindly declined, written down, and they have been thanked',
          steps: [
            { id: 'ask', actor: 'Whoever it is offered to', action: 'asks what it is worth, and whether it comes with any conditions', policies: [] },
            { id: 'who', actor: 'Whoever it is offered to', action: 'finds out who can accept it, and asks them', policies: [{ policy: 'who_accepts_a_gift' }] },
            { id: 'record', actor: capitalize(holder), action: 'writes down what it was, who gave it, and anything that was promised', policies: [] },
            { id: 'thank', actor: capitalize(holder), action: `thanks them in writing within ${days(answers.number('thanks'))}`, policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'who_accepts_a_gift',
          title: 'Who accepts a gift',
          topic: 'money',
          kind: 'choice',
          purpose: 'Most gifts are simple, and a thank-you should not wait for a meeting. One that is large, or comes with conditions, can bind the group for years.',
          notes: 'The law often says what a receipt for a gift has to say, and which gifts have to be reported. Check what applies where you are.',
          lead: 'A gift is accepted by',
          outcomes: [
            { id: 'an_officer', label: 'any officer' },
            { id: 'executive_committee', label: 'the executive committee' },
            ...(members ? [{ id: 'members', label: 'the members at a meeting' }] : []),
          ],
          cases: [
            { id: 'with_conditions', condition: all(holds('gift_conditions')), outcome: strings },
            { id: 'small_gift', condition: all(atMost('gift_value', small)), outcome: 'an_officer' },
          ],
          otherwise: 'executive_committee',
          facts: [amount('gift_value', 'what the gift is worth'), yesNo('gift_conditions', 'the gift comes with conditions', 'the gift comes with no conditions')],
          examples: [
            answer('box_of_tools', 'A box of old tools', 'an_officer', about),
            answer('at_the_limit', 'Exactly as much as an officer can accept', 'an_officer', { ...about, gift_value: small }),
            answer('large_gift', 'A little more than that', 'executive_committee', { ...about, gift_value: small + 0.01 }),
            answer('named_bench', 'A small gift, for a bench with a name on it', strings, { ...about, gift_conditions: true }),
          ],
        },
      ],
    }
  },
})

export const MONEY_STARTERS: readonly Starter[] = [SPENDING, PAYING_BACK, GIFTS]
