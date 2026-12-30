import { capitalize, days, MONTH_NAMES, months, options, orAlways, permission, phrase, type Part } from '../basics/write.ts'
import { listInEnglish } from '../english.ts'
import { idFrom, type ChoicePolicy, type Month } from '../model.ts'
import type { Starter } from '../starters.ts'
import { CORRECTIONS, LIST_READERS, LOCKS } from '../known-answers.ts'
import { COUNTS, EVERYBODY_ELSE, tagsSaid, WHICH_COUNTS } from '../name-tags.ts'
import { TAG_COLORS, TAG_GROUNDS, type TagColor } from '../tag-colors.ts'
import { asked } from './asked.ts'
import { all, among, amount, answer, atLeast, atMost, choice, count, duration, holds, yesNo } from './helpers.ts'
import { enoughOf, must, mustNot, noMoreThan, procedure, step } from './rule.ts'
import { monthsOf, numberOf, oneOf, routine, words } from './terms.ts'
import { asItIs, COMING_BEFORE, comingUp, lackingIn } from './the-year.ts'

/**
 * Looking after what a group is trusted with: money given for something,
 * money set aside, contracts and what they cost, what it knows about people,
 * its name, and its own policies, which nobody trusts once they are out of
 * date.
 */

const yesOrNo = options({ yes: 'Yes', no: 'No' })

const RESTRICTED: Starter = asked({
  id: 'money-given-for-something',
  stage: 'running',
  title: 'Gifts meant for one thing',
  description: 'A gift or a grant for one thing is spent on that, kept apart in the books, and never quietly used for something else.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'tracks', kind: 'text', who: true, label: 'Who keeps track of it?', value: 'the treasurer' },
    { id: 'reports', kind: 'choice', label: 'Is whoever gave it told how it was spent?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const tracks = capitalize(phrase(answers.text('tracks')))
    return {
      procedures: [
        procedure('looking-after-a-gift-for-something', 'Looking after a gift meant for one thing', 'So people who give can trust that it did what they gave it for.', 'Somebody gives money for one thing', 'It was spent on that, and they know it', [
          step('write', tracks, 'writes down what it is for, in the giver’s own words, and keeps it on a line of its own'),
          step('spend', tracks, 'checks each time that what it is spent on is what it was given for', ['spending-a-gift-for-something', 'Pay for it with other money, or ask whoever gave it.']),
          ...(answers.choice('reports') === 'yes' ? [step('tell', tracks, 'tells whoever gave it what it paid for, once it is spent and at least once a year')] : []),
        ]),
      ],
      policies: [
        permission(
          { id: 'spending-a-gift-for-something', title: 'Spending a gift meant for one thing', topic: 'money', purpose: 'Whoever gives for one thing trusts the group to do that thing.', notes: 'Where nobody can be asked any more, the law may let a court or the state say what else it can be used for.', subject: 'Money given for one thing', action: 'be spent' },
          [
            {
              requirement: { id: 'for-that', condition: { match: 'any', tests: [holds('spent-on-what-it-is-for'), holds('giver-agreed-in-writing')] }, reason: 'It is spent on what it was given for, or whoever gave it agrees in writing to something else.' },
              facts: [yesNo('spent-on-what-it-is-for', 'it is for what it was given for', 'it is for something else'), yesNo('giver-agreed-in-writing', 'whoever gave it agreed in writing to something else', 'whoever gave it has not agreed to anything else')],
              met: { 'spent-on-what-it-is-for': true, 'giver-agreed-in-writing': false },
              yes: [{ id: 'they-agreed', title: 'The roof was fixed already, and they agreed to new windows', facts: { 'spent-on-what-it-is-for': false, 'giver-agreed-in-writing': true } }],
              no: [{ id: 'another-bill', title: 'The roof money, for a late electric bill', facts: { 'spent-on-what-it-is-for': false } }],
            },
          ],
          { id: 'the-roof', title: 'Money for the roof, spent on the roof' }
        ),
      ],
    }
  },
})

const GIVERS: Starter = asked({
  id: 'people-who-give',
  stage: 'running',
  title: 'People who give',
  description: 'The receipt they are sent, and that nobody is named, or has their address passed on, without saying yes.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'from', kind: 'number', money: true, label: 'From how much is somebody sent a receipt?', note: 'In the United States, somebody needs one for $250 or more to have it off their taxes.', min: 1, max: 1_000_000, value: 250 },
    { id: 'within', kind: 'number', label: 'How soon?', unit: 'days', min: 1, max: 365, value: 14 },
    { id: 'shares', kind: 'choice', more: true, label: 'Does the group ever pass on who gives to it?', options: options({ never: 'Never', asked: 'Only with their say-so' }), value: 'never' },
  ],
  fill(answers) {
    const from = answers.number('from')
    const receipt: ChoicePolicy = {
      id: 'what-a-giver-is-sent',
      title: 'What somebody who gives is sent',
      topic: 'money',
      kind: 'choice',
      purpose: 'People who give are thanked, and have what they need for their taxes.',
      lead: 'Somebody who gives is sent',
      facts: [amount('gift-size', 'the size of the gift')],
      outcomes: [
        { id: 'receipt', label: 'a receipt: the group’s name, how much and when, and whether they had anything in return' },
        { id: 'thanks', label: 'a thank-you, and a receipt if they ask' },
      ],
      cases: [{ id: 'large', condition: all({ fact: 'gift-size', compare: 'at-least', to: { number: from } }), outcome: 'receipt' }],
      otherwise: 'thanks',
      examples: [answer('just-enough', 'Exactly that much', 'receipt', { 'gift-size': from }), answer('a-little-less', 'A little less', 'thanks', { 'gift-size': from - 0.01 })],
    }
    return {
      procedures: [
        procedure('thanking-somebody-who-gave', 'Thanking somebody who gave', 'So people know that what they gave matters, and give again.', 'Somebody gives money, or anything else', 'They were thanked, and have their receipt', [
          step('thank', 'The treasurer', `thanks them, and sends what they need, within ${days(answers.number('within'))}`, ['what-a-giver-is-sent']),
          step('name', 'Whoever writes the newsletter', 'asks before naming anybody', ['naming-somebody-who-gave', 'Thank them in private.']),
        ]),
      ],
      policies: [
        receipt,
        permission(
          { id: 'naming-somebody-who-gave', title: 'Naming somebody who gave', topic: 'money', purpose: 'Some people would rather nobody knew.', notes: answers.choice('shares') === 'never' ? 'The group never sells, lends or passes on who gives to it.' : 'The group passes on who gives to it only with their say-so, and never sells it.', subject: 'Somebody who gave', action: 'be named' },
          [must('said-yes', ['agreed-to-be-named', 'they said that they may be named', 'they have not said so'], 'They say yes first.', ['never-asked', 'Nobody asked them'])],
          { id: 'glad-to-be', title: 'Glad to be on the wall' }
        ),
      ],
    }
  },
})

/** How something to be signed can reach the other side: a program that sends one asks by these. */
const WAYS = { email: 'email', mail: 'mail', 'certified-mail': 'certified mail', 'in-person': 'hand, to be signed in person' }
const waysOf = (chosen: readonly string[]) => (Object.keys(WAYS) as (keyof typeof WAYS)[]).filter((way) => chosen.includes(way))

const sending = (ways: readonly (keyof typeof WAYS)[]) =>
  permission(
    {
      id: 'sending-an-agreement',
      title: 'Sending an agreement to be signed',
      topic: 'money',
      purpose: 'So that what the other side signs is what was agreed to, and nobody has to ask whether it arrived.',
      notes: 'Certified mail shows that it arrived, and on which day: for whatever starts a deadline, or that somebody may say they never had.',
      subject: 'An agreement',
      action: 'be sent to the other side to sign',
    },
    [
      {
        requirement: { id: 'a-way-we-use', condition: all(among('how-it-is-sent', ...ways)), reason: `It goes by ${listInEnglish(ways.map((way) => WAYS[way]), 'or')}.` },
        facts: [choice('how-it-is-sent', 'the way it is sent', { ...WAYS, 'another-way': 'another way' })],
        met: { 'how-it-is-sent': ways[0] },
        yes: ways.slice(1).map((way) => ({ id: `by-${way}`, title: `Sent by ${WAYS[way]}`, facts: { 'how-it-is-sent': way } })),
        no: [{ id: 'a-text-message', title: 'A photo of it, in a text message', facts: { 'how-it-is-sent': 'another-way' } }],
      },
    ],
    { id: `by-${ways[0]}`, title: `Sent by ${WAYS[ways[0]]}` }
  )

const CONTRACTS: Starter = asked({
  id: 'signing-a-contract',
  stage: 'running',
  title: 'Signing a contract',
  description: 'Who can sign the group up to something, for how much and how long, what is read first, and how it reaches the other side.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'alone', kind: 'number', money: true, label: 'Up to how much can one officer sign for alone?', note: 'Over the whole of the contract. With 0, nobody signs anything alone.', min: 0, max: 1_000_000, value: 1000 },
    { id: 'months', kind: 'number', label: 'For how long at most, whether one signs or two?', unit: 'months', min: 1, max: 60, value: 12 },
    { id: 'two', kind: 'number', money: true, label: 'Up to how much can two officers sign for together?', note: 'Above that, the executive committee agrees to it first.', min: 0, max: 10_000_000, value: 10_000 },
    {
      id: 'ways',
      kind: 'several',
      label: 'How may it be sent to the other side to sign?',
      note: 'Where both sides have a site like this one, each signs on its own, and nothing is sent.',
      options: options({ email: 'By email', mail: 'By mail', 'certified-mail': 'By certified mail', 'in-person': 'By hand, to sign in person' }),
      value: ['email', 'mail', 'certified-mail', 'in-person'],
    },
  ],
  fill(answers) {
    const ways = waysOf(answers.several('ways'))
    const [alone, length] = [answers.number('alone'), answers.number('months')]
    const two = Math.max(answers.number('two'), alone)
    const pair = two > alone
    const long = { fact: 'contract-months', compare: 'at-most' as const, to: { number: length } }
    const policy: ChoicePolicy = {
      id: 'who-signs-a-contract',
      title: 'Who signs a contract',
      topic: 'money',
      kind: 'choice',
      purpose: 'Nobody signs the group up to something it cannot get out of, or cannot pay for.',
      notes: 'What it costs is what it comes to over the whole of the contract. Every contract is read to the end by somebody other than whoever brought it, and a copy is kept.',
      lead: 'A contract is signed by',
      facts: [amount('contract-cost', 'its cost over the whole of the contract'), duration('contract-months', 'the length of the contract', 'months')],
      outcomes: [...(alone > 0 ? [{ id: 'one', label: 'any one officer' }] : []), ...(pair ? [{ id: 'two', label: 'two officers together' }] : []), { id: 'executive', label: 'two officers, once the executive committee has agreed to it', authority: 'executive' }],
      cases: [...(alone > 0 ? [{ id: 'small', condition: all(atMost('contract-cost', alone), long), outcome: 'one' }] : []), ...(pair ? [{ id: 'middling', condition: all(atMost('contract-cost', two), long), outcome: 'two' }] : [])],
      otherwise: 'executive',
      examples: [
        ...(alone > 0 ? [answer('a-website', 'Exactly as much as one officer can', 'one', { 'contract-cost': alone, 'contract-months': length })] : []),
        ...(pair ? [answer('a-copier', 'As much as two can', 'two', { 'contract-cost': two, 'contract-months': length }), answer('too-long', 'Little money, and a month too long', 'executive', { 'contract-cost': 0, 'contract-months': length + 1 })] : []),
        answer('a-lease', 'More than either', 'executive', { 'contract-cost': two + 1, 'contract-months': length }),
      ],
    }
    return {
      procedures: [
        procedure('signing-something', 'Signing something', 'So everyone knows what the group has promised, and for how long.', 'Somebody asks the group to sign something', 'It is signed by the right people, and a copy is kept', [
          step('read', 'Somebody other than whoever brought it', 'reads it to the end: what it costs, how it renews, and how to get out of it'),
          step('sign', 'Whoever brought it', 'takes it to whoever signs it', ['who-signs-a-contract']),
          ...(ways.length > 0 ? [step('send', 'Whoever signs it', 'sends it to the other side, to sign too', ['sending-an-agreement', 'Send it another way.'])] : []),
          step('keep', 'The secretary', 'keeps a copy, and writes on the calendar when it ends or renews'),
        ]),
      ],
      policies: [policy, ...(ways.length > 0 ? [sending(ways)] : [])],
    }
  },
})

const BUYING: Starter = asked({
  id: 'buying-something-big',
  stage: 'running',
  title: 'Buying something big',
  description: 'Asking more than one seller before spending a lot, and buying nothing from whoever decides.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'above', kind: 'number', money: true, label: 'Above how much is something big?', min: 1, max: 10_000_000, value: 5000 },
    { id: 'quotes', kind: 'number', label: 'How many prices are asked for?', min: 2, max: 10, value: 3 },
  ],
  fill(answers) {
    const [above, quotes] = [answers.number('above'), answers.number('quotes')]
    return {
      procedures: [
        procedure('buying-it', 'Buying something big', 'So the group’s money goes further, and to nobody’s friend.', 'The group needs something that costs a lot', 'It is bought, and why from them is written down', [
          step('ask', 'Whoever needs it', `writes down what is needed, and asks at least ${quotes} sellers the same thing`),
          step('choose', 'Whoever approves the spending', 'chooses, and writes down why; the cheapest is not always the best', ['choosing-a-seller', 'Do what is missing first.']),
        ]),
      ],
      policies: [
        permission(
          { id: 'choosing-a-seller', title: 'Choosing who to buy from', topic: 'money', purpose: 'Asking around costs an afternoon, and saves more than that.', notes: 'Something big is anything that comes to more than {big-purchase}. A grant from the government can ask for more than this.', terms: [{ id: 'big-purchase', label: 'What counts as something big', type: 'money', value: above }], subject: 'Something big', action: 'be bought from a seller' },
          [
            enoughOf('prices', count('prices-asked-for', 'the number of sellers who gave a price'), quotes, `At least ${quotes} sellers give a price first.`, ['one-fewer', 'One price too few'], {
              unless: { match: 'any', tests: [holds('only-one-sells-it'), holds('purchase-cannot-wait')] },
              also: [yesNo('only-one-sells-it', 'nobody else sells it', 'others sell it too'), yesNo('purchase-cannot-wait', 'somebody would be in danger, or something ruined, by waiting', 'it can wait')],
              met: { 'only-one-sells-it': false, 'purchase-cannot-wait': false },
              yes: [{ id: 'burst-pipe', title: 'A burst pipe on a Sunday', facts: { 'prices-asked-for': 1, 'purchase-cannot-wait': true } }, { id: 'nobody-else', title: 'A part only the maker sells', facts: { 'prices-asked-for': 1, 'only-one-sells-it': true } }],
            }),
            mustNot('nobody-gains', ['decider-gains-from-it', 'somebody deciding, or their family, would gain from it', 'nobody deciding gains from it'], 'Nobody deciding, or their family, gains from it.', ['a-brothers-shop', 'From the president’s brother']),
          ],
          { id: 'asked-around', title: 'Asked around, and chose the one that will last' }
        ),
      ],
    }
  },
})

const RESERVE: Starter = asked({
  id: 'money-set-aside',
  stage: 'running',
  title: 'Money set aside',
  description: 'How much the group keeps for a bad year, who can agree to use it, and how it is put back.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'months', kind: 'number', label: 'How many months of what it costs to run the group are kept?', unit: 'months', min: 1, max: 36, value: 3 },
    { id: 'back', kind: 'number', label: 'How soon is it put back?', unit: 'months', min: 1, max: 60, value: 12 },
    { id: 'agrees', kind: 'choice', more: true, label: 'Who agrees to use it?', options: options({ executive: 'The executive committee', members: 'The members, at a meeting' }), value: 'executive' },
  ],
  fill(answers) {
    const [kept, back] = [answers.number('months'), answers.number('back')]
    const agrees = answers.choice('agrees') === 'members' ? 'the members, at a meeting,' : 'the executive committee'
    return {
      procedures: [
        procedure('using-what-is-set-aside', 'Using what is set aside', 'So it is there when it is needed, and there again the next time.', 'The group cannot pay for something it has to', 'It is paid for, and there is a plan to put the money back', [
          step('ask', 'The treasurer', 'says how much is needed, what for, and how it will be put back'),
          step('agree', 'The treasurer', 'moves the money once it is agreed to', ['using-the-reserve', 'Find another way to pay for it.']),
          step('tell', 'The treasurer', 'says at each meeting how much is set aside, and how much is still to put back'),
        ]),
      ],
      policies: [
        permission(
          { id: 'using-the-reserve', title: 'Using what is set aside', topic: 'money', purpose: 'It is for what nobody could see coming, not for what nobody budgeted for.', notes: 'The group sets aside {reserve-months} of what it costs to run it.', terms: [words('reserve-months', 'How much is set aside', months(kept))], subject: 'Money that is set aside', action: 'be used' },
          [
            must('unforeseen', ['could-not-be-seen-coming', 'it is for something nobody could see coming, or that cannot be put off', 'it could have been in the budget'], 'It is for something nobody could see coming, or that cannot be put off.', ['a-bigger-fair', 'A bigger fair than last year']),
            must('agreed', ['reserve-use-agreed', `${agrees} agreed to it`.replace(',  ', ', '), 'nobody has agreed to it'], `${capitalize(agrees)} agree to it first.`.replace('committee agree', 'committee agrees'), ['by-the-treasurer', 'Moved by the treasurer, and mentioned after']),
            noMoreThan('put-back', duration('months-to-put-back', 'the time until it is put back', 'months'), back, `There is a plan to put it back within ${months(back)}.`, ['too-slow', 'A month later than that']),
          ],
          { id: 'the-boiler', title: 'A boiler that died in January' }
        ),
      ],
    }
  },
})

// What a sponsor asks of those whose money it holds: `report-dates.ts` reads it for them.
const SPONSORED_REPORTS: Starter = asked({
  id: 'reports-from-those-we-sponsor',
  stage: 'running',
  title: 'Reports from those we sponsor',
  description: 'The months in which each organization that the group sponsors reports on its money, and by when. When one of them writes down its own year, that starts from these months.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'months', kind: 'several', label: 'When are their reports due?', note: 'Each month in which the group wants one from everybody it sponsors.', options: options(MONTH_NAMES), value: ['january', 'april', 'july', 'october'] },
    { id: 'due', kind: 'text', label: 'By which day?', note: 'In words, as “the last day of the month”, or “April 30 and October 31”.', value: 'the last day of the month' },
  ],
  lacks: (answers) => answers.several('months').length === 0,
  fill(answers) {
    const due = answers.several('months') as Month[]
    if (due.length === 0) return { procedures: [], policies: [] }
    return {
      procedures: [],
      policies: [
        {
          id: 'when-reports-are-due',
          title: 'When reports are due',
          topic: 'money',
          kind: 'statement',
          bindsFollowers: true,
          purpose: 'So whoever keeps the books of an organization that the group sponsors knows the dates before the year starts, and can bring each report to a meeting in time.',
          text: 'Each organization that the group sponsors sends it a report on its money {months}, by {due}: what came in, what went out, and what there is.',
          terms: [monthsOf('months', 'The months in which a report is due', due), words('due', 'By which day', phrase(answers.text('due')).replace(/^by /i, ''))],
        },
      ],
    }
  },
})

const PRIVACY: Starter = asked({
  id: 'what-we-know-about-people',
  stage: 'running',
  title: 'What we know about people',
  description: 'Names, addresses, and anything somebody told the group in confidence: who may see the list of members, when something is passed on, and what happens if it gets out.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    {
      id: 'list',
      kind: 'choice',
      label: 'Who may see the list of members?',
      note: 'Every member is on it, by the name they go by, unless their membership has lapsed or is suspended.',
      options: options({ members: 'Every member', settled: ['Members whose trial is over', 'Somebody who has just joined sees it once they are a member in full.'], named: 'The officers, and whoever we name' }),
      value: 'members',
    },
    { id: 'named', kind: 'text', who: true, some: true, when: { question: 'list', is: ['named'] }, suits: ['Membership Committee'], label: 'Who sees it, besides the officers?', value: 'the membership committee' },
    { id: 'within', kind: 'number', label: 'If something about people gets out, how soon are they told?', unit: 'days', min: 1, max: 60, value: 3 },
    { id: 'told', kind: 'text', who: true, label: 'Who is told first?', value: 'the secretary' },
    { id: 'less', kind: 'choice', more: true, label: 'Is it thrown away once nobody needs it?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const told = phrase(answers.text('told'))
    const [list, named] = [answers.choice('list'), phrase(answers.text('named'))]
    // What it comes to is worked out from these, by their ids: see policies/member-list.rego.
    const seenBy = list === 'settled' ? { id: 'members-in-full', label: LIST_READERS['members-in-full'][0] } : list === 'named' ? { id: 'whoever', label: named } : { id: 'every-member', label: LIST_READERS['every-member'][0] }
    return {
      procedures: [
        procedure('when-it-gets-out', 'When something about people gets out', 'So people can protect themselves, and it does not happen again.', 'A list, a laptop or a message with people’s details in it is lost, or goes to the wrong person', 'Everyone it is about knows, and it cannot happen that way again', [
          step('tell', 'Whoever notices', `tells ${told} the same day, whoever’s fault it was`),
          step('stop', capitalize(told), 'stops it going any further: a password changed, a message taken back'),
          step('say', capitalize(told), `tells everyone it is about within ${days(answers.number('within'))}: what got out, and what they can do`, ['telling-people-it-got-out', 'Tell them now, and say why it took so long.']),
        ]),
        procedure('somebody-asks-about-somebody', 'Somebody asks about somebody', 'So nobody’s details are passed on because somebody sounded sure of themselves.', 'Somebody asks for something the group knows about a person', 'It was passed on only as it may be', [
          step('check', 'Whoever is asked', 'checks before saying anything, even that the person is known here', ['passing-on-what-we-know', 'Say no, and offer to pass a message on.']),
          step('list', 'Whoever is asked for the list of members', 'shows it to nobody whom it is not for', ['who-sees-the-list-of-members']),
        ]),
      ],
      policies: [
        {
          id: 'who-sees-the-list-of-members',
          title: 'Who sees the list of members',
          topic: 'records',
          kind: 'choice',
          purpose: 'Everybody knows who can find them there.',
          notes: `Every member is on it, by the name they go by, unless their membership has lapsed or is suspended${list === 'named' ? '' : ': then they do not see it either'}.${list === 'members' ? '' : ' An officer sees it as well, and so does whoever welcomes new members.'}`,
          lead: 'The list of members is for',
          facts: [],
          outcomes: [seenBy],
          cases: [],
          otherwise: seenBy.id,
          examples: [answer('anybody-who-asks', 'Anybody who asks to see it', seenBy.id, {})],
        },
        permission(
          { id: 'passing-on-what-we-know', title: 'Passing on what we know about somebody', topic: 'records', purpose: 'People tell the group things they would not tell everybody.', notes: `The group asks for no more than it needs.${answers.choice('less') === 'yes' ? ' What nobody needs any more is thrown away, so that nobody can lose it.' : ''} The law may say more about what is kept, for how long, and who has to be told if it gets out.`, subject: 'Something the group knows about a person', action: 'be passed on' },
          [
            {
              requirement: { id: 'may-be', condition: { match: 'any', tests: [holds('person-said-yes'), holds('needs-it-to-help-them'), holds('law-requires-it')] }, reason: 'They said yes, somebody here needs it to do their part for them, or the law requires it.' },
              facts: [yesNo('person-said-yes', 'they said yes to it', 'they have not been asked, or said no'), yesNo('needs-it-to-help-them', 'somebody in the group needs it to do their part for them', 'whoever asks does not need it for that'), yesNo('law-requires-it', 'the law requires it', 'no law requires it')],
              met: { 'person-said-yes': true, 'needs-it-to-help-them': false, 'law-requires-it': false },
              yes: [{ id: 'the-driver', title: 'An address, for whoever drives the food there', facts: { 'person-said-yes': false, 'needs-it-to-help-them': true } }, { id: 'a-court', title: 'A court order', facts: { 'person-said-yes': false, 'law-requires-it': true } }],
              no: [{ id: 'an-old-friend', title: 'Somebody who says that they are an old friend', facts: { 'person-said-yes': false } }],
            },
          ],
          { id: 'a-reference', title: 'A reference they asked for' }
        ),
        permission(
          { id: 'telling-people-it-got-out', title: 'Telling people that something got out', topic: 'records', purpose: 'People can only protect themselves from what they know about.', subject: 'The people it is about', verb: 'are', action: 'told in time' },
          [
            noMoreThan('in-time', duration('days-since-found', 'the time since somebody noticed', 'days'), answers.number('within'), `They are told within ${days(answers.number('within'))} of somebody noticing.`, ['once-it-was-sure', 'Only once it was sure who had it']),
            must('what', ['told-what-got-out', 'they are told what got out, and what they can do', 'they are told only that something happened'], 'They are told what got out, and what they can do.', ['an-incident', '“There was an incident”']),
          ],
          { id: 'the-same-day', title: 'A list sent to the wrong address, and a call the same day', facts: { 'days-since-found': 0 } }
        ),
      ],
    }
  },
})

/** What somebody's account is given away of, whatever they agree to. */
const SHARED = { any: 'Whatever it asks for', 'but-home': 'Whatever it asks for, but where they live only to our own', basics: ['The name they go by and an email address, unless the service is our own', 'Somebody else’s never has their legal name, nor where they live.'], ours: 'Nothing, unless the service is our own' } satisfies Record<string, string | [string, string]>
/** The name somebody goes by comes with their profile. Their legal name is a detail of its own. */
const DETAILS = { email: 'their email address', profile: 'the name they go by', 'legal-name': 'their legal name', phone: 'their phone number', address: 'where they get mail', residence: 'where they live', membership: 'their membership', another: 'something else' }

const PERSON_ASKED: [id: string, label: string, negative: string] = ['person-asked', 'whoever it is about asked for it', 'whoever it is about has not asked for it']

const SITE_ACCOUNTS: Starter = asked({
  id: 'accounts-on-our-site',
  stage: 'running',
  title: 'Accounts on our site',
  description: 'Who may have an account to sign in with, what another service is given from it, how long what it did is kept, and how it is closed. With what the group knows about people, this is its privacy policy.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'age', kind: 'number', label: 'How old is somebody who has an account of their own?', note: 'In the United States, a site needs a parent’s yes for anybody under 13.', unit: 'years', min: 0, max: 21, value: 13 },
    { id: 'shared', kind: 'choice', label: 'Once somebody agrees to it, what may another service be given?', options: options(SHARED), value: 'any' },
    { id: 'kept', kind: 'number', label: 'How long is it kept what an account did?', unit: 'days', min: 7, max: 3650, value: 365 },
    { id: 'closed', kind: 'number', label: 'How soon is an account closed once they ask?', unit: 'days', min: 1, max: 90, value: 30 },
    { id: 'closes', kind: 'text', who: true, label: 'Who closes it?', value: 'the secretary' },
  ],
  fill(answers) {
    const [age, kept, closed, shared] = [answers.number('age'), answers.number('kept'), answers.number('closed'), answers.choice('shared')]
    const closes = capitalize(phrase(answers.text('closes')))
    const which = choice('which-detail', 'what it asks for', DETAILS)
    return {
      procedures: [
        procedure('somebody-makes-an-account', 'Somebody makes an account', 'So they know what they are agreeing to before they do.', 'Somebody signs up', 'They have an account, and nobody else is told of it', [
          step('asks', 'Whoever wants one', 'makes an account with their email address', age > 0 ? ['having-an-account-here', 'Ask a parent or guardian to say yes first.'] : undefined),
          step('shares', 'Whoever has one', 'sees what a service asks for before it is given anything', ['giving-a-service-what-it-asks', 'It is given nothing. They can still use the rest of the site.']),
        ]),
        procedure('somebody-wants-their-account-gone', 'Somebody wants their account gone', 'So leaving is as easy as coming.', 'Somebody asks to have their account closed', 'Nothing is kept of it but what the law requires', [
          step('ask', closes, 'makes sure that it is them who asks, and never asks why'),
          step('close', closes, `closes it within ${days(closed)}, and takes out what it had`, ['closing-an-account', 'Close it today, and say sorry.']),
          step('say', closes, 'writes to them once it is gone, and says what is still kept, and why'),
        ]),
      ],
      policies: [
        ...(age > 0
          ? [
              permission(
                { id: 'having-an-account-here', title: 'Having an account here', topic: 'records', purpose: 'A child should not have to look after what a site knows about them alone.', subject: 'Somebody', action: 'have an account to sign in with' },
                [
                  {
                    requirement: { id: 'old-enough', condition: all(atLeast('persons-age', age)), unless: all(holds('guardian-agreed')), reason: `They are ${age} or older, or a parent or guardian said yes to it.` },
                    facts: [count('persons-age', 'their age'), yesNo('guardian-agreed', 'a parent or guardian said yes', 'no parent or guardian has said yes')],
                    met: { 'persons-age': age, 'guardian-agreed': false },
                    yes: [{ id: 'with-a-parent', title: 'A child whose mother said yes', facts: { 'persons-age': Math.max(0, age - 3), 'guardian-agreed': true } }],
                    no: [{ id: 'alone', title: 'A child on their own', facts: { 'persons-age': age - 1 } }],
                  },
                ],
                { id: 'just-old-enough', title: 'Somebody just old enough' }
              ),
            ]
          : []),
        permission(
          { id: 'giving-a-service-what-it-asks', title: 'What another service is given', topic: 'records', purpose: 'An account is theirs, and so is what is in it.', notes: 'They see what is asked for each time, and can take back what they agreed to.', subject: 'Another service', action: 'be given something from somebody’s account' },
          [
            must('they-agree', ['person-agreed', 'they agreed to it', 'they have not agreed to it'], 'They agreed to it.', ['quietly', 'A partner who asks for the list']),
            ...(shared === 'any'
              ? []
              : [
                  shared === 'but-home'
                    ? {
                        requirement: { id: 'where-they-live', condition: { match: 'any' as const, tests: [{ fact: 'which-detail', among: ['residence'], not: true }, holds('service-is-ours')] }, reason: 'Only a service of our own is told where somebody lives.' },
                        facts: [which, yesNo('service-is-ours', 'the service is one of our own', 'somebody else runs the service')],
                        met: { 'which-detail': 'email', 'service-is-ours': false },
                        yes: [{ id: 'our-own', title: 'Where they live, for our own events', facts: { 'which-detail': 'residence', 'service-is-ours': true } }],
                        no: [{ id: 'where-they-live', title: 'Where they live, for somebody else’s app', facts: { 'which-detail': 'residence' } }],
                      }
                    : shared === 'ours'
                    ? must('is-ours', ['service-is-ours', 'the service is one of our own', 'somebody else runs the service'], 'The service is one of our own.', ['a-game', 'A game that signs people in with us'])
                    : {
                        requirement: { id: 'no-more-than-it-needs', condition: { match: 'any' as const, tests: [among('which-detail', 'email', 'profile'), holds('service-is-ours')] }, reason: 'Somebody else’s service is given the name they go by and an email address, and nothing more.' },
                        facts: [which, yesNo('service-is-ours', 'the service is one of our own', 'somebody else runs the service')],
                        met: { 'which-detail': 'email', 'service-is-ours': false },
                        yes: [
                          { id: 'our-own', title: 'An address, for our own events', facts: { 'which-detail': 'address', 'service-is-ours': true } },
                          { id: 'to-be-paid', title: 'A legal name, for our own bookkeeping', facts: { 'which-detail': 'legal-name', 'service-is-ours': true } },
                        ],
                        no: [
                          { id: 'where-they-live', title: 'Where they live, for somebody else’s app', facts: { 'which-detail': 'residence' } },
                          { id: 'a-legal-name', title: 'A legal name, for somebody else’s app', facts: { 'which-detail': 'legal-name' } },
                        ],
                      },
                ]),
          ],
          { id: 'signing-in', title: 'Signing in to something with an email address' }
        ),
        {
          id: 'how-long-we-keep-what-you-do',
          title: 'How long we keep what an account did',
          topic: 'records',
          kind: 'statement',
          purpose: 'What is not kept cannot get out.',
          text: 'What somebody agreed to share with a service is remembered for {sharing-days}, or until they stop sharing it, and each decision made about their account for {decision-days}. After that it is thrown away.',
          terms: [numberOf('sharing-days', 'How long what somebody shared is remembered', kept, 'days'), numberOf('decision-days', 'How long a decision about an account is kept', kept, 'days')],
        },
        permission(
          { id: 'closing-an-account', title: 'Closing an account', topic: 'records', purpose: 'Leaving is up to them.', notes: 'What the law says to keep, as a receipt for a gift, is kept for as long as it says, and for nothing else.', subject: 'An account', verb: 'is', action: 'closed as it should be' },
          [
            must('they-asked', PERSON_ASKED, 'Whoever it is asks for it.', ['an-ex', 'Somebody’s former partner asks']),
            noMoreThan('in-time', duration('days-since-asked', 'the time since they asked', 'days'), closed, `It is closed within ${days(closed)} of their asking.`, ['forgotten', 'An email nobody answered']),
          ],
          { id: 'moving-away', title: 'A member who moves away' }
        ),
      ],
    }
  },
})

/** Each detail that somebody checks, and how a group does it. What id asks about, by these names. */
const CHECKED = { 'legal-name': 'their legal name', 'preferred-name': 'the name they go by', address: 'where they get mail', residence: 'where they live' } as const
const WAYS_TO_CHECK = {
  legal: { shown: 'a document that they show (such as a driver’s license)', check: 'a voided check of theirs', payment: 'the name on a payment from them' },
  mail: { letter: 'a letter sent there, with a word in it that they tell whoever checks', shown: 'a document that they show with the address on it' },
  lives: { shown: 'a document that they show (such as a driver’s license)', bill: 'a lease or a bill with their name and the address on it' },
} as const
const waysToCheck = (ways: Readonly<Record<string, string>>) => options(Object.fromEntries(Object.entries(ways).map(([way, says]) => [way, capitalize(says)])))

const CHECKING: Starter = asked({
  id: 'checking-somebodys-details',
  stage: 'running',
  title: 'Checking somebody’s details',
  description: 'Who sees to it that a legal name or an address is right, how they do it, and whether they may change a detail or lock it. For when the group has to rely on one: to make out a check, or to send a letter that has to arrive.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'who', kind: 'text', who: true, some: true, suits: ['Credentialing Committee'], label: 'Who checks somebody’s details?', note: 'The secretary, a credentialing committee, or either: “the secretary or the Credentialing Committee”. If you have no such committee yet, you can start one under “Your committees”. An officer always can as well.', value: 'the secretary' },
    { id: 'legal', kind: 'several', label: 'How do you check a legal name?', options: waysToCheck(WAYS_TO_CHECK.legal), value: ['shown', 'check', 'payment'] },
    { id: 'mail', kind: 'several', label: 'How do you check where somebody gets mail?', options: waysToCheck(WAYS_TO_CHECK.mail), value: ['letter'] },
    { id: 'lives', kind: 'several', label: 'And where they live?', options: waysToCheck(WAYS_TO_CHECK.lives), value: ['shown'] },
    { id: 'goes-by', kind: 'choice', label: 'And the name they go by?', options: options({ known: 'People here know them by it', two: 'Two members say that they know them by it' }), value: 'known' },
    {
      id: 'right',
      kind: 'choice',
      label: 'May whoever checks a detail put it right?',
      options: options({
        asked: 'When the person asked for it',
        also: ['Also when they have not asked', 'For people who do not use a computer. They are told each time what was changed, and by whom.'],
        never: ['No', 'Everybody changes their own.'],
      }),
      value: 'asked',
    },
    {
      id: 'locked',
      kind: 'several',
      label: 'Which details are locked once they are checked?',
      note: 'They can still ask for a change to one that is locked. What is there stays until the change has been checked too. With none picked, everybody can change their own at any time.',
      options: options(Object.fromEntries(Object.entries(CHECKED).map(([detail, says]) => [detail, capitalize(says)]))),
      value: [],
    },
  ],
  fill(answers) {
    const who = phrase(answers.text('who'))
    const Who = capitalize(who)
    const [right, locked] = [answers.choice('right'), answers.several('locked') as (keyof typeof CHECKED)[]]
    const by = (question: keyof typeof WAYS_TO_CHECK) => {
      const ways: Readonly<Record<string, string>> = WAYS_TO_CHECK[question]
      const picked = answers.several(question).map((way) => ways[way])
      return picked.length > 0 ? `by ${listInEnglish(picked, 'or')}` : `in whatever way they and ${who} agree on`
    }
    const which = choice('which-detail', 'the detail', CHECKED)
    const [everything, none] = [locked.length === Object.keys(CHECKED).length, locked.length === 0]
    const open = (Object.keys(CHECKED) as (keyof typeof CHECKED)[]).filter((detail) => !locked.includes(detail))
    const became = (detail: keyof typeof CHECKED) => answer(`checked-${detail}`, `${capitalize(CHECKED[detail])}, once it is checked`, locked.includes(detail) ? 'locked' : 'open', { 'which-detail': detail })
    return {
      procedures: [
        procedure('somebody-has-a-detail-checked', 'Somebody has a detail checked', 'So that a name or an address can be relied on, and nobody hands over more than it takes.', 'Somebody asks to have their name or address checked, or the group has to rely on it', 'It is marked as checked, or they know what is still needed', [
          step('ask', 'Whoever it is about', 'asks for it in their account, or in person'),
          step(
            'look',
            Who,
            'tells them what to bring or to wait for, and sees whether the detail is right',
            ['who-checks-somebodys-details', 'Send them to whoever does, and look at nothing yourself.'],
            `A legal name is checked ${by('legal')}. Where they get mail is checked ${by('mail')}. Where they live is checked ${by('lives')}. The name they go by is right if ${answers.choice('goes-by') === 'two' ? 'two members say that they know them by it' : 'people here know them by it'}.`
          ),
          step('right', Who, right === 'never' ? 'leaves what is wrong for them to change' : 'puts right what is wrong, if anything is', ['putting-a-detail-right', 'Leave it as it is, and tell them what looks wrong.'], 'The name they go by is theirs to choose. Where people here do not know them by it, they are asked for another.'),
          step('keep', Who, 'marks it as checked, and gives back whatever they were shown', undefined, 'Nothing is kept of a document but how it was looked at, by whom and when: no copy, no picture and no number.'),
          step('lock', Who, none ? 'leaves it open for them to change' : 'locks it, if it is one that is locked', ['locking-a-checked-detail']),
          step('say', Who, 'tells them what was done: that it was checked, what was changed, or what is still needed and why'),
        ]),
      ],
      policies: [
        {
          id: 'who-checks-somebodys-details',
          title: 'Who checks somebody’s details',
          topic: 'records',
          kind: 'choice',
          purpose: 'Everybody knows whom to show a document to, and whom not to.',
          notes: 'An officer can do it as well, whoever it is left to. Nobody checks their own.',
          lead: 'Somebody’s name or address is checked by',
          facts: [],
          outcomes: [{ id: 'whoever', label: who }],
          cases: [],
          otherwise: 'whoever',
          examples: [answer('any-detail', 'A legal name, before a check is made out to it', 'whoever', {})],
        },
        {
          id: 'putting-a-detail-right',
          title: 'Putting a detail right',
          topic: 'records',
          kind: 'choice',
          purpose: 'What an account says of somebody is theirs, and is never changed behind their back.',
          notes: right === 'never' ? 'They change it in their own account.' : `${right === 'asked' ? 'Once they have asked, an officer can do it as well.' : 'An officer can do it as well.'} Whoever it is about is told each time what was changed, and by whom. The name they go by is theirs to choose: whoever checks it can only ask for another.`,
          lead: 'What is wrong in somebody’s account is put right by',
          facts: right === 'asked' ? [yesNo(...PERSON_ASKED)] : [],
          outcomes: [...(right === 'never' ? [] : [{ id: 'whoever', label: who }]), ...(right === 'also' ? [] : [{ id: 'themselves', label: CORRECTIONS.themselves[0] }])],
          cases: right === 'asked' ? [{ id: 'they-asked', condition: all(holds('person-asked')), outcome: 'whoever' }] : [],
          otherwise: right === 'also' ? 'whoever' : 'themselves',
          examples:
            right === 'asked'
              ? [answer('a-new-street', 'They moved, and asked for it to be changed', 'whoever', { 'person-asked': true }), answer('from-a-neighbor', 'A neighbor says that they moved', 'themselves', { 'person-asked': false })]
              : right === 'also'
                ? [answer('no-computer', 'Somebody with no computer, whose license says another street', 'whoever', {})]
                : [answer('a-typo', 'A letter wrong in their name', 'themselves', {})],
        },
        {
          id: 'locking-a-checked-detail',
          title: 'Locking a detail that was checked',
          topic: 'records',
          kind: 'choice',
          purpose: none ? 'People move, and change their names, and their account can say so the same day.' : 'What was checked stays what was checked, until somebody has checked again.',
          notes: none ? 'What somebody changes has to be checked again before it is relied on.' : 'They can still ask for a change to one that is locked. What is there stays until the change has been checked too.',
          lead: 'A detail that was checked is',
          facts: everything || none ? [] : [which],
          outcomes: [...(none ? [] : [{ id: 'locked', label: LOCKS.locked[0] }]), ...(everything ? [] : [{ id: 'open', label: LOCKS.open[0] }])],
          cases: everything || none ? [] : [{ id: 'one-that-is-locked', condition: all(among('which-detail', ...locked)), outcome: 'locked' }],
          otherwise: everything ? 'locked' : 'open',
          examples: everything ? [answer('any-of-them', 'A new address, for somebody whose old one was checked', 'locked', {})] : none ? [answer('any-of-them', 'A new address, for somebody whose old one was checked', 'open', {})] : [...locked, ...open].map(became),
        },
      ],
    }
  },
})

/** What each color is for on everything that FairGarden prints. White is for what informs, and for everybody else. */
const FOR: Readonly<Record<TagColor, string>> = {
  orange: 'For money, most often: whoever keeps it, and whoever plans it.',
  purple: 'For membership: whoever signs people up, and checks who they are.',
  red: 'For grievances, and for whoever works for pay.',
  yellow: 'For projects, and for what is being built.',
  blue: 'For events and programs.',
  green: 'For the grounds, and the work that keeps the place going.',
}
/** Words that say nobody, where a box was not left empty. */
const NOBODY = /^(?:nobody|no one|none|no|n\/a|-+)$/i
/** And those that say everybody. They come last, since whoever else has a color is one of them. */
const ALL_OF_US = /^(?:all|every|each|everybody|everyone|the (?:\p{L}+ )?members|members)\b/iu

const NAME_TAGS: Starter = asked({
  id: 'name-tag-colors',
  stage: 'running',
  title: 'Colors for name tags',
  description: 'A color for the name tag of whoever looks after the money, signs people up or runs the events, so that somebody new sees at a glance whom to ask. The tag says in words what its color is for as well.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    ...TAG_COLORS.map((color) => ({ id: color, kind: 'text' as const, who: true as const, optional: true, tint: color, offers: [], most: 400, label: `Whose name tag is ${color}?`, note: FOR[color], value: '' })),
    {
      id: EVERYBODY_ELSE,
      kind: 'choice',
      label: 'And everybody else’s?',
      options: TAG_GROUNDS.map((color) => ({ value: color, label: capitalize(color), tint: color })),
      value: 'white',
    },
    {
      id: WHICH_COUNTS,
      kind: 'choice',
      label: 'And if somebody has two of these roles?',
      note: `The colors come in this order: ${listInEnglish([...TAG_COLORS], 'and')}. The words it writes have them in that order, and you can change the order there.`,
      options: [
        { value: 'position-first', label: 'Their position counts before a committee', note: 'The treasurer is the treasurer first. Of two committees, the color that comes first.' },
        { value: 'first-here', label: 'The color that comes first counts', note: 'Whether it is for a position or a committee.' },
      ],
      value: 'position-first',
    },
  ],
  reads: (handbook) => tagsSaid(handbook),
  fill(answers) {
    const said = TAG_COLORS.map((color) => ({ color, who: phrase(answers.text(color)) })).filter(({ who }) => who && !NOBODY.test(who))
    const used = [...said.filter(({ who }) => !ALL_OF_US.test(who)), ...said.filter(({ who }) => ALL_OF_US.test(who))]
    const everybodyElse = answers.choice(EVERYBODY_ELSE)
    const two = used.length > 1
    return {
      procedures: [],
      policies: [
        {
          id: 'what-color-name-tags-are',
          title: 'What color name tags are',
          topic: 'records',
          kind: 'statement',
          readers: 'members',
          purpose: 'So that somebody new sees at a glance whom to ask.',
          ...(used.length > 0 ? { notes: 'A name tag with a color says in words what it is for, under the name. Nobody has to know the colors, or be able to see them.' } : {}),
          text: `Name tags are ${used.length > 0 ? `${used.map(({ color }) => `${color} for {${color}}`).join(', ')}, and {${EVERYBODY_ELSE}} for everybody else` : `{${EVERYBODY_ELSE}} for everybody`}.${two ? ` Somebody with two of these roles has {${WHICH_COUNTS}}.` : ''}`,
          terms: [...used.map(({ color, who }) => words(color, `Whose name tags are ${color}`, who)), oneOf(EVERYBODY_ELSE, used.length > 0 ? 'What color everybody else’s are' : 'What color they are', everybodyElse, Object.fromEntries(TAG_GROUNDS.map((color) => [color, color]))), ...(two ? [oneOf(WHICH_COUNTS, 'What somebody with two of these roles has', answers.choice(WHICH_COUNTS), COUNTS)] : [])],
        },
      ],
    }
  },
})

const ACCOUNTS: Starter = asked({
  id: 'accounts-and-passwords',
  stage: 'running',
  title: 'Accounts and passwords',
  description: 'Who can get into the group’s email, website and bank, and that nobody still can once they have left.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'keeps', kind: 'text', who: true, label: 'Who keeps the list of accounts, and who is in each?', value: 'the secretary' },
    { id: 'within', kind: 'number', label: 'How soon is somebody who leaves taken off them?', unit: 'days', min: 0, max: 30, value: 1 },
    { id: 'second', kind: 'choice', label: 'Does signing in take a second step, as a code from a phone?', options: options({ yes: 'Yes, wherever it can', no: 'No' }), value: 'yes' },
  ],
  fill(answers) {
    const keeps = phrase(answers.text('keeps'))
    const within = answers.number('within')
    return {
      procedures: [
        procedure('looking-after-the-accounts', 'Looking after the accounts', 'So the group is never locked out of its own, and nobody else is let in.', 'Somebody starts, leaves, or needs to get into something', 'Everyone who should be in is, and nobody else', [
          step('give', capitalize(keeps), 'gives whoever needs it a way in of their own, never a password that is shared', ['having-an-account', 'Do it for them, or find somebody who can.']),
          step('take', capitalize(keeps), within === 0 ? 'takes whoever leaves off every account the same day' : `takes whoever leaves off every account within ${days(within)}`),
          step('look', capitalize(keeps), 'goes down the list twice a year, and sees that at least two people can get into each'),
        ]),
      ],
      policies: [
        permission(
          { id: 'having-an-account', title: 'Getting into the group’s accounts', topic: 'records', purpose: 'Most trouble comes from a password somebody still had.', subject: 'Somebody', action: 'get into one of the group’s accounts' },
          [
            must('needs-it', ['needs-the-account', 'they need it for what they do here now', 'they do not need it for what they do now'], 'They need it for what they do here now.', ['used-to', 'Used to run the newsletter']),
            must('their-own', ['sign-in-of-their-own', 'they have a way in of their own', 'they would use somebody else’s password'], 'They have a way in of their own.', ['shared', 'A password on a sticky note']),
            ...(answers.choice('second') === 'yes' ? [must('second-step', ['second-step-on', 'signing in takes them a second step', 'a password is enough'], 'Signing in takes a second step, as a code from a phone.', ['password-only', 'Only a password'])] : []),
          ],
          { id: 'the-new-treasurer', title: 'The new treasurer, set up on their first day' }
        ),
      ],
    }
  },
})

const SHOWING: Starter = asked({
  id: 'what-anyone-can-see',
  stage: 'running',
  title: 'What anyone can ask to see',
  description: 'Which of the group’s papers anybody may read, which are for its own people, and how soon they are sent.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'anyone', kind: 'several', label: 'What may anyone see?', options: options({ bylaws: 'The bylaws, and these policies', taxes: 'What was filed with the tax office', accounts: 'The accounts for each year', minutes: 'The minutes' }), value: ['bylaws', 'taxes', 'accounts'] },
    { id: 'within', kind: 'number', label: 'How soon are they sent?', unit: 'days', min: 1, max: 90, value: 30 },
  ],
  fill(answers) {
    const anyone = answers.several('anyone')
    const papers = { bylaws: 'the bylaws, or these policies', taxes: 'what was filed with the tax office', accounts: 'the accounts for a year', minutes: 'the minutes of a meeting', person: 'something about one person', confidential: 'something decided in private, or for a lawyer' } as const
    const inside = (['bylaws', 'taxes', 'accounts', 'minutes'] as const).filter((paper) => !anyone.includes(paper))
    const policy: ChoicePolicy = {
      id: 'who-may-see-a-paper',
      title: 'Who may see the group’s papers',
      topic: 'records',
      kind: 'choice',
      purpose: 'A group that works for others shows its work.',
      notes: 'In the United States, a charity has to show anyone who asks its last three tax returns, and what it filed to become one. Many states ask for more.',
      lead: 'It may be seen by',
      facts: [choice('which-paper', 'what is asked for', papers)],
      outcomes: [...(anyone.length > 0 ? [{ id: 'anyone', label: 'anyone who asks' }] : []), ...(inside.length > 0 ? [{ id: 'members', label: 'any member who asks' }] : []), { id: 'few', label: 'only whoever it is about, and whoever needs it for what they do here' }],
      cases: [...(anyone.length > 0 ? [{ id: 'open', condition: all(among('which-paper', ...anyone)), outcome: 'anyone' }] : []), ...(inside.length > 0 ? [{ id: 'inside', condition: all(among('which-paper', ...inside)), outcome: 'members' }] : [])],
      otherwise: 'few',
      examples: [
        ...(anyone.length > 0 ? [answer('a-reporter', `A reporter, for ${papers[anyone[0] as keyof typeof papers]}`, 'anyone', { 'which-paper': anyone[0] })] : []),
        ...(inside.length > 0 ? [answer('a-member', `A member, for ${papers[inside[0]]}`, 'members', { 'which-paper': inside[0] })] : []),
        answer('somebodys-file', 'Somebody else’s file', 'few', { 'which-paper': 'person' }),
      ],
    }
    return {
      procedures: [
        procedure('somebody-asks-to-see-something', 'Somebody asks to see something', 'So people can see for themselves how the group is run.', 'Somebody asks to see one of the group’s papers', 'They have it, or know why not', [
          step('check', 'The secretary', 'sees who may have it', ['who-may-see-a-paper']),
          step('send', 'The secretary', `sends it within ${days(answers.number('within'))}, for no more than the copies cost`),
        ]),
      ],
      policies: [policy],
    }
  },
})

const NAME: Starter = asked({
  id: 'using-our-name',
  stage: 'running',
  title: 'Using our name',
  description: 'Who may use the group’s name and logo, on a poster, a T-shirt or somebody else’s event.',
  topic: 'communications',
  chapter: 'Speaking for the group',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who says yes?', value: 'the secretary' },
    { id: 'sold', kind: 'choice', more: true, label: 'May it go on something that is sold?', options: options({ group: 'Only where the money comes to the group', no: 'No' }), value: 'group' },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    return {
      procedures: [
        procedure('asking-to-use-our-name', 'Asking to use our name', 'So whatever has the group’s name on it is something the group would do.', 'Somebody wants the group’s name or logo on something', 'It looks right, and the group knows about it', [
          step('ask', 'Whoever wants to', `shows ${approves} what it will look like, and says where it is going`),
          step('answer', capitalize(approves), 'answers within a week, and sends the right logo', ['putting-our-name-on-something', 'Say what would have to change.']),
        ]),
      ],
      policies: [
        permission(
          { id: 'putting-our-name-on-something', title: 'Putting our name on something', topic: 'communications', purpose: 'People trust the name because of what it has been on.', subject: 'The group’s name', action: 'be put on something' },
          [
            must('agreed', ['name-use-agreed', `${approves} said yes to it`, 'nobody has said yes to it'], `It takes a yes from ${approves}.`, ['found-out-after', 'Found out about after it was printed']),
            mustNot('no-side', ['for-a-candidate', 'it is for or against somebody running for office', 'it takes no side in an election'], 'It is never for or against somebody running for office.', ['a-campaign', 'A candidate’s flyer']),
            answers.choice('sold') === 'no' ? mustNot('not-sold', ['name-on-something-sold', 'it is on something that is sold', 'it is on nothing that is sold'], 'It does not go on anything that is sold.', ['a-mug', 'Mugs that are sold']) : must('comes-to-us', ['money-comes-to-the-group', 'any money it makes comes to the group', 'somebody else keeps what it makes'], 'Any money it makes comes to the group.', ['their-own-shop', 'T-shirts somebody sells for themselves']),
          ],
          { id: 'a-joint-poster', title: 'A poster with the library, for an event of both' }
        ),
      ],
    }
  },
})

const CALLED_OFF: Starter = asked({
  id: 'calling-something-off',
  stage: 'running',
  title: 'Calling something off',
  description: 'Who decides to close, or cancel, for weather or anything else, by when, and how people hear of it.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [
    { id: 'decides', kind: 'text', who: true, label: 'Who decides?', value: 'whoever runs it' },
    { id: 'hours', kind: 'number', label: 'How long beforehand, where they can?', unit: 'hours', min: 0, max: 48, value: 3 },
    { id: 'tells', kind: 'text', more: true, label: 'How do people hear of it?', value: 'by a message to everyone who is coming, and a sign on the door' },
  ],
  fill(answers) {
    const [decides, hours, tells] = [phrase(answers.text('decides')), answers.number('hours'), phrase(answers.text('tells'))]
    const policy: ChoicePolicy = {
      id: 'who-calls-it-off',
      title: 'Who calls something off',
      topic: 'safety',
      kind: 'choice',
      purpose: 'Nobody has to wonder whether they are allowed to close.',
      lead: 'It is called off by',
      facts: [yesNo('danger-right-now', 'somebody would be in danger if it went on', 'nobody is in danger'), yesNo('officials-say-close', 'the city, the school or the weather service says to stay home', 'nobody has said to')],
      outcomes: [
        { id: 'anyone', label: 'anyone who is there, at once' },
        { id: 'nobody', label: 'the group’s own rule: it is off, and nobody has to decide' },
        { id: 'usual', label: decides },
      ],
      cases: [
        { id: 'danger', condition: all(holds('danger-right-now')), outcome: 'anyone' },
        { id: 'officials', condition: all(holds('officials-say-close')), outcome: 'nobody' },
      ],
      otherwise: 'usual',
      examples: [
        answer('smoke', 'Smoke in the hall', 'anyone', { 'danger-right-now': true, 'officials-say-close': false }),
        answer('snow-day', 'Schools closed for snow', 'nobody', { 'danger-right-now': false, 'officials-say-close': true }),
        answer('few-coming', 'Hardly anybody signed up', 'usual', { 'danger-right-now': false, 'officials-say-close': false }),
      ],
    }
    return {
      procedures: [
        procedure('closing-or-canceling', 'Closing, or canceling', 'So nobody travels for nothing, and nobody is there who should not be.', 'Weather, illness or anything else gets in the way', 'Everyone knows that it is off, and when it is on again', [
          step('decide', capitalize(decides), hours > 0 ? `decides at least ${hours === 1 ? 'an hour' : `${hours} hours`} before, where they can` : 'decides as soon as they can', ['who-calls-it-off']),
          step('tell', capitalize(decides), `says so ${tells}`),
          step('check', capitalize(decides), 'checks on anybody who counts on it, as for a meal or a ride'),
        ]),
      ],
      policies: [policy],
    }
  },
})

const LOOKING_OVER: Starter = asked({
  id: 'looking-over-our-policies',
  stage: 'running',
  title: 'Looking over our policies',
  description: 'How often each policy is read again by somebody who uses it, so that what is written down is what people do.',
  topic: 'records',
  chapter: 'These documents',
  questions: [
    { id: 'often', kind: 'number', label: 'How often is each one looked over?', min: 1, max: 60, value: 1, units: { options: options({ years: 'years', months: 'months' }), value: 'years' } },
    { id: 'who', kind: 'text', who: true, label: 'Who sees that it happens?', value: 'the secretary' },
  ],
  fill(answers) {
    const every = answers.number('often')
    const inMonths = answers.unit('often') === 'years' ? every * 12 : every
    const who = phrase(answers.text('who'))
    return {
      procedures: [
        procedure('looking-a-policy-over', 'Looking a policy over', 'So nobody is held to something that stopped making sense.', 'A policy has not been looked at for a while', 'It is still right, or a draft is on its way to put it right', [
          step('list', capitalize(who), 'sees which have not been looked over for a while, and shares them out among the people who go by them', ['when-a-policy-is-looked-over']),
          step('read', 'Whoever has one', 'reads it, and asks two people who go by it what they really do'),
          step('say', 'Whoever has one', 'says that it is still right, or starts a draft that says what should change, and why'),
        ]),
      ],
      policies: [
        {
          id: 'when-a-policy-is-looked-over',
          title: 'When a policy is looked over',
          topic: 'records',
          kind: 'statement',
          purpose: 'A policy nobody follows is worse than none: it says that the rest need not be followed either.',
          text: 'Each policy is looked over every {review-months}, and sooner when something went wrong that it should have stopped. {review-by} sees that it is.',
          terms: [{ id: 'review-months', label: 'How often each policy is looked over', type: 'number', value: inMonths, unit: inMonths === 1 ? 'month' : 'months' }, words('review-by', 'Who sees that policies are looked over', capitalize(who))],
        },
      ],
    }
  },
})

const BOARD_SERVICE: Starter = asked({
  id: 'serving-on-the-board',
  stage: 'running',
  title: 'What serving on the board takes',
  description: 'What somebody agrees to when they join the board: being there, reading first, giving what they can, and keeping confidences.',
  topic: 'conduct',
  chapter: 'The board',
  questions: [
    { id: 'share', kind: 'number', label: 'What share of the meetings does each come to?', unit: '%', note: 'With 0, it is not counted.', min: 0, max: 100, value: 75 },
    { id: 'gives', kind: 'choice', label: 'Does each of them give money?', options: options({ any: 'Yes, whatever they can', no: 'No' }), value: 'any' },
    { id: 'signs', kind: 'choice', more: true, label: 'Do they sign each year that they have read these, and say what they stand to gain from?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const share = answers.number('share')
    const parts: Part[] = [
      ...(share > 0
        ? [
            {
              requirement: { id: 'there', condition: all({ fact: 'board-meetings-attended', compare: 'at-least' as const, to: { share: { numerator: share, denominator: 100, of: 'board-meetings-held' } } }), reason: `Each comes to at least ${share}% of the meetings.` },
              facts: [count('board-meetings-attended', 'the number of the board’s meetings they came to this year'), count('board-meetings-held', 'the number the board held')],
              met: { 'board-meetings-attended': 10, 'board-meetings-held': 10 },
              no: [{ id: 'seldom-there', title: 'Seldom there', facts: { 'board-meetings-attended': Math.max(0, Math.ceil(share / 10) - 1) } }],
            },
          ]
        : []),
      ...(answers.choice('gives') === 'any' ? [must('gives', ['gave-something-this-year', 'they gave something this year, however little', 'they have given nothing this year'], 'Each gives something every year, however little: others ask whether the whole board does.', ['not-yet', 'Has not given yet this year'])] : []),
      ...(answers.choice('signs') === 'yes' ? [must('signed', ['signed-this-year', 'they signed this year that they read these, and said what they stand to gain from', 'they have not signed this year'], 'Each signs every year that they have read these, and says what they stand to gain from.', ['unsigned', 'The form is still in their bag'])] : []),
      must('confidence', ['kept-confidences', 'they kept to themselves what was said in confidence', 'they passed on what was said in confidence'], 'What is said in confidence stays there.', ['told-a-friend', 'Told a friend who the board was thinking of hiring']),
    ]
    return {
      procedures: [
        procedure('joining-the-board', 'Joining the board', 'So nobody finds out afterwards what they said yes to.', 'Somebody is asked to serve on the board', 'They know what it takes, and are ready for their first meeting', [
          step('talk', 'Two people on the board', 'go over what it takes with them, before they are elected', ['doing-ones-part-on-the-board', 'Talk with them about whether they can, or would rather help another way.']),
          step('read', 'Whoever joins', 'reads the bylaws, these policies, the last year’s minutes and the accounts'),
          step('pair', 'The board', 'pairs them with somebody who has served a while, for their first year'),
        ]),
      ],
      policies: [
        orAlways(
          permission({ id: 'doing-ones-part-on-the-board', title: 'Doing one’s part on the board', topic: 'conduct', purpose: 'The board answers for everything the group does, so everyone on it has to be there.', subject: 'Somebody on the board', verb: 'is', action: 'doing their part' }, parts, { id: 'always-there', title: 'Always there, and has read it all' })
        ),
      ],
    }
  },
})

const FUNDRAISER: Starter = asked({
  id: 'a-fundraiser',
  stage: 'running',
  title: 'Raising money',
  description: 'Car washes, auctions, raffles and appeals: who agrees to one, how the cash is counted, and what people are told it is for.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who agrees to it?', value: 'the executive committee' },
    { id: 'takes', kind: 'several', label: 'What does it take?', options: options({ said: 'People are told what the money is for', counters: 'Two people count the cash together', license: 'Whatever license it needs is there, as for a raffle', keeps: 'The group keeps what is raised, and no fundraiser has a share of it' }), value: ['said', 'counters', 'license', 'keeps'] },
    { id: 'within', kind: 'number', more: true, label: 'How soon is the money in the bank?', unit: 'days', min: 1, max: 14, value: 2 },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const takes = answers.several('takes')
    const within = answers.number('within')
    return {
      procedures: [
        procedure('holding-a-fundraiser', 'Holding a fundraiser', 'So everyone who gave knows where it went.', 'Somebody has an idea for raising money', 'The money is in the bank, and everyone knows how much it was', [
          step('ask', 'Whoever has the idea', 'says what it is for, what it costs to hold, and how much it could bring in'),
          step('agree', capitalize(approves), 'says yes or no', ['raising-money-this-way', 'Say what would have to be different.']),
          takes.includes('counters') ? step('count', 'Two people who are not related', 'count the cash before anybody leaves, and both sign the sheet') : step('count', 'Whoever ran it', 'counts the cash before leaving, and signs the sheet'),
          step('bank', 'The treasurer', `has it in the bank within ${days(within)}, and tells everyone how much it was`),
        ]),
      ],
      policies: [
        permission(
          { id: 'raising-money-this-way', title: 'Raising money for the group', topic: 'money', standard: 'events.fairgarden.org/policies/fundraising', purpose: 'People give because they trust where it goes.', notes: 'Nobody is made to give, or to sell anything, to belong.', subject: 'Somebody', action: 'raise money in the group’s name' },
          [
            must('agreed', ['approved', `${approves} gave leave`, `${approves} gave no leave`], `They ask ${approves} first.`, ['nobody-asked', 'Already selling, and nobody was asked']),
            ...(takes.includes('said') ? [must('said', ['givers-told-what-for', 'people are told what the money is for', 'people are not told what the money is for'], 'People are told what the money is for.', ['for-a-good-cause', 'Only says “for a good cause”'])] : []),
            ...(takes.includes('counters') ? [must('counted', ['two-count-the-cash', 'two people will count the cash together', 'one person will count the cash alone'], 'Two people count the cash together.', ['counted-at-home', 'One of them takes it home to count'])] : []),
            ...(takes.includes('license') ? [must('licensed', ['fundraiser-licensed', 'it has whatever license it needs, or needs none', 'it needs a license it does not have'], 'It has whatever license it needs. A raffle often needs one.', ['a-raffle', 'A raffle with no license'])] : []),
            ...(takes.includes('keeps') ? [mustNot('all-of-it', ['fundraiser-has-a-share', 'somebody is paid a share of what is raised', 'nobody is paid a share of what is raised'], 'Nobody is paid a share of what is raised.', ['ten-percent', 'Somebody who asks for a tenth of it'])] : []),
          ],
          { id: 'a-car-wash', title: 'A car wash that was agreed to' }
        ),
      ],
    }
  },
})

const CARD: Starter = asked({
  id: 'the-groups-card',
  stage: 'running',
  title: 'Using the group’s card',
  description: 'What the group’s bank or credit card can be used for, up to how much, and how soon the receipt comes in.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'most', kind: 'number', money: true, label: 'Up to how much at once, without asking first?', min: 1, max: 100_000, value: 200 },
    { id: 'within', kind: 'number', label: 'How soon does the receipt come in?', unit: 'days', min: 1, max: 60, value: 7 },
    { id: 'looks', kind: 'text', who: true, more: true, label: 'Who goes through what it was used for each month?', note: 'Never somebody who has one of the cards.', value: 'an officer who has no card' },
  ],
  fill(answers) {
    const [most, within] = [answers.number('most'), answers.number('within')]
    return {
      procedures: [
        procedure('paying-with-the-card', 'Paying with the group’s card', 'So everything that was bought can be shown to have been for the group.', 'Somebody with a card has something to buy', 'It is paid, and the receipt is with the treasurer', [
          step('check', 'Whoever has the card', 'sees whether it can go on it, and lends the card to nobody', ['putting-it-on-the-card', 'Ask first, or pay another way.']),
          step('send', 'Whoever has the card', `sends the treasurer the receipt within ${days(within)}, and says what it was for`),
          step('look', capitalize(phrase(answers.text('looks'))), 'goes through the statement each month, beside the receipts'),
        ]),
      ],
      policies: [
        permission(
          { id: 'putting-it-on-the-card', title: 'Putting something on the group’s card', topic: 'money', purpose: 'A card is easy to use, and easy to use wrongly.', notes: 'Something of one’s own that went on it by mistake is paid back that week, and said.', subject: 'Something', action: 'go on the group’s card' },
          [
            must('for-the-group', ['bought-for-the-group', 'it is for the group', 'it is for whoever has the card'], 'It is for the group, never for oneself, even to pay back later.', ['lunch-of-ones-own', 'A lunch of one’s own']),
            noMoreThan('small-enough', amount('charge-amount', 'its cost'), most, 'It is small enough, or was agreed to first.', ['a-little-too-much', 'More than can go on it without asking'], { unless: all(holds('charge-agreed')), also: [yesNo('charge-agreed', 'it was agreed to first', 'nobody was asked')], met: { 'charge-agreed': false }, yes: [{ id: 'agreed-to', title: 'More than that, and agreed to first', facts: { 'charge-amount': most + 1, 'charge-agreed': true } }] }),
            mustNot('not-cash', ['takes-out-cash', 'it takes out cash', 'it takes out no cash'], 'It is never used to take out cash.', ['at-the-cash-machine', 'Cash for the door at an event']),
            must('receipts-in', ['earlier-receipts-in', 'every receipt of theirs from before has come in', 'a receipt of theirs from before has not come in'], 'Every receipt from before has come in.', ['one-still-missing', 'A receipt from last month is still missing']),
          ],
          { id: 'printer-paper', title: 'Paper for the printer' }
        ),
      ],
    }
  },
})

const AI: Starter = asked({
  id: 'using-ai-tools',
  stage: 'running',
  title: 'Using AI tools',
  description: 'What can be given to an AI tool, and that a person reads what comes back before anybody relies on it.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'takes', kind: 'several', label: 'What does it take?', options: options({ private: 'Nothing private about anybody is given to it', read: 'A person reads what it wrote before it is used', decides: 'It never decides about a person by itself, as who gets help or a job', says: 'People are told when it wrote something they are reading' }), value: ['private', 'read', 'decides'] },
    { id: 'asks', kind: 'text', who: true, more: true, label: 'Who is asked before using a new one?', value: 'the secretary' },
  ],
  fill(answers) {
    const takes = answers.several('takes')
    const asks = phrase(answers.text('asks'))
    return {
      procedures: [
        procedure('trying-a-new-ai-tool', 'Trying a new AI tool', 'So nobody finds out afterwards where the list of members went.', 'Somebody would like to use one for the group', 'It is used well, or not at all', [
          step('ask', 'Whoever would like to', `tells ${asks} what it is, and what it does with what it is given`),
          step('check', 'Whoever would like to', 'sees whether it can be used for this', ['using-an-ai-tool', 'Do it by hand, or leave out what it should not have.']),
          step('read', 'Whoever used it', 'reads what it wrote, puts right what is wrong, and answers for it as if they had written it'),
        ]),
      ],
      policies: [
        permission(
          { id: 'using-an-ai-tool', title: 'Using an AI tool', topic: 'records', purpose: 'It can save hours, and it can be wrong, or tell others what it was told.', subject: 'An AI tool', action: 'be used for the group’s work' },
          [
            must('asked', ['ai-tool-is-known', `${asks} knows that the group uses it`, 'nobody was told that it is used'], `They ask ${asks} before using a new one.`, ['a-new-one', 'A new one nobody was told about']),
            ...(takes.includes('private') ? [mustNot('nothing-private', ['given-something-private', 'it is given something private about somebody', 'it is given nothing private about anybody'], 'It is given nothing private about anybody.', ['the-whole-list', 'The whole list of members'])] : []),
            ...(takes.includes('read') ? [must('read', ['a-person-reads-it', 'a person reads what it wrote before it is used', 'nobody reads what it wrote'], 'A person reads what it wrote before it is used.', ['sent-as-it-came', 'Sent out just as it came'])] : []),
            ...(takes.includes('decides') ? [mustNot('a-person-decides', ['ai-decides-about-somebody', 'it decides about a person by itself', 'a person decides about people'], 'A person decides about people.', ['chooses-who-is-hired', 'Chooses by itself who is asked to an interview'])] : []),
            ...(takes.includes('says') ? [must('said', ['readers-are-told', 'whoever reads it is told how it was written', 'whoever reads it is not told how it was written'], 'Whoever reads it is told how it was written.', ['nobody-told', 'A letter that does not say so'])] : []),
          ],
          { id: 'a-first-draft', title: 'A first draft of the newsletter' }
        ),
      ],
    }
  },
})

const OFTEN = { week: { every: 1, unit: 'week' }, 'two-weeks': { every: 2, unit: 'week' }, month: { every: 1, unit: 'month' }, quarter: { every: 3, unit: 'month' }, 'half-year': { every: 6, unit: 'month' }, year: { every: 1, unit: 'year' } } as const
const COMES_ROUND = [
  { what: 'Filing the yearly report with the state', often: 'year', how: 'On the state’s website, with the names of the officers.' },
  { what: 'Renewing the insurance', often: 'year', how: 'Ask what it would cost elsewhere a month before.' },
  { what: 'Backing up the group’s files', often: 'month', how: 'To somewhere other than where they are kept.' },
  { what: 'Checking the first aid kit and the smoke alarms', often: 'half-year', how: '' },
]

const COMING_ROUND: Starter = asked({
  id: 'what-comes-round',
  stage: 'running',
  title: 'What comes round again',
  description: 'Reports to file, insurance to renew, rooms to clean: how often each is due, and who sees that nobody forgets.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    {
      id: 'work',
      kind: 'rows',
      label: 'What has to be done again and again?',
      columns: [
        { id: 'what', label: 'What' },
        { id: 'often', label: 'How often', options: options({ week: 'Every week', 'two-weeks': 'Every two weeks', month: 'Every month', quarter: 'Every three months', 'half-year': 'Every six months', year: 'Every year' }) },
        ...COMING_BEFORE,
        { id: 'how', label: 'Where, and how' },
      ],
      value: COMES_ROUND,
      most: 20,
    },
    { id: 'who', kind: 'text', who: true, label: 'Who sees that each is done?', note: 'They do it, or ask somebody to.', value: 'the secretary' },
  ],
  lacks: (answers, handbook) => lackingIn(handbook, 'work', answers.rows('work')),
  fill(answers, handbook) {
    const who = phrase(answers.text('who'))
    const rows = answers.rows('work')
    // Never the name of a procedure of theirs that is about something else.
    const taken: string[] = Object.values(handbook.procedures ?? {}).flatMap(({ id, carriesOut }) => (carriesOut?.policy === 'what-comes-round-again' ? [] : [id]))
    // Nothing that comes round is nothing to write down.
    if (rows.length === 0) return { procedures: [], policies: [] }
    const work = rows.map((row) => {
      const { what, often, how } = row
      const id = idFrom(what, taken, 'work')
      taken.push(id)
      const title = capitalize(phrase(what))
      const { schedule, agenda, words } =
        (answers.isUntouched?.('work') && asItIs(handbook, 'what-comes-round-again', { id, title, committee: row.committee, taken })) || comingUp(handbook, { id, title, often, schedule: OFTEN[often as keyof typeof OFTEN], row, who, taken })
      return { id, what: phrase(what), how: how?.trim() || undefined, schedule, agenda, words }
    })
    return { procedures: work.map(({ id, what, how }) => ({
        id,
        title: capitalize(what),
        carriesOut: { policy: 'what-comes-round-again', term: id },
        outcome: 'It is done, and whoever comes next can see when',
        steps: [
          step('do', capitalize(who), 'does it, or asks somebody to and sees that they did', undefined, how),
          step('write', capitalize(who), 'writes down the day it was done, and keeps whatever shows it: a receipt, a letter, a photo'),
        ],
      })),
      policies: [
        {
          id: 'what-comes-round-again',
          title: 'What comes round again',
          topic: 'records',
          kind: 'statement',
          purpose: 'So it does not hang on one person remembering, and nothing is found out from a letter that says it is late.',
          text: `Each of these is done as often as it says, and ${who} sees that it is:\n${work.map(({ id, what, words }) => `- ${capitalize(what)}: {${id}}${words}`).join('\n')}`,
          terms: work.map(({ id, what, schedule, agenda }) => routine(id, capitalize(what), schedule, who, agenda)),
        },
      ],
    }
  },
})

export const STEWARDSHIP_STARTERS: readonly Starter[] = [COMING_ROUND, FUNDRAISER, CARD, AI, RESTRICTED, GIVERS, CONTRACTS, BUYING, RESERVE, SPONSORED_REPORTS, PRIVACY, SITE_ACCOUNTS, CHECKING, NAME_TAGS, ACCOUNTS, SHOWING, NAME, CALLED_OFF, LOOKING_OVER, BOARD_SERVICE]
