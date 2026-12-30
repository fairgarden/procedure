import type { Basic } from '../basics.ts'
import type { BylawsChanges, Said } from '../model.ts'
import { changingTheBylaws } from '../library/bylaws.ts'
import { dividing, FORMING_A_LOCAL_GROUP } from '../library/dividing.ts'
import { VOTES_CAST, VOTES_FOR } from '../library/facts.ts'
import { MAKING_A_RULE_OF_ORDER, rulesOfOrder } from '../library/order.ts'
import { all, atLeast, count, holds, share, yesNo } from '../library/helpers.ts'
import { oneOf } from '../library/terms.ts'
import { agreementAsked, agreementIn, organizationIn, whichOrganization } from './directors.ts'
import { agreedBy, saidAtMeeting } from '../amending.ts'
import { capitalize, phrase, SHARES, enough, factIn, options, permission, shareTest, type Part, type ShareName } from './write.ts'

/**
 * The basics about the documents themselves, and the group's own future:
 * changing the bylaws, and dividing or ending the group.
 */

const VOTE_SHARES: Record<ShareName, BylawsChanges['votes']> = {
  majority: { numerator: 1, denominator: 2, atLeast: false },
  'two-thirds': { numerator: 2, denominator: 3, atLeast: true },
  'three-quarters': { numerator: 3, denominator: 4, atLeast: true },
}

export const CHANGING_THE_BYLAWS_BASIC: Basic = {
  id: 'changing-the-bylaws',
  title: 'Changing the bylaws',
  asks: 'What does it take to change the bylaws?',
  why: 'Bylaws that are too easy to change protect nobody; bylaws nobody can change stop being followed.',
  questions: [
    {
      id: 'notice',
      kind: 'number',
      label: 'How long before the meeting do members see a change, word for word?',
      unit: 'days',
      min: 0,
      max: 90,
      value: 14,
    },
    {
      id: 'votes',
      kind: 'choice',
      label: 'How many of the votes does a change take?',
      options: options({ majority: SHARES.majority.label, 'two-thirds': SHARES['two-thirds'].label, 'three-quarters': SHARES['three-quarters'].label }, 'two-thirds'),
      value: 'two-thirds',
    },
    {
      id: 'at-meeting',
      kind: 'choice',
      label: 'Can the words of a change still be changed at the meeting?',
      options: options({
        'as-sent': 'No, it is voted on as it was sent',
        within: ['Yes, as long as it goes no further than what was sent', 'Dues that were to go up by $10 can go up by $5 there, and not by $20.'],
      }),
      value: 'as-sent',
    },
    {
      id: 'of',
      more: true,
      kind: 'choice',
      label: 'Of whom?',
      options: options({ cast: ['Of the votes cast', 'Someone who abstains is not counted.'], present: ['Of the members present, abstaining or not', 'Someone who abstains counts as against.'] }, 'cast'),
      value: 'cast',
    },
    {
      id: 'quorum',
      more: true,
      kind: 'choice',
      label: 'How many of the members have to vote on it?',
      options: options({
        none: 'No more than any decision needs',
        third: 'At least a third (about 33%) of the members who may vote',
        half: 'At least 50% of the members who may vote',
        'two-thirds': 'At least two thirds (about 67%) of the members who may vote',
      }, 'none'),
      value: 'none',
    },
    {
      id: 'without-notice',
      more: true,
      kind: 'choice',
      label: 'Can it ever be done without that notice?',
      options: options({
        no: 'No',
        most: ['Yes, if more than 50% of all the members vote for it', 'What Robert’s Rules goes by where the bylaws do not say how they are changed.'],
      }),
      value: 'no',
    },
    { id: 'in-writing', more: true, kind: 'choice', label: 'Is a change handed in writing to the leadership, and reviewed by it, before it goes to the members?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
    ...agreementAsked('Does another organization have to agree to a change as well?'),
  ],
  build(answers) {
    const notice = answers.number('notice')
    const votes = answers.choice('votes') as ShareName
    const quorum = answers.choice('quorum')
    const consent = agreementIn(answers)
    const without = notice > 0 && answers.choice('without-notice') === 'most'
    const changes: BylawsChanges = {
      noticeDays: notice,
      votes: { ...VOTE_SHARES[votes], ...(answers.choice('of') === 'present' ? { of: 'present' as const } : {}) },
      ...(without ? { withoutNotice: { numerator: 1, denominator: 2 } } : {}),
      ...(quorum === 'third' ? { quorum: { numerator: 1, denominator: 3 } } : quorum === 'half' ? { quorum: { numerator: 1, denominator: 2 } } : quorum === 'two-thirds' ? { quorum: { numerator: 2, denominator: 3 } } : {}),
      ...(consent ? { consent } : {}),
      atMeeting: answers.choice('at-meeting') === 'within' ? 'within' : 'as-sent',
    }
    const policy = changingTheBylaws(changes)
    // Proposed in writing, and looked at first: the group's own beside the numbers, which the bylaws keep.
    if (answers.choice('in-writing') === 'yes') {
      const written = { 'proposed-in-writing': true, 'leadership-reviewed': true }
      policy.facts = [...policy.facts, yesNo('proposed-in-writing', 'it was handed in writing to the leadership', 'it was not'), yesNo('leadership-reviewed', 'the leadership reviewed it', 'it has not')]
      policy.requirements = [{ id: 'in-writing', condition: all(holds('proposed-in-writing'), holds('leadership-reviewed')), reason: 'It is handed in writing to the leadership, and reviewed by it, before it goes to the members.' }, ...policy.requirements]
      policy.examples = [
        ...policy.examples.map((example) => ({ ...example, facts: { ...written, ...example.facts } })),
        { id: 'proposed-aloud', title: 'Proposed aloud at the meeting', facts: { ...policy.examples.find(({ expect }) => expect.allow)!.facts, ...written, 'proposed-in-writing': false }, expect: { allow: false, because: ['in-writing'] } },
      ]
    }
    return {
      article: 'About these bylaws',
      sections: [{ id: 'changing-the-bylaws', title: 'Changing the bylaws', policy: 'changing-the-bylaws' }],
      policies: [policy],
      changes,
    }
  },
  // One that says nothing of it is voted on as it was sent, whatever was answered before there was this question.
  reads: (handbook): Said => (handbook.bylaws.changes.atMeeting || Object.hasOwn(handbook.policies, 'changing-the-bylaws') ? { 'at-meeting': saidAtMeeting(handbook) ?? 'as-sent' } : {}),
  policies: ['changing-the-bylaws'],
  prompts: [
    'How a change is proposed, and by whom',
    'How long members have to read it first',
    'How many of the votes it takes',
    'Whether its words can still be changed at the meeting',
    'Whether enough members have to take part',
    'That a change is decided under the rules in force, not the ones proposed',
  ],
}

export const RULES_OF_ORDER_BASIC: Basic = {
  id: 'rules-of-order',
  title: 'Rules of order',
  asks: 'Which rules do our meetings go by, where these bylaws do not say?',
  why: 'Bylaws cannot say everything about how a meeting runs. Naming a book that does settles an argument before there is one.',
  questions: [
    {
      id: 'book',
      kind: 'choice',
      label: 'Is there a book your meetings go by?',
      options: options(
        {
          roberts: ['Robert’s Rules of Order Newly Revised', 'The current edition, whichever that is. It fills in whatever your bylaws leave out, and never goes against them.'],
          none: ['No: the members decide as it comes up', 'Simpler to begin with, and harder the first time a meeting disagrees about how to decide.'],
        },
        'roberts'
      ),
      value: 'roberts',
    },
    {
      id: 'small',
      more: true,
      kind: 'choice',
      label: 'Do the board and the committees go by its simpler rules for small boards?',
      note: 'With a dozen people or so, nobody has to stand or second anything, and whoever runs the meeting can speak and vote like the rest.',
      when: { question: 'book', is: ['roberts'] },
      options: options({ yes: 'Yes, while they are small', no: 'No, the full rules' }, 'yes'),
      value: 'yes',
    },
    {
      id: 'own',
      more: true,
      kind: 'choice',
      label: 'What does it take for the members to make a rule of order of their own?',
      note: 'How long anyone may speak, for example.',
      options: options(
        {
          more: ['Two-thirds of the votes, with everyone told beforehand; or more than 50% of all the members', 'So that how a meeting runs is not changed on the night, to suit whoever came.'],
          same: 'The same as any decision',
        },
        'more'
      ),
      value: 'more',
    },
    {
      id: 'run-by',
      more: true,
      kind: 'text',
      label: 'Who has the last word at a meeting on what the rules say?',
      note: 'Any two members can ask the meeting itself to decide, if they think that person has it wrong.',
      value: 'whoever runs the meeting',
    },
  ],
  build(answers) {
    const roberts = answers.choice('book') === 'roberts'
    const more = answers.choice('own') === 'more'
    const rules = rulesOfOrder({ roberts, small: roberts && answers.choice('small') === 'yes', runBy: phrase(answers.text('run-by')) })
    return {
      article: 'Rules of order',
      sections: [
        { id: 'rules-of-order', title: rules.title, policy: 'rules-of-order' },
        ...(more ? [{ id: 'making-a-rule-of-order', title: MAKING_A_RULE_OF_ORDER.title, policy: 'making-a-rule-of-order' }] : []),
      ],
      policies: [
        rules,
        ...(more ? [MAKING_A_RULE_OF_ORDER] : []),
      ],
    }
  },
  policies: ['rules-of-order'],
  more: ['making-a-rule-of-order'],
  prompts: [
    'Which book the meetings go by, if any',
    'That the law and these bylaws come before it',
    'Whether the board and the committees go by simpler rules',
    'What it takes for the members to make a rule of their own',
    'Who says what the rules mean, and how to disagree',
  ],
}

const DIVIDES = { question: 'by', is: ['place', 'interest'] }
const INTEREST_MEMBERS = count('interest-members', 'the number of active members who share the interest')

export const ENDING_OR_DIVIDING_BASIC: Basic = {
  id: 'ending-or-dividing',
  title: 'Dividing or ending the group',
  asks: 'What happens if the group grows too big, or comes to an end?',
  why: 'Groups that never decided this split in anger, or end with nobody knowing whose the tools and the money are.',
  questions: [
    {
      id: 'by',
      kind: 'choice',
      label: 'If the group grows, how does it divide?',
      options: options({
        place: ['By place: members who live or meet near each other', 'Usual for a garden, a tool library, a tenants’ association.'],
        interest: ['By interest: members who share a purpose within the group’s', 'Usual for a group that does several different things.'],
        whole: ['It does not: it stays one group', 'Nothing is said about dividing.'],
      }),
      value: 'place',
    },
    { id: 'total', more: true, kind: 'number', label: 'How many active members does the group have before the members are asked?', when: DIVIDES, min: 10, max: 500, value: 50 },
    {
      id: 'part',
      more: true,
      kind: 'number',
      label: 'How many of them have to share a place, or an interest, to form a group of their own?',
      when: DIVIDES,
      note: 'Enough to run a group of their own, and to leave enough behind to run the rest.',
      min: 5,
      max: 500,
      value: 30,
    },
    {
      id: 'often',
      more: true,
      kind: 'choice',
      label: 'How often are the members asked?',
      when: DIVIDES,
      options: options({ yearly: 'Once a year', 'every-two-years': 'Every two years' }),
      value: 'yearly',
    },
    {
      id: 'assets',
      kind: 'choice',
      label: 'If the group ends, where does what it owns go?',
      note: 'The law often says, especially for a group that is a registered non-profit. Check what applies where you are.',
      options: options({
        nonprofit: 'To another non-profit with a purpose like its own, chosen by the members',
        'members-decide': 'Where the members decide, as the law allows, and never to the members themselves',
        named: ['To an organization you name', 'Such as the one it supports, or is a part of.'],
      }),
      value: 'nonprofit',
    },
    whichOrganization('assets-to', { question: 'assets', is: ['named'] }, 'Which organization is it left to?'),
    {
      id: 'end-votes',
      more: true,
      kind: 'choice',
      label: 'How many of the votes does it take to end the group?',
      options: options({ 'two-thirds': SHARES['two-thirds'].label, 'three-quarters': SHARES['three-quarters'].label }, 'two-thirds'),
      value: 'two-thirds',
    },
    ...agreementAsked('Does another organization have to agree before the group ends?'),
  ],
  build(answers) {
    const divides = answers.choice('by') !== 'whole'
    const heir = answers.choice('assets') === 'named' ? organizationIn(answers, 'assets-to') : undefined
    const consent = agreementIn(answers)
    const byPlace = answers.choice('by') === 'place'
    const total = answers.number('total')
    const part = answers.number('part')
    const endVotes = answers.choice('end-votes') as ShareName
    const shared = byPlace ? 'a place' : 'an interest'

    const local = byPlace ? factIn(FORMING_A_LOCAL_GROUP, 'local-members') : INTEREST_MEMBERS
    const cast = 24
    const needed = enough('two-thirds', cast)
    const parts: Part[] = [
      {
        requirement: { id: 'enough-locally', condition: all(atLeast(local.id, part)) },
        facts: [local],
        met: { [local.id]: part },
        no: [{ id: 'one-too-few', title: `${part - 1} members share ${shared}`, facts: { [local.id]: part - 1 } }],
      },
      {
        requirement: { id: 'big-enough', condition: all(atLeast('active-members', total)) },
        facts: [factIn(FORMING_A_LOCAL_GROUP, 'active-members')],
        met: { 'active-members': Math.max(total, part) },
        no: [{ id: 'whole-too-small', title: `${total - 1} active members in all`, facts: { 'active-members': total - 1 } }],
      },
      {
        requirement: { id: 'two-thirds', condition: all(share('votes-for', 'at-least', 2, 3, 'votes-cast')) },
        facts: [VOTES_FOR, VOTES_CAST],
        met: { 'votes-for': cast, 'votes-cast': cast },
        yes: [{ id: 'just-enough-agree', title: `The members agree, ${needed} votes to ${cast - needed}`, facts: { 'votes-for': needed } }],
        no: [{ id: 'members-split', title: `The members are split, ${needed - 1} votes to ${cast - needed + 1}`, facts: { 'votes-for': needed - 1 } }],
      },
    ]
    const forming = permission(
      {
        id: 'forming-a-local-group',
        title: FORMING_A_LOCAL_GROUP.title,
        topic: 'membership',
        purpose: `It makes sense to divide once the group is big enough to stay strong without the part that goes, and that part is big enough to run itself: about ${total} active members, ${part} of whom share ${shared}.`,
        subject: byPlace ? 'Members who share a place' : 'Members who share an interest',
        action: 'form a group of their own',
      },
      parts,
      { id: 'ready-to-divide', title: `Exactly ${part} members share ${shared}, and every vote is for it` }
    )

    const ending = permission(
      {
        id: 'ending-the-group',
        title: 'Ending the group',
        topic: 'membership',
        purpose: 'So that if the group ever ends, it ends by the members’ choice, and what it built goes on doing good.',
        notes:
          'Its debts are paid first. What is left goes {assets}.\n\nHow a group may end, and where what it owns must go, is often set by law, especially for a registered non-profit. Check what applies where you are.',
        terms: [
          oneOf<string>('assets', 'Where what the group owns goes', answers.choice('assets'), {
            nonprofit: 'to another non-profit with a purpose like its own, chosen by the members',
            'members-decide': 'where the members decide, as the law allows, and never to the members themselves',
            ...(heir ? { named: `to ${heir}, as long as it is a non-profit then, and otherwise to another with a purpose like its own, chosen by the members` } : {}),
          }),
        ],
        subject: 'The members',
        action: 'end the group',
      },
      [
        {
          requirement: { id: 'called', condition: all(holds('called-for-it')), reason: 'It takes a meeting called for this, with the same notice as a change to the bylaws.' },
          facts: [yesNo('called-for-it', 'the meeting was called for this, with the same notice as a change to the bylaws', 'the meeting was not called for this with the same notice as a change to the bylaws')],
          met: { 'called-for-it': true },
          no: [{ id: 'came-up', title: 'It came up at the end of an ordinary meeting', facts: { 'called-for-it': false } }],
        },
        {
          requirement: { id: 'votes', condition: all(shareTest('votes-for', endVotes, 'votes-cast')) },
          facts: [VOTES_FOR, VOTES_CAST],
          met: { 'votes-for': cast, 'votes-cast': cast },
          yes: [{ id: 'just-enough', title: `${enough(endVotes, cast)} of ${cast} vote for it`, facts: { 'votes-for': enough(endVotes, cast) } }],
          no: [{ id: 'not-enough', title: `${enough(endVotes, cast) - 1} of ${cast} vote for it`, facts: { 'votes-for': enough(endVotes, cast) - 1 } }],
        },
        ...(consent
          ? [
              {
                requirement: { id: 'consent', condition: all(holds('other-organization-agreed')), reason: `${capitalize(consent)} has to agree to it as well, in writing.` },
                facts: [yesNo('other-organization-agreed', agreedBy(consent), `${consent} has not agreed to it in writing`)],
                met: { 'other-organization-agreed': true },
                no: [{ id: 'not-agreed-to', title: `Everyone is for it, and ${consent} has not agreed`, facts: { 'other-organization-agreed': false } }],
              },
            ]
          : []),
      ],
      { id: 'nobody-left', title: 'Nobody is left to run it, and everyone agrees' }
    )
    return {
      article: 'Dividing or ending the group',
      sections: [
        ...(divides
          ? [
              { id: 'dividing-into-local-groups', title: 'Dividing into local groups', policy: 'dividing-into-local-groups' },
              { id: 'forming-a-local-group', title: 'Forming a local group', policy: 'forming-a-local-group' },
            ]
          : []),
        { id: 'ending-the-group', title: 'Ending the group', policy: 'ending-the-group' },
      ],
      policies: [...(divides ? [dividing({ by: byPlace ? 'place' : 'interest', often: answers.choice('often') as 'yearly' | 'every-two-years', total }), forming] : []), ending],
    }
  },
  policies: ['dividing-into-local-groups', 'forming-a-local-group', 'ending-the-group'],
  prompts: [
    'Whether the group divides by place or by interest',
    'When the members are asked whether to',
    'What stays shared once it has divided',
    'How the group can be ended, and by how many votes',
    'Where what it owns goes if it ends',
  ],
}
