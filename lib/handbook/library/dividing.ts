import type { PermissionPolicy, Procedure, StatementPolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { VOTES_CAST, VOTES_FOR } from './facts.ts'
import { numberOf, oneOf, sum } from './terms.ts'
import { all, atLeast, count, duration, no, share, yes } from './helpers.ts'

/**
 * Dividing: where companies merge to grow, a group like this one divides,
 * so people keep knowing each other. And passing a good rule back up.
 */

export const dividing = ({ by, often, total }: { by: 'place' | 'interest'; often: 'yearly' | 'every-two-years'; total: number }): StatementPolicy => ({
  id: 'dividing-into-local-groups',
  title: 'Dividing into local groups',
  topic: 'membership',
  kind: 'statement',
  purpose:
    'A group works best when people know each other. Where companies merge to grow, a group like this one divides: when enough members share a place, they form a local group of their own, and stay part of the whole.',
  notes: 'Whether a local group is a legal body of its own, and what that takes, depends on where you are: check what applies there.',
  text: '{by} {often}, once the group has {total} or more, the members are asked whether any part of it is ready to. The officers of the whole group stay officers of the whole group. The members of a new group elect their own officers, under these bylaws. They stay members of the whole group, and can still come to its meetings.',
  terms: [
    oneOf('by', 'How the group divides', by, {
      place: 'The group divides by place: members who live or meet near each other can form a local group of their own.',
      interest: 'The group divides by interest: members who share a purpose within the group’s can form a group of their own.',
    }),
    oneOf('often', 'How often the members are asked', often, { yearly: 'Once a year', 'every-two-years': 'Every two years' }),
    numberOf('total', 'How large the group is before they are', total, 'active members'),
  ],
})
export const DIVIDING_INTO_LOCAL_GROUPS = dividing({ by: 'place', often: 'yearly', total: 50 })

export const FORMING_A_LOCAL_GROUP: PermissionPolicy = {
  id: 'forming-a-local-group',
  title: 'Forming a local group',
  topic: 'membership',
  kind: 'permission',
  purpose:
    'It makes sense to divide once the group is big enough to stay strong without the part that goes, and that part is big enough to run itself: about 50 active members, 30 of whom share a place.',
  subject: 'Members who share a place',
  action: 'form a local group of their own',
  facts: [
    count('local-members', 'the number of active members who share the place'),
    count('active-members', 'the number of active members in the whole group'),
    VOTES_FOR,
    VOTES_CAST,
  ],
  requirements: [
    { id: 'enough-locally', condition: all(atLeast('local-members', 30)) },
    { id: 'big-enough', condition: all(atLeast('active-members', 50)) },
    { id: 'two-thirds', condition: all(share('votes-for', 'at-least', 2, 3, 'votes-cast')) },
  ],
  examples: [
    yes('north-side', 'Thirty of 52 members garden on the north side, and the members agree, 20 votes to 4', {
      'local-members': 30,
      'active-members': 52,
      'votes-for': 20,
      'votes-cast': 24,
    }),
    no('twenty-nearby', 'Only 20 members share the place', 'enough-locally', { 'local-members': 20, 'active-members': 52, 'votes-for': 20, 'votes-cast': 24 }),
    no('forty-in-all', 'Thirty of 40 members share the place', 'big-enough', { 'local-members': 30, 'active-members': 40, 'votes-for': 20, 'votes-cast': 24 }),
    no('split-meeting', 'The members are split, 13 votes to 11', 'two-thirds', { 'local-members': 30, 'active-members': 52, 'votes-for': 13, 'votes-cast': 24 }),
  ],
}

export const ASKING_WHETHER_TO_DIVIDE: Procedure = {
  id: 'asking-whether-to-divide',
  title: 'Asking whether to divide',
  purpose: 'So the question is asked every year, before the group grows too big for people to know each other.',
  trigger: 'Once a year, at the January meeting',
  outcome: 'The group stays whole, or a local group forms, and everyone knows which',
  steps: [
    {
      id: 'count',
      actor: 'The secretary',
      action: 'counts the active members, and how many share each place, before the January meeting',
      policies: [],
    },
    { id: 'ask', actor: 'The president', action: 'asks the January meeting whether any part of the group is ready to form a local group', policies: [] },
    {
      id: 'decide',
      actor: 'The members',
      action: 'decide whether the local group forms',
      policies: [{ policy: 'forming-a-local-group', otherwise: 'The group stays as it is. Ask again next year.' }],
    },
    { id: 'officers', actor: 'The members of the new local group', action: 'elect their officers at their first meeting, under these bylaws', policies: [] },
    { id: 'list', actor: 'The secretary of the whole group', action: 'keeps a list of the local groups and their officers', policies: [] },
  ],
}

export const SENDING_A_RULE_UP: PermissionPolicy = {
  id: 'sending-a-rule-up',
  title: 'Passing a rule up',
  topic: 'amendments',
  kind: 'permission',
  purpose:
    'A rule that works well in one local group may be good for all of them. Sending it up lets the whole group adopt it, change it or decline it, so good ideas spread without anyone imposing them.',
  subject: 'A local group',
  action: 'send one of its rules to the whole group',
  facts: [duration('months-in-use', 'the time the rule has been in use in the local group', 'months'), VOTES_FOR, VOTES_CAST],
  requirements: [
    { id: 'tried', condition: all(atLeast('months-in-use', 3)), reason: 'Try the rule locally for a while first, so you can say how it worked.' },
    { id: 'majority', condition: all(share('votes-for', 'more-than', 1, 2, 'votes-cast')) },
  ],
  examples: [
    yes('a-year-in', 'A watering rule in use for a year, agreed 15 votes to 4', { 'months-in-use': 12, 'votes-for': 15, 'votes-cast': 19 }),
    no('last-month', 'A rule made last month', 'tried', { 'months-in-use': 1, 'votes-for': 15, 'votes-cast': 19 }),
    no('ten-to-ten', 'Ten votes to ten', 'majority', { 'months-in-use': 6, 'votes-for': 10, 'votes-cast': 20 }),
  ],
}

export const DUES_AT_EACH_LEVEL: StatementPolicy = {
  id: 'dues-at-each-level',
  title: 'Dues at each level',
  topic: 'money',
  kind: 'statement',
  purpose: 'So every level has what it needs to do its work, and members pay in one place.',
  text: 'Once there are local groups, dues are set at each level. For each member they are {city} a year for the city group, {state} for the state group and {global} for the global group. Members pay all of it to their city group, whose treasurer passes on what is owed to the groups above it.',
  terms: [sum('city', 'What the city group is paid for each member', 100), sum('state', 'What the state group is', 75), sum('global', 'What the global group is', 50)],
}

export const PASSING_A_RULE_UP: Procedure = {
  id: 'passing-a-rule-up',
  title: 'Passing a rule up to the whole group',
  purpose: 'So a rule that works well in one local group can be offered to all of them.',
  trigger: 'A rule works well in a local group, and its members think the others could use it',
  outcome: 'The whole group has adopted it, changed it or declined it, and every local group knows which',
  steps: [
    { id: 'propose', actor: 'A member of the local group', action: 'proposes sending the rule up, with a few lines on how it has worked', policies: [] },
    {
      id: 'decide',
      actor: 'The members of the local group',
      action: 'decide at a meeting whether to send it',
      policies: [{ policy: 'sending-a-rule-up', otherwise: 'It stays a local rule. It can be sent later.' }],
    },
    { id: 'send', actor: 'The secretary of the local group', action: 'sends it to the secretary of the whole group', policies: [] },
    {
      id: 'respond',
      actor: 'The members of the whole group',
      action: 'adopt it, change it or decline it at their next members’ meeting, and say why',
      policies: [],
    },
    { id: 'tell', actor: 'The secretary of the whole group', action: 'tells every local group what was decided', policies: [] },
  ],
}

export const DIVIDING_STARTERS: Starter[] = [
  {
    id: 'dividing',
    stage: 'dividing',
    title: 'Dividing',
    description:
      'Where companies merge, a group like this one divides. When about 30 of some 50 active members share a place, they can form a local group of their own and stay members of the whole.',
    topic: 'membership',
    chapter: 'Local groups',
    procedures: [ASKING_WHETHER_TO_DIVIDE],
    policies: [DIVIDING_INTO_LOCAL_GROUPS, FORMING_A_LOCAL_GROUP],
    bylaws: {
      article: 'Dividing or ending the group',
      sections: [
        { id: 'dividing-into-local-groups', title: 'Dividing into local groups', policy: 'dividing-into-local-groups' },
        { id: 'forming-a-local-group', title: 'Forming a local group', policy: 'forming-a-local-group' },
      ],
    },
  },
  {
    id: 'rules-and-dues-across-levels',
    stage: 'dividing',
    title: 'Passing a rule up',
    description:
      'A local group can send a rule that works for it to the whole group, which adopts, changes or declines it. And the dues each level asks for.',
    topic: 'amendments',
    chapter: 'Local groups',
    procedures: [PASSING_A_RULE_UP],
    policies: [SENDING_A_RULE_UP, DUES_AT_EACH_LEVEL],
    bylaws: { article: 'Dividing or ending the group', sections: [{ id: 'sending-a-rule-up', title: 'Passing a rule up', policy: 'sending-a-rule-up' }] },
  },
]
