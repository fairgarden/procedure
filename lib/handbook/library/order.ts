import type { Fact, PermissionPolicy, Requirement, StatementPolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { VOTES_AGAINST, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from './facts.ts'
import { either, oneOf, words } from './terms.ts'
import { all, any, holds, moreThanFact, no, share, yes, yesNo } from './helpers.ts'

/**
 * The rules meetings go by where a group's own say nothing, and the vote it
 * takes to go back on something: as Robert's Rules of Order Newly Revised
 * (12th edition) has them, in words of our own.
 */

export const MEMBERS_TOLD = yesNo(
  'members-told',
  'every member was told beforehand that this would be proposed',
  'not every member was told beforehand that this would be proposed'
)

const TWO_THIRDS_OF_CAST = share('votes-for', 'at-least', 2, 3, 'votes-cast')
const MOST_OF_ALL = share('votes-for', 'more-than', 1, 2, 'voting-members')

/** What going back on a decision is decided by: more than a first decision takes, unless everybody could see it coming. */
export const GOING_BACK: { facts: Fact[]; requirements: Requirement[] } = {
  facts: [MEMBERS_TOLD, VOTING_MEMBERS, VOTES_FOR, VOTES_AGAINST, VOTES_CAST],
  requirements: [
    { id: 'majority', condition: all(moreThanFact('votes-for', 'votes-against')), reason: 'There are not more votes for it than against it.' },
    {
      id: 'told',
      condition: all(holds('members-told')),
      unless: any(TWO_THIRDS_OF_CAST, MOST_OF_ALL),
      reason:
        'Not every member knew this was coming. Tell them, and decide it at the next meeting; or it takes two-thirds of the votes, or the votes of more than 50% of all the members.',
    },
  ],
}

export const CHANGING_A_DECISION: PermissionPolicy = {
  id: 'changing-a-decision',
  title: 'Changing a decision already made',
  topic: 'voting',
  kind: 'permission',
  purpose:
    'What the members decided should not be undone because a different few came to the next meeting. Going back on it takes telling everyone first, or more of the members behind it than a first decision needs.',
  notes: 'What has been done and cannot be undone stays done.',
  subject: 'The members',
  action: 'change or undo something they decided at an earlier meeting',
  ...GOING_BACK,
  examples: [
    yes('told-and-close', 'Everyone was told, and it is five votes to four', { 'members-told': true, 'voting-members': 14, 'votes-for': 5, 'votes-against': 4, 'votes-cast': 9 }),
    yes('untold-two-thirds', 'Nobody was told, and it is six votes to three', { 'members-told': false, 'voting-members': 14, 'votes-for': 6, 'votes-against': 3, 'votes-cast': 9 }),
    yes('untold-most-of-all', 'Nobody was told, and eight of all 14 members vote for it', { 'members-told': false, 'voting-members': 14, 'votes-for': 8, 'votes-against': 5, 'votes-cast': 13 }),
    no('untold-and-close', 'Nobody was told, and it is five votes to four', 'told', { 'members-told': false, 'voting-members': 14, 'votes-for': 5, 'votes-against': 4, 'votes-cast': 9 }),
    no('told-and-tied', 'Everyone was told, and it is a tie', 'majority', { 'members-told': true, 'voting-members': 14, 'votes-for': 4, 'votes-against': 4, 'votes-cast': 8 }),
  ],
}

/** Whether `small` bodies go by the simpler rules. */
export const rulesOfOrder = ({ roberts, small, runBy = 'whoever runs the meeting' }: { roberts: boolean; small: boolean; runBy?: string }): StatementPolicy => ({
  id: 'rules-of-order',
  title: 'The rules our meetings go by',
  topic: 'meetings',
  kind: 'statement',
  purpose: 'So that when nobody is sure how something is done at a meeting, there is an answer that was there before the question.',
  notes: roberts
    ? 'The book is published by PublicAffairs, and whoever runs the meetings should have the current edition. Where the law says how a group like this meets or votes, the law comes first.'
    : 'Where the law says how a group like this meets or votes, the law comes first.',
  text: '{book} {small} When there is a doubt about what the rules mean, {run-by} says, and any two members can ask the meeting to decide instead.',
  terms: [
    oneOf('book', 'The book our meetings go by', roberts ? 'roberts-rules' : 'none', {
      'roberts-rules':
        'Where the law, these bylaws, and the rules of order the members have made for themselves do not say how something is done, our meetings go by the current edition of Robert’s Rules of Order Newly Revised.',
      none: 'Our meetings go by the law, these bylaws, and the rules of order the members make for themselves. Where none of those says how something is done, the members decide at the meeting.',
    }),
    either(
      'small',
      'Whether the board and the committees go by its simpler rules for small boards',
      small,
      'The board, the executive committee and the committees go by its simpler rules for small boards, while they have about a dozen people or fewer.'
    ),
    words('run-by', 'Who says what the rules mean', runBy),
  ],
})

export const MAKING_A_RULE_OF_ORDER: PermissionPolicy = {
  id: 'making-a-rule-of-order',
  title: 'Making a rule of order of our own',
  topic: 'meetings',
  kind: 'permission',
  purpose:
    'A rule about how meetings run decides who gets to speak, and for how long. It should not change on the night to suit whoever came, so it takes notice and most of those there, or most of everyone.',
  notes: 'A rule of order goes in the policies and procedures. It counts over the book the meetings go by, and never over these bylaws.',
  subject: 'The members',
  action: 'make or change a rule of order of their own',
  facts: [MEMBERS_TOLD, VOTING_MEMBERS, VOTES_FOR, VOTES_CAST],
  requirements: [
    {
      id: 'two-thirds',
      condition: all(TWO_THIRDS_OF_CAST),
      unless: all(MOST_OF_ALL),
      reason: 'It takes two-thirds of the votes, or the votes of more than 50% of all the members.',
    },
    {
      id: 'told',
      condition: all(holds('members-told')),
      unless: all(MOST_OF_ALL),
      reason: 'Not every member knew this was coming. Tell them, and decide it at the next meeting.',
    },
  ],
  examples: [
    yes('told-two-thirds', 'Everyone was told, and it is six votes to three', { 'members-told': true, 'voting-members': 14, 'votes-for': 6, 'votes-cast': 9 }),
    yes('most-of-all', 'Nobody was told, but eight of all 14 members vote for it', { 'members-told': false, 'voting-members': 14, 'votes-for': 8, 'votes-cast': 13 }),
    no('told-and-close', 'Everyone was told, and it is five votes to four', 'two-thirds', { 'members-told': true, 'voting-members': 14, 'votes-for': 5, 'votes-cast': 9 }),
    no('on-the-night', 'Thought of on the night, and it is six votes to three', 'told', { 'members-told': false, 'voting-members': 14, 'votes-for': 6, 'votes-cast': 9 }),
  ],
}

export const CHANGING_A_DECISION_STARTER: Starter = {
  id: 'undoing-a-decision',
  stage: 'meeting',
  title: 'Changing a decision already made',
  description: 'What it takes to undo or change what an earlier meeting decided: telling every member first, or more votes than the first time, as Robert’s Rules has it.',
  topic: 'voting',
  procedures: [],
  policies: [CHANGING_A_DECISION],
  bylaws: { article: 'Meetings', sections: [{ id: 'changing-a-decision', title: 'Changing a decision already made', policy: 'changing-a-decision' }] },
}

export const RULES_OF_ORDER_STARTER: Starter = {
  id: 'parliamentary-authority',
  stage: 'bylaws',
  title: 'Going by Robert’s Rules',
  description: 'Robert’s Rules of Order Newly Revised for whatever the bylaws do not say about meetings, and what it takes for the members to make a rule of their own instead.',
  topic: 'meetings',
  procedures: [],
  policies: [rulesOfOrder({ roberts: true, small: true }), MAKING_A_RULE_OF_ORDER],
  bylaws: {
    article: 'Rules of order',
    sections: [
      { id: 'rules-of-order', title: 'The rules our meetings go by', policy: 'rules-of-order' },
      { id: 'making-a-rule-of-order', title: 'Making a rule of order of our own', policy: 'making-a-rule-of-order' },
    ],
  },
}
