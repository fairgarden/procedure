import { capitalize, days, options, orAlways, permission, phrase } from '../basics/write.ts'
import { LIST_CHAPTER } from '../limits.ts'
import { idFrom, type ChoicePolicy, type Policy, type StatementPolicy } from '../model.ts'
import { dayAnswered, WHEN_IT_MEETS, WHICH_MONTHS } from '../basics/meetings.ts'
import type { Question } from '../questions.ts'
import { OFTEN_PICKED } from '../regular-days.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { COLLECTING } from '../dues-ways.ts'
import { DUES_KEPT_BY, recordOfDues, WHO_KEEPS_IT } from './dues-kept.ts'
import { HOUR, IN_SEASON, MEMBERS_PRESENT, MEMBERS_VOTED, MISSED_IN_A_ROW, VOTES_FOR, VOTING_MEMBERS } from './facts.ts'
import { all, among, answer, answeredBy, atLeast, atMost, choice, count, duration, fails, holds, lessThan, share, yesNo } from './helpers.ts'
import { duesSaid, HOW_THEY_ARE_PAID, howDuesArePaid, isWritten, kindsOf, onceIn, saidOnce, saysNoWay, takesAsking, waysBesides, waysFrom, WAYS_ASKED, whatDuesAre, YEAR_ASKED } from './paying-dues.ts'
import { dayTerms, dayWords, type RegularDay } from './meeting.ts'
import { daySaid, upFront } from './regular-day.ts'
import { days as daysTerm, either, listOf, numberOf, sum, words } from './terms.ts'

/**
 * What a community garden, or any group that keeps a space together, comes to
 * write down beyond its first bylaws: the kinds of member it has, how its
 * meetings and executive run, its rules of order, its dues, its keys, the
 * grounds, water and trash, food, its records, its publicity and its money.
 * Each writes the policy a standard names as its usual one, so a service can
 * ask any group the same question of it. See `standards.ts`.
 */

const statement = (id: string, title: string, topic: StatementPolicy['topic'], purpose: string, text: string, more: Partial<StatementPolicy> = {}): StatementPolicy => ({ id, title, topic, kind: 'statement', purpose, text, ...more })
const yesOrNo = options({ yes: 'Yes', no: 'No' })
const monthsOf = (n: number) => (n === 1 ? 'a month' : `${n} months`)

// The kinds of member: full, new, reduced, a friend of the group, or a visitor; and what each may do.
const KINDS: Starter = asked({
  id: 'kinds-of-member',
  stage: 'bylaws',
  title: 'The kinds of member',
  description: 'Full members, who vote and lead; new members on their way to it; members reduced for falling behind; friends of the group, who give without the work; and visitors.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    { id: 'reduced', kind: 'choice', label: 'Is a full member who falls behind reduced to one who does not vote?', options: yesOrNo, value: 'yes' },
    { id: 'friends', kind: 'choice', label: 'Can the members vote someone a friend of the group?', options: yesOrNo, value: 'yes' },
    { id: 'tiers', kind: 'several', more: true, label: 'Which kinds of member are there on the way to a full one?', options: options({ new: 'New members', trial: 'Members on trial' }), value: ['new', 'trial'] },
    { id: 'full-name', kind: 'text', more: true, label: 'What does the group call a full member?', value: 'a full member' },
    { id: 'friend-name', kind: 'text', more: true, when: { question: 'friends', is: ['yes'] }, label: 'And a friend of the group?', note: 'As a volunteer, who helps without a member’s duties.', value: 'a friend of the group' },
  ],
  fill(answers) {
    const reduced = answers.choice('reduced') === 'yes'
    const friends = answers.choice('friends') === 'yes'
    const tiers = answers.several('tiers')
    const [isNew, onTrial] = [tiers.includes('new'), tiers.includes('trial')]
    const named = (id: string) => phrase(answers.text(id)).replace(/^./, (first) => first.toLowerCase())
    const [fullName, friendName] = [named('full-name'), named('friend-name')]
    const kinds: Record<string, string> = {
      full: fullName,
      ...(reduced ? { reduced: 'a reduced member, who does not vote' } : {}),
      ...(isNew ? { new: 'a new member' } : {}),
      ...(onTrial ? { trial: 'a member on trial' } : {}),
      ...(friends ? { friend: friendName } : {}),
      visitor: 'a visitor',
    }
    const kindsOf: ChoicePolicy = {
      id: 'the-kinds-of-member',
      title: 'The kinds of member',
      topic: 'membership',
      kind: 'choice',
      purpose: 'Each kind of member has rights and responsibilities of its own, from a visitor up to a full member.',
      lead: 'Someone is',
      facts: [
        yesNo('voted-full', `the members voted them ${fullName}`, `they were never voted ${fullName}`),
        ...(reduced ? [yesNo('reduced', 'they were reduced for falling behind', 'they were never reduced')] : []),
        ...(isNew ? [yesNo('voted-new', 'the members voted them a new member', 'they were never voted a new member')] : []),
        ...(onTrial ? [yesNo('on-probation', 'they began a trial membership', 'they never began a trial membership')] : []),
        ...(friends ? [yesNo('voted-friend', `the members voted them ${friendName}`, `they were never voted ${friendName}`)] : []),
      ],
      outcomes: Object.entries(kinds).map(([id, label]) => ({ id, label })),
      cases: [
        ...(reduced ? [{ id: 'reduced', condition: all(holds('reduced')), outcome: 'reduced' }] : []),
        { id: 'full', condition: all(holds('voted-full')), outcome: 'full' },
        ...(isNew ? [{ id: 'new', condition: all(holds('voted-new')), outcome: 'new' }] : []),
        ...(onTrial ? [{ id: 'trial', condition: all(holds('on-probation')), outcome: 'trial' }] : []),
        ...(friends ? [{ id: 'friend', condition: all(holds('voted-friend')), outcome: 'friend' }] : []),
      ],
      otherwise: 'visitor',
      // Each with every step below it taken, and none above.
      examples: ((): ReturnType<typeof answer>[] => {
        const facts = (up: { full?: boolean; reduced?: boolean; new?: boolean; trial?: boolean; friend?: boolean }) => ({
          'voted-full': up.full === true,
          ...(reduced ? { reduced: up.reduced === true } : {}),
          ...(isNew ? { 'voted-new': up.new === true } : {}),
          ...(onTrial ? { 'on-probation': up.trial === true } : {}),
          ...(friends ? { 'voted-friend': up.friend === true } : {}),
        })
        return [
          answer('full', `Voted ${fullName} last year`, 'full', facts({ full: true, new: true, trial: true })),
          ...(reduced ? [answer('fell-behind', `${capitalize(fullName)} who missed four meetings in a row`, 'reduced', facts({ full: true, reduced: true, new: true, trial: true }))] : []),
          ...(isNew ? [answer('new', 'Voted a new member in May', 'new', facts({ new: true, trial: true }))] : []),
          ...(onTrial ? [answer('trial', 'Applied last week', 'trial', facts({ trial: true }))] : []),
          ...(friends ? [answer('friend', `A neighbor who helps out, voted ${friendName}`, 'friend', facts({ friend: true }))] : []),
          answer('passing-by', 'Someone passing by', 'visitor', facts({})),
        ]
      })(),
    }
    return {
      procedures: [],
      policies: [
        kindsOf,
        permission(
          { id: 'who-may-lead', title: 'Who may lead', topic: 'membership', purpose: 'Committees, offices and shared places are for those who have shown they will look after the group.', subject: 'A member', action: 'join a committee, serve as an officer, or hold a shared place' },
          [
            {
              requirement: { id: 'full', condition: all(among('kind', 'full')), reason: fullName === 'a full member' ? 'Only full members.' : `Only someone who is ${fullName}.` },
              facts: [choice('kind', 'the kind of member they are', kinds)],
              met: { kind: 'full' },
              no: [{ id: 'new', title: capitalize(kinds[isNew ? 'new' : onTrial ? 'trial' : 'visitor']), facts: { kind: isNew ? 'new' : onTrial ? 'trial' : 'visitor' } }],
            },
          ],
          { id: 'full-member', title: `${capitalize(fullName)} standing for secretary` }
        ),
        ...(friends
          ? [
              permission(
                { id: 'becoming-a-friend', title: 'Becoming a friend of the group', topic: 'membership', purpose: 'Friends support the group, often in kind, without its work or its vote.', subject: 'Someone', action: `become ${friendName}` },
                [
                  {
                    requirement: { id: 'voted', condition: all(holds('members-voted')), reason: 'The members vote a friend in at a meeting.' },
                    facts: [MEMBERS_VOTED],
                    met: { 'members-voted': true },
                    no: [{ id: 'not-yet', title: 'Not voted on yet', facts: { 'members-voted': false } }],
                  },
                ],
                { id: 'voted-in', title: 'A neighbor who gives compost, voted in' }
              ),
            ]
          : []),
      ],
      bylaws: {
        article: 'Membership',
        sections: [
          { id: 'the-kinds-of-member', title: 'The kinds of member', policy: 'the-kinds-of-member' },
          { id: 'who-may-lead', title: 'Who may lead', policy: 'who-may-lead' },
          ...(friends ? [{ id: 'becoming-a-friend', title: 'Becoming a friend of the group', policy: 'becoming-a-friend' }] : []),
        ],
      },
    }
  },
})

// The special rules of order: who has the floor, the chair in debate, the order of business.
const ORDER: Starter = asked({
  id: 'special-rules-of-order',
  stage: 'bylaws',
  title: 'Special rules of order',
  description: 'Where a small group sets aside Robert’s Rules: the chair taking part in debate, seeking the floor without standing, and the order its meetings go in.',
  topic: 'meetings',
  chapter: 'Meetings',
  questions: [
    { id: 'tie', kind: 'choice', label: 'Does the chair vote only to break a tie?', options: yesOrNo, value: 'yes' },
    {
      id: 'order',
      kind: 'rows',
      label: 'What order does a meeting go in?',
      columns: [{ id: 'item', label: 'Item' }],
      value: [
        { item: 'Introduction of new potential members' },
        { item: 'Reading and approval of minutes' },
        { item: 'Approval of the agenda' },
        { item: 'Reports of officers and standing committees' },
        { item: 'Special orders' },
        { item: 'Unfinished business and general orders' },
        { item: 'New business' },
      ],
      most: 20,
    },
  ],
  fill(answers) {
    const tie = answers.choice('tie') === 'yes'
    const taken: string[] = []
    const order = answers.rows('order').flatMap((row) => {
      if (!row.item?.trim()) return []
      const id = idFrom(row.item, taken, 'item')
      taken.push(id)
      return [{ id, label: row.item.trim().replace(/^./, (first) => first.toLowerCase()) }]
    })
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'having-the-floor', title: 'Having the floor', topic: 'meetings', purpose: 'Anyone can ask to speak without ceremony, and one person speaks at a time.', subject: 'A member', action: 'speak in debate' },
          [
            {
              requirement: { id: 'given', condition: all(holds('given-the-floor')), reason: 'A member seeks the floor by raising a hand or catching the chair’s eye; the chair gives it by saying their name, nodding or gesturing to them. Nobody has to stand.' },
              facts: [yesNo('given-the-floor', 'the chair gave them the floor', 'the chair has not given them the floor')],
              met: { 'given-the-floor': true },
              no: [{ id: 'interrupting', title: 'Talking over someone', facts: { 'given-the-floor': false } }],
            },
          ],
          { id: 'nodded', title: 'A raised hand, and a nod from the chair' }
        ),
        permission(
          { id: 'the-chair-in-debate', title: 'The chair in debate', topic: 'meetings', purpose: 'In a small group, the chair is a member too, and can say what they think.', subject: 'The chair', action: 'take part in debate on a motion' },
          [
            {
              requirement: { id: 'no-point-of-order', condition: all(fails('temporary-chair-asked')), reason: 'Unless a point of order asks for a temporary chair for that motion.' },
              facts: [yesNo('temporary-chair-asked', 'a point of order asked for a temporary chair for the motion', 'nobody asked for a temporary chair')],
              met: { 'temporary-chair-asked': false },
              no: [{ id: 'temporary', title: 'A member asks for a temporary chair', facts: { 'temporary-chair-asked': true } }],
            },
          ],
          { id: 'speaking', title: 'The chair speaks for a motion on the compost' }
        ),
        statement('the-chair-making-motions', 'The chair making motions', 'meetings', 'The chair is a member too, and can put a proposal of their own.', 'The chair {chair-motions}.', { terms: [either('chair-motions', 'Whether the chair may make and second motions', true, 'may make and second motions', 'neither makes nor seconds motions')] }),
        statement('the-order-of-business', 'The order of business', 'meetings', 'Every meeting goes the same way, so nobody has to ask what comes next.', 'A meeting goes in this order: {order}.', { terms: [listOf('order', 'The order of business', order)] }),
        ...(tie
          ? [
              permission(
                { id: 'when-the-chair-votes', title: 'When the chair votes', topic: 'voting', purpose: 'The chair keeps the meeting fair, and votes only when it is needed to decide.', subject: 'The chair', action: 'vote' },
                [
                  {
                    requirement: { id: 'tie', condition: all(holds('tied')), reason: 'The chair votes only to break a tie.' },
                    facts: [yesNo('tied', 'the vote is tied', 'the vote is not tied')],
                    met: { tied: true },
                    no: [{ id: 'not-tied', title: 'Eight for and three against', facts: { tied: false } }],
                  },
                ],
                { id: 'tied', title: 'Six for and six against' }
              ),
            ]
          : []),
      ],
      bylaws: {
        article: 'Rules of order',
        sections: [
          { id: 'having-the-floor', title: 'Having the floor', policy: 'having-the-floor' },
          { id: 'the-chair-in-debate', title: 'The chair in debate', policy: 'the-chair-in-debate' },
          { id: 'the-chair-making-motions', title: 'The chair making motions', policy: 'the-chair-making-motions' },
          { id: 'the-order-of-business', title: 'The order of business', policy: 'the-order-of-business' },
          ...(tie ? [{ id: 'when-the-chair-votes', title: 'When the chair votes', policy: 'when-the-chair-votes' }] : []),
        ],
      },
    }
  },
})

// Following a parent organization: keeping to its rules, and taking part in its work.
const PARENT: Starter = asked({
  id: 'following-a-parent',
  stage: 'bylaws',
  title: 'Following a parent organization',
  description: 'A group that keeps a parent organization’s land, or works under its license, keeps to its rules as well as its own and the law, and takes part in its work.',
  topic: 'other',
  chapter: 'Our parent organization',
  questions: [
    { id: 'parent', kind: 'text', label: 'Who is the parent organization?', value: 'the land trust' },
    { id: 'license', kind: 'text', label: 'What agreement with it does the group keep?', value: 'its license agreement' },
  ],
  fill(answers) {
    const parent = phrase(answers.text('parent'))
    const license = phrase(answers.text('license'))
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'keeping-to-the-rules-above', title: 'Keeping to the rules above the group’s own', topic: 'other', purpose: `The group keeps ${parent}’s land, so it keeps ${parent}’s rules as well as its own.`, subject: 'What the group does', verb: 'is', action: 'allowed' },
          [
            {
              requirement: { id: 'bylaws', condition: all(holds('keeps-the-bylaws')), reason: 'It keeps to these bylaws.' },
              facts: [yesNo('keeps-the-bylaws', 'it keeps to these bylaws', 'it goes against these bylaws')],
              met: { 'keeps-the-bylaws': true },
              no: [{ id: 'against-the-bylaws', title: 'A rule change made without a vote', facts: { 'keeps-the-bylaws': false } }],
            },
            {
              requirement: { id: 'license', condition: all(holds('keeps-the-license')), reason: `It keeps to every article of ${license} with ${parent}.` },
              facts: [yesNo('keeps-the-license', `it keeps to ${license}`, `it goes against ${license}`)],
              met: { 'keeps-the-license': true },
              no: [{ id: 'against-the-license', title: 'A locked gate on a public day', facts: { 'keeps-the-license': false } }],
            },
            {
              requirement: { id: 'lawful', condition: all(holds('lawful')), reason: 'It keeps to every city, state and federal law that applies.' },
              facts: [yesNo('lawful', 'it keeps to the law', 'it breaks the law')],
              met: { lawful: true },
              no: [{ id: 'unlawful', title: 'A fire on the paving', facts: { lawful: false } }],
            },
          ],
          { id: 'a-seed-swap', title: 'A seed swap, as the parent and the city allow' }
        ),
        statement('taking-part-in-the-parents-work', 'Taking part in the parent’s work', 'other', `The group is one of ${parent}’s, and shares its work.`, 'The group takes part in the efforts of {parent} to keep, promote and gain open green spaces for the public.', { terms: [words('parent', 'The parent organization', parent)] }),
      ],
      bylaws: { article: 'Our Mission', sections: [{ id: 'keeping-to-the-rules-above', title: 'Keeping to the rules above the group’s own', policy: 'keeping-to-the-rules-above' }] },
    }
  },
})

/** What a quorum is counted in: a percentage, or thirds, as two thirds is none. */
const QUORUM_UNITS = options({ percent: '%', thirds: 'thirds' })

const ON_THE_DAY = yesNo('on-the-set-day', 'it is on the regular day', 'it is on another day')

// The regular meeting: when it is held, who may take part, who comes to which meetings, and its quorum.
const REGULAR: Starter = asked({
  id: 'regular-meetings',
  stage: 'meeting',
  title: 'The regular meeting',
  description: 'When the members meet through the season, with a day to fall back on, who may take part, the meetings each role comes to, and how many make a quorum.',
  topic: 'meetings',
  chapter: 'Meetings',
  questions: [
    { id: 'often', kind: 'choice', label: 'How often is the regular meeting?', options: options(OFTEN_PICKED), value: 'monthly' },
    ...upFront(WHICH_MONTHS()).map((question): Question => (question.kind === 'choice' && question.id === 'year' ? { ...question, value: 'some' } : question)),
    ...WHEN_IT_MEETS({ week: 'second', day: 'monday' }),
    { id: 'fallback', kind: 'text', optional: true, label: 'When is it held if that day is inconvenient?', note: 'Leave it empty where there is no day to fall back on.', value: 'the following Sunday' },
    { id: 'quorum', kind: 'number', label: 'What share of the voting members makes a quorum?', note: 'In thirds, 2 is two thirds.', min: 1, max: 100, value: 30, units: { options: QUORUM_UNITS, value: 'percent' } },
    { id: 'executive', kind: 'number', more: true, label: 'How many of the executive committee must be among them?', min: 0, max: 20, value: 4 },
    { id: 'posted', kind: 'choice', more: true, label: 'Is notice of each one posted for the members?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
  ],
  reads: (handbook) => daySaid(handbook, 'example-regular-meetings'),
  fill(answers) {
    const regular = dayAnswered(answers, answers.choice('often') as RegularDay['often'])
    const fallback = phrase(answers.text('fallback'))
    const quorum = answers.number('quorum')
    // As a share: a percentage, or thirds, as two thirds is no percentage; never more than all of them.
    const [numerator, denominator] = answers.unit('quorum') === 'thirds' ? [Math.min(quorum, 3), 3] : [quorum, 100]
    const shareOf = numerator === denominator ? 'all' : denominator === 3 ? (numerator === 1 ? 'one third' : 'two thirds') : `${numerator}%`
    const enough = Math.ceil((numerator * 20) / denominator)
    const executive = answers.number('executive')
    const posted = answers.choice('posted') === 'yes'
    return {
      procedures: [],
      policies: [
        permission(
          {
            id: 'holding-the-regular-meeting',
            title: 'Holding the regular meeting',
            topic: 'meetings',
            purpose: 'Everyone knows when the members meet, and hears of it in time.',
            subject: 'A regular meeting',
            verb: 'is',
            action: 'held as it should be',
            // Said here alone, so that moving it is one change.
            notes: `The regular meeting is on ${dayWords(regular)}.`,
            terms: dayTerms('the members meet', regular),
          },
          [
            ...(regular.months
              ? [
                  {
                    requirement: { id: 'season', condition: all(holds('in-season')), reason: 'It is in one of the months that the regular meetings are in.' },
                    facts: [IN_SEASON],
                    met: { 'in-season': true },
                    no: [{ id: 'winter', title: 'A meeting out of season', facts: { 'in-season': false } }],
                  },
                ]
              : []),
            fallback
              ? {
                  requirement: { id: 'day', condition: { match: 'any' as const, tests: [holds('on-the-set-day'), holds('on-the-fallback-day')] }, reason: `It is on the regular day, or on ${fallback} if that day is inconvenient.` },
                  facts: [ON_THE_DAY, yesNo('on-the-fallback-day', `it is on ${fallback}, as the regular day was inconvenient`, `it is not on ${fallback}`)],
                  met: { 'on-the-set-day': true, 'on-the-fallback-day': false },
                  yes: [{ id: 'moved', title: 'Moved, as the day fell on a holiday', facts: { 'on-the-set-day': false, 'on-the-fallback-day': true } }],
                  no: [{ id: 'any-day', title: 'Called for another day', facts: { 'on-the-set-day': false } }],
                }
              : {
                  requirement: { id: 'day', condition: all(holds('on-the-set-day')), reason: 'It is on the regular day.' },
                  facts: [ON_THE_DAY],
                  met: { 'on-the-set-day': true },
                  no: [{ id: 'any-day', title: 'Called for another day', facts: { 'on-the-set-day': false } }],
                },
            ...(posted
              ? [
                  {
                    requirement: { id: 'notice', condition: all(holds('notice-posted')), reason: 'Notice of it is posted for the members.' },
                    facts: [yesNo('notice-posted', 'notice of it was posted', 'no notice was posted')],
                    met: { 'notice-posted': true },
                    no: [{ id: 'unannounced', title: 'Nobody was told', facts: { 'notice-posted': false } }],
                  },
                ]
              : []),
          ],
          { id: 'on-its-day', title: posted ? 'A meeting on its day, notice posted' : 'A meeting on its day' }
        ),
        permission(
          { id: 'taking-part-in-a-meeting', title: 'Taking part in a meeting', topic: 'meetings', purpose: 'The members’ meetings are open: anyone can come and be heard.', subject: 'A visitor', action: 'take part in a meeting' },
          [
            {
              requirement: { id: 'rules', condition: all(holds('follows-posted-rules')), reason: 'They keep to the posted rules.' },
              facts: [yesNo('follows-posted-rules', 'they keep to the posted rules', 'they break the posted rules')],
              met: { 'follows-posted-rules': true },
              no: [{ id: 'shouting', title: 'Shouting down a speaker', facts: { 'follows-posted-rules': false } }],
            },
          ],
          { id: 'neighbor', title: 'A neighbor speaks to the members' }
        ),
        {
          id: 'meetings-each-role-attends',
          title: 'The meetings each role attends',
          topic: 'meetings',
          kind: 'choice',
          purpose: 'The meetings are shared out, so no one is at all of them, and every committee has someone from the top.',
          lead: 'They attend',
          facts: [choice('role', 'their role', { chair: 'the chair', 'vice-chair': 'the vice-chair', head: 'a committee head', officer: 'another officer', full: 'a full member', new: 'a new member', other: 'anyone else' })],
          outcomes: [
            { id: 'five', label: 'the regular meeting, the executive committee’s, and half the committees’, dividing them with the other of the chair and vice-chair' },
            { id: 'three', label: 'the regular meeting, the executive committee’s, and their own committee’s' },
            { id: 'two-executive', label: 'the regular meeting and the executive committee’s' },
            { id: 'two', label: 'the regular meeting and one committee’s' },
            { id: 'one', label: 'the regular meeting' },
            { id: 'unsaid', label: 'whatever meetings they choose' },
          ],
          cases: [
            { id: 'chairs', condition: all(among('role', 'chair', 'vice-chair')), outcome: 'five' },
            { id: 'heads', condition: all(among('role', 'head')), outcome: 'three' },
            { id: 'officers', condition: all(among('role', 'officer')), outcome: 'two-executive' },
            { id: 'full', condition: all(among('role', 'full')), outcome: 'two' },
            { id: 'new', condition: all(among('role', 'new')), outcome: 'one' },
          ],
          otherwise: 'unsaid',
          examples: [
            answer('chair', 'The chair', 'five', { role: 'chair' }),
            answer('head', 'A committee head', 'three', { role: 'head' }),
            answer('treasurer', 'The treasurer', 'two-executive', { role: 'officer' }),
            answer('full', 'A full member', 'two', { role: 'full' }),
            answer('new', 'A new member', 'one', { role: 'new' }),
            answer('friend', 'A friend of the group', 'unsaid', { role: 'other' }),
          ],
        },
        permission(
          { id: 'a-quorum', title: 'A quorum of the members', topic: 'meetings', purpose: 'Decisions are made by enough of the members to speak for everyone.', subject: 'A meeting of the members', verb: 'is', action: 'quorate' },
          [
            {
              requirement: { id: 'share', condition: all(share('members-present', 'at-least', numerator, denominator, 'voting-members')), reason: `A quorum is ${shareOf} of the voting members.` },
              facts: [MEMBERS_PRESENT, VOTING_MEMBERS],
              // As many of twenty as it takes, whatever share that is; and one fewer.
              met: { 'members-present': enough, 'voting-members': 20 },
              no: [{ id: 'too-few', title: `${enough - 1} of twenty on a rainy night`, facts: { 'members-present': enough - 1 } }],
            },
            ...(executive > 0
              ? [
                  {
                    requirement: { id: 'executive', condition: all(atLeast('executive-present', executive)), reason: `At least ${executive} of them from the executive committee.` },
                    facts: [count('executive-present', 'the number of the executive committee present')],
                    met: { 'executive-present': executive },
                    no: [{ id: 'no-executive', title: 'None of the executive committee', facts: { 'executive-present': 0 } }],
                  },
                ]
              : []),
          ],
          { id: 'enough', title: `${enough} of twenty, the executive among them` }
        ),
      ],
      bylaws: {
        article: 'Meetings',
        sections: [
          { id: 'holding-the-regular-meeting', title: 'Holding the regular meeting', policy: 'holding-the-regular-meeting' },
          { id: 'taking-part-in-a-meeting', title: 'Taking part in a meeting', policy: 'taking-part-in-a-meeting' },
          { id: 'meetings-each-role-attends', title: 'The meetings each role attends', policy: 'meetings-each-role-attends' },
          { id: 'a-quorum', title: 'A quorum of the members', policy: 'a-quorum' },
        ],
      },
    }
  },
})

// The executive committee: its veto, what it decides, its quorum, nominations, absences, vacancies and removal.
const EXECUTIVE: Starter = asked({
  id: 'executive-body',
  stage: 'officers',
  title: 'The executive committee’s part',
  description: 'What the executive committee decides and what the members do, its veto, its quorum, nominations for it, an officer who misses meetings, filling a vacancy, and removing someone from it.',
  topic: 'officers',
  chapter: 'Officers',
  questions: [
    { id: 'veto', kind: 'number', label: 'What share of the executive committee can veto a decision of the members?', note: 'None, for no veto.', unit: '%', min: 0, max: 100, value: 75 },
    { id: 'quorum', kind: 'number', label: 'How many of the executive committee make a quorum?', min: 1, max: 30, value: 5 },
    { id: 'officers', kind: 'number', more: true, label: 'How many of them must be officers?', min: 0, max: 10, value: 2 },
    { id: 'nominations', kind: 'text', optional: true, label: 'At which meeting are candidates nominated?', note: 'Leave it empty where they can be nominated at any meeting.', value: 'the September meeting' },
    { id: 'seconded', kind: 'choice', more: true, label: 'Is a nomination seconded?', options: options({ yes: 'Yes, by another voting member', no: 'No' }), value: 'yes' },
    { id: 'absences', kind: 'number', more: true, label: 'After how many meetings missed in a row may an officer be asked to step down?', min: 1, max: 12, value: 3 },
    { id: 'attendance', kind: 'number', more: true, label: 'What share of the meetings does an officer come to, to stay in office?', note: 'With 0, missing them in a row is all that counts.', unit: '%', min: 0, max: 100, value: 0 },
    { id: 'absence', kind: 'choice', more: true, label: 'What does missing meetings do to an officer?', options: options({ asked: 'They may be asked to step down, once told in writing', standing: 'They are no longer an officer in good standing' }), value: 'asked' },
    { id: 'nominee-standing', kind: 'choice', more: true, label: 'Is a nominee in good standing, nominated by a member in good standing?', options: options({ yes: 'Yes', no: 'Not necessarily' }), value: 'no' },
    { id: 'vacancy', kind: 'choice', more: true, label: 'When is someone elected to an office between elections?', options: options({ told: 'When it falls vacant: the members are told, and elect someone at the next meeting', empty: 'Whenever an office is empty, or held by someone never voted in: at the next meeting' }), value: 'told' },
    { id: 'decides', kind: 'choice', more: true, label: 'How does the group say who decides what?', options: options({ kinds: 'Policy is for the members, and running things for the executive committee', lists: 'In lists of its own' }), value: 'kinds' },
    { id: 'members-decide', kind: 'text', lines: 4, optional: true, more: true, when: { question: 'decides', is: ['lists'] }, label: 'What do the members decide? One to a line.', example: 'Amending the bylaws', value: '' },
    { id: 'executive-decides', kind: 'text', lines: 4, optional: true, more: true, when: { question: 'decides', is: ['lists'] }, label: 'What does the executive committee decide? One to a line.', example: 'Assigning plots, or lockers', value: '' },
    {
      id: 'anything-else',
      kind: 'choice',
      more: true,
      when: { question: 'decides', is: ['lists'] },
      label: 'Who decides anything else?',
      options: options({ executive: 'The executive committee', members: 'The members', asks: 'The executive committee, which says whether it is for the members to vote on' }),
      value: 'executive',
    },
  ],
  fill(answers) {
    const veto = answers.number('veto')
    const quorum = answers.number('quorum')
    const officers = answers.number('officers')
    const nominating = phrase(answers.text('nominations'))
    const absences = answers.number('absences')
    const attendance = answers.number('attendance')
    // What each decides, one to a line, as the group lists it; and what neither list names.
    const taken = ['other']
    const listed = (id: string) =>
      answers
        .text(id)
        .split(/\n|;/)
        .map((line) => phrase(line.replace(/^[-*•\s]+/, '')))
        .filter(Boolean)
        .slice(0, 20)
        .map((line) => {
          const kind = idFrom(line.slice(0, 40), taken, 'decision')
          taken.push(kind)
          return { id: kind, label: line.replace(/^./, (first) => first.toLowerCase()) }
        })
    const byMembers = answers.choice('decides') === 'lists' ? listed('members-decide') : []
    const byExecutive = answers.choice('decides') === 'lists' ? listed('executive-decides') : []
    const otherwise = answers.choice('anything-else')
    const whoDecides: ChoicePolicy =
      byMembers.length + byExecutive.length === 0
        ? {
            id: 'who-decides-what',
            title: 'Who decides what',
            topic: 'voting',
            kind: 'choice',
            purpose: 'The members decide the group’s policy; the executive committee runs it.',
            lead: 'A decision is made by',
            facts: [choice('decision-kind', 'what is being decided', { policy: 'a policy issue', administration: 'the running of the group, within its policies' })],
            outcomes: [
              { id: 'membership', label: 'the members, by vote at a meeting', authority: 'membership' },
              { id: 'executive', label: 'the executive committee', authority: 'executive' },
            ],
            cases: [{ id: 'policy', condition: all(among('decision-kind', 'policy')), outcome: 'membership' }],
            otherwise: 'executive',
            examples: [answer('dues', 'Raising the dues', 'membership', { 'decision-kind': 'policy' }), answer('hose', 'Buying a new hose within the budget', 'executive', { 'decision-kind': 'administration' })],
          }
        : {
            id: 'who-decides-what',
            title: 'Who decides what',
            topic: 'voting',
            kind: 'choice',
            purpose: 'Everyone knows who decides what, and who only recommends.',
            lead: 'A decision is made by',
            facts: [choice('decision-kind', 'what is being decided', { ...Object.fromEntries([...byMembers, ...byExecutive].map(({ id, label }) => [id, label])), other: 'anything else' })],
            outcomes: [
              { id: 'membership', label: 'the members, by vote at a meeting', authority: 'membership' },
              { id: 'executive', label: 'the executive committee', authority: 'executive' },
              ...(otherwise === 'asks' ? [{ id: 'asks', label: 'the executive committee, which says whether it is for the members to vote on' }] : []),
            ],
            cases: [
              ...(byMembers.length > 0 ? [{ id: 'members', condition: all(among('decision-kind', ...byMembers.map(({ id }) => id))), outcome: 'membership' }] : []),
              ...(byExecutive.length > 0 ? [{ id: 'executive', condition: all(among('decision-kind', ...byExecutive.map(({ id }) => id))), outcome: 'executive' }] : []),
            ],
            otherwise: otherwise === 'members' ? 'membership' : otherwise,
            examples: [
              ...[byMembers[0], byExecutive[0]].flatMap((listed, index) => (listed ? [answer(listed.id, capitalize(listed.label), index === 0 ? 'membership' : 'executive', { 'decision-kind': listed.id })] : [])),
              answer('something-else', 'Something neither list names', otherwise === 'members' ? 'membership' : otherwise, { 'decision-kind': 'other' }),
            ],
          }
    const emptied = answers.choice('vacancy') === 'empty'
    const policies: Policy[] = [
      whoDecides,
      ...(veto > 0
        ? [
            permission(
              { id: 'vetoing-a-decision', title: 'Vetoing a decision of the members', topic: 'voting', purpose: 'The executive committee can stop a decision that would harm the group, but only nearly all together.', subject: 'The executive committee', action: 'veto a decision of the members' },
              [
                {
                  requirement: { id: 'share', condition: all(share('votes-for', 'at-least', veto, 100, 'executive-members')), reason: `A veto takes ${veto}% of the executive committee.` },
                  facts: [VOTES_FOR, count('executive-members', 'the number on the executive committee')],
                  met: { 'votes-for': Math.ceil((8 * veto) / 100), 'executive-members': 8 },
                  no: [{ id: 'too-few', title: 'One fewer than it takes', facts: { 'votes-for': Math.ceil((8 * veto) / 100) - 1 } }],
                },
              ],
              { id: 'enough', title: 'Nearly all of them' }
            ),
          ]
        : []),
      permission(
        { id: 'a-quorum-of-the-executive', title: 'A quorum of the executive committee', topic: 'meetings', purpose: 'The executive committee decides with enough of it there, officers among them.', subject: 'A meeting of the executive committee', verb: 'is', action: 'quorate' },
        [
          {
            requirement: { id: 'enough', condition: all(atLeast('present', quorum)), reason: `At least ${quorum} of the executive committee.` },
            facts: [count('present', 'the number of the executive committee present')],
            met: { present: quorum },
            no: [{ id: 'too-few', title: 'One short', facts: { present: quorum - 1 } }],
          },
          ...(officers > 0
            ? [
                {
                  requirement: { id: 'officers', condition: all(atLeast('officers-present', officers)), reason: `At least ${officers} of them officers.` },
                  facts: [count('officers-present', 'the number of officers present')],
                  met: { 'officers-present': officers },
                  no: [{ id: 'no-officers', title: 'Committee heads only', facts: { 'officers-present': 0 } }],
                },
              ]
            : []),
        ],
        { id: 'enough', title: 'Enough there, officers among them' }
      ),
      orAlways(permission(
        { id: 'nominating-a-candidate', title: 'Nominating a candidate', topic: 'officers', purpose: 'Anyone voting can put a name forward, with someone else’s support, when everyone expects it.', subject: 'A nomination for the executive committee', action: 'stand' },
        [
          ...(nominating
            ? [
                {
                  requirement: { id: 'when', condition: all(holds('at-the-nominating-meeting')), unless: all(holds('for-a-vacancy')), reason: `Nominations are made at ${nominating}; for a vacancy, at the next meeting.` },
                  facts: [yesNo('at-the-nominating-meeting', `it was made at ${nominating}`, 'it was made at another time'), yesNo('for-a-vacancy', 'it is for a vacancy, at the next meeting after it', 'it is not for a vacancy')],
                  met: { 'at-the-nominating-meeting': true, 'for-a-vacancy': false },
                  yes: [{ id: 'vacancy', title: 'For a vacancy, at the next meeting', facts: { 'at-the-nominating-meeting': false, 'for-a-vacancy': true } }],
                  no: [{ id: 'early', title: 'Made a month early', facts: { 'at-the-nominating-meeting': false } }],
                },
              ]
            : []),
          ...(answers.choice('seconded') === 'yes'
            ? [
                {
                  requirement: { id: 'seconded', condition: all(holds('seconded')), reason: 'Another voting member seconds it.' },
                  facts: [yesNo('seconded', 'another voting member seconded it', 'nobody seconded it')],
                  met: { seconded: true },
                  no: [{ id: 'unseconded', title: 'Nobody seconded it', facts: { seconded: false } }],
                },
              ]
            : []),
          ...(answers.choice('nominee-standing') === 'yes'
            ? [
                {
                  requirement: { id: 'standing', condition: all(holds('candidate-may-serve'), holds('nominated')), reason: 'The nominee is a member in good standing, nominated by one, themselves or another.' },
                  facts: [answeredBy('who-may-serve', yesNo('candidate-may-serve', 'the candidate may serve as an officer', 'the candidate may not serve as an officer')), yesNo('nominated', 'a member in good standing nominated them', 'nobody in good standing did')],
                  met: { 'candidate-may-serve': true, nominated: true },
                  no: [{ id: 'behind', title: 'A nominee behind on their dues', facts: { 'candidate-may-serve': false } }],
                },
              ]
            : []),
        ],
        { id: 'nominated', title: 'Nominated, and seconded' }
      )),
      answers.choice('absence') === 'standing'
        ? permission(
            { id: 'an-officer-in-good-standing', title: 'An officer in good standing', topic: 'officers', purpose: 'Those who lead the group are there to lead it.', subject: 'An officer', action: 'stay in good standing as an officer' },
            [
              ...(attendance > 0
                ? [
                    {
                      requirement: { id: 'attended', condition: all(share('meetings-attended', 'at-least', attendance, 100, 'meetings-held')), reason: `They come to at least ${attendance}% of the meetings.` },
                      facts: [count('meetings-attended', 'the number of meetings they came to'), count('meetings-held', 'the number of meetings held while they served')],
                      met: { 'meetings-attended': 10, 'meetings-held': 10 },
                      no: [{ id: 'seldom', title: 'Seldom there', facts: { 'meetings-attended': Math.max(0, Math.ceil(attendance / 10) - 1) } }],
                    },
                  ]
                : []),
              {
                requirement: { id: 'not-away', condition: all(lessThan('meetings-missed-in-a-row', absences)), reason: absences > 1 ? `They miss no more than ${absences - 1} in a row.` : 'They miss none.' },
                facts: [MISSED_IN_A_ROW],
                met: { 'meetings-missed-in-a-row': 0 },
                no: [{ id: 'away', title: absences > 1 ? `Missed ${absences} in a row` : 'Missed one', facts: { 'meetings-missed-in-a-row': absences } }],
              },
            ],
            { id: 'there', title: 'At every meeting' }
          )
        : permission(
        { id: 'asking-an-officer-to-step-down', title: 'Asking an officer to step down', topic: 'officers', purpose: 'An office is a duty to be there; one left empty in practice can be filled by someone who will be.', subject: 'An officer', action: 'be asked to step down' },
        [
          attendance > 0
            ? {
                requirement: {
                  id: 'missed',
                  condition: { match: 'any' as const, tests: [atLeast('meetings-missed-in-a-row', absences), share('meetings-attended', 'less-than', attendance, 100, 'meetings-held')] },
                  reason: `Only after missing ${absences} meetings in a row, or coming to less than ${attendance}% of them.`,
                },
                facts: [MISSED_IN_A_ROW, count('meetings-attended', 'the number of meetings they came to, or were excused from'), count('meetings-held', 'the number of meetings held this year')],
                met: { 'meetings-missed-in-a-row': absences, 'meetings-attended': 8, 'meetings-held': 8 },
                yes: [{ id: 'often-away', title: 'Seldom there, though never long away', facts: { 'meetings-missed-in-a-row': 1, 'meetings-attended': Math.max(0, Math.ceil((attendance * 8) / 100) - 1) } }],
                no: [{ id: 'one-missed', title: absences > 1 ? `Missed ${absences - 1} in a row` : 'Missed none', facts: { 'meetings-missed-in-a-row': absences - 1 } }],
              }
            : {
                requirement: { id: 'missed', condition: all(atLeast('meetings-missed-in-a-row', absences)), reason: `Only after missing ${absences} meetings in a row.` },
                facts: [MISSED_IN_A_ROW],
                met: { 'meetings-missed-in-a-row': absences },
                no: [{ id: 'one-missed', title: absences > 1 ? `Missed ${absences - 1} in a row` : 'Missed none', facts: { 'meetings-missed-in-a-row': absences - 1 } }],
              },
          {
            requirement: { id: 'told', condition: all(holds('told-in-writing')), reason: 'They are told so, in writing.' },
            facts: [yesNo('told-in-writing', 'they were told in writing', 'nobody told them in writing')],
            met: { 'told-in-writing': true },
            no: [{ id: 'untold', title: 'Nobody wrote to them', facts: { 'told-in-writing': false } }],
          },
        ],
        { id: 'absent', title: 'Missed meeting after meeting, and written to' }
      ),
      emptied
        ? permission(
            { id: 'electing-to-a-vacancy', title: 'Filling a vacancy on the executive committee', topic: 'officers', purpose: 'An office left empty, or held by someone not elected, is filled at once.', subject: 'An election to fill an office', action: 'be held' },
            [
              {
                requirement: { id: 'empty', condition: all(holds('office-empty'), holds('elected-at-next-meeting')), reason: 'An office is empty, or held by someone never voted in, and the election is at the next meeting.' },
                facts: [yesNo('office-empty', 'an office is empty, or held by someone not voted in', 'every office is held by someone voted in'), yesNo('elected-at-next-meeting', 'it is at the next meeting', 'it is not at the next meeting')],
                met: { 'office-empty': true, 'elected-at-next-meeting': true },
                no: [{ id: 'all-held', title: 'Every office held by someone voted in', facts: { 'office-empty': false } }],
              },
            ],
            { id: 'stepped-down', title: 'The secretary stepped down' }
          )
        : permission(
            { id: 'electing-to-a-vacancy', title: 'Filling a vacancy on the executive committee', topic: 'officers', purpose: 'A vacancy is filled openly, and soon.', subject: 'A vacancy on the executive committee', verb: 'is', action: 'filled as it should be' },
            [
              {
                requirement: { id: 'told', condition: all(holds('members-notified'), holds('elected-at-next-meeting')), reason: 'The members are told of it, and someone is nominated and elected at the next meeting.' },
                facts: [yesNo('members-notified', 'the members were told of the vacancy', 'the members were not told'), yesNo('elected-at-next-meeting', 'someone was elected at the next meeting', 'nobody was elected at the next meeting')],
                met: { 'members-notified': true, 'elected-at-next-meeting': true },
                no: [{ id: 'appointed', title: 'Appointed quietly by the chair', facts: { 'members-notified': false } }],
              },
            ],
            { id: 'elected', title: 'Told, and elected at the next meeting' }
          ),
      statement('removing-from-office', 'Removing someone from the executive committee', 'officers', 'Nobody is removed from office without a fair process, set out beforehand.', '{removal-set-by} sets out how a member of the executive committee is removed from office.', { terms: [words('removal-set-by', 'Who sets out how someone is removed', 'The executive committee')] }),
    ]
    return {
      procedures: [],
      policies,
      bylaws: {
        article: 'Officers',
        sections: [
          { id: 'who-decides-what', title: 'Who decides what', policy: 'who-decides-what' },
          ...(veto > 0 ? [{ id: 'vetoing-a-decision', title: 'Vetoing a decision of the members', policy: 'vetoing-a-decision' }] : []),
          { id: 'a-quorum-of-the-executive', title: 'A quorum of the executive committee', policy: 'a-quorum-of-the-executive' },
          { id: 'nominating-a-candidate', title: 'Nominating a candidate', policy: 'nominating-a-candidate' },
          answers.choice('absence') === 'standing'
            ? { id: 'an-officer-in-good-standing', title: 'An officer in good standing', policy: 'an-officer-in-good-standing' }
            : { id: 'asking-an-officer-to-step-down', title: 'Asking an officer to step down', policy: 'asking-an-officer-to-step-down' },
          { id: 'electing-to-a-vacancy', title: 'Filling a vacancy on the executive committee', policy: 'electing-to-a-vacancy' },
          { id: 'removing-from-office', title: 'Removing someone from the executive committee', policy: 'removing-from-office' },
        ],
      },
    }
  },
})

// The committees there are, and those the members added.
const COMMITTEE_LIST: Starter = asked({
  id: 'the-committee-list',
  stage: 'committees',
  title: 'The committees there are',
  description: 'The organization committees, which the bylaws name because the members elect their heads to the executive committee; and the member committees, which the members create by a vote, in a policy they adopt.',
  topic: 'meetings',
  chapter: LIST_CHAPTER,
  questions: [
    { id: 'standing', kind: 'rows', label: 'Which are the organization committees, whose heads sit on the executive committee?', columns: [{ id: 'name', label: 'Committee', who: 'committees' }], value: [{ name: 'Membership' }, { name: 'Events' }, { name: 'Operations and Maintenance' }], most: 20 },
    { id: 'added', kind: 'rows', label: 'Which are the member committees, created by a vote?', note: 'Their heads have no seat, and each chooses its own.', columns: [{ id: 'name', label: 'Committee', who: 'committees' }], value: [{ name: 'Fundraising' }], most: 20 },
  ],
  fill(answers) {
    const listed = (rows: readonly Readonly<Record<string, string>>[]) => {
      const taken: string[] = []
      return rows.flatMap((row) => {
        if (!row.name?.trim()) return []
        const id = idFrom(row.name, taken, 'committee')
        taken.push(id)
        return [{ id, label: row.name.trim() }]
      })
    }
    const added = listed(answers.rows('added'))
    return {
      procedures: [],
      policies: [
        statement('the-committees', 'The committees', 'meetings', 'Everyone knows which committees there are, and who answers for each.', 'The organization committees are {committees}. Each has a head, whom the members elect, and who sits on the executive committee.', { terms: [listOf('committees', 'The organization committees', listed(answers.rows('standing')))] }),
        ...(added.length > 0
          ? [
              statement('committees-the-members-created', LIST_CHAPTER, 'meetings', 'Everyone knows which committees there are, and starting another takes no change to the bylaws.', 'Besides the organization committees, the members have created these, each by a majority vote: {added}. Each chooses its own head, who is not a member of the executive committee.', {
                terms: [listOf('added', 'The committees the members created', added)],
              }),
            ]
          : []),
      ],
      bylaws: {
        article: 'Committees',
        sections: [{ id: 'the-committees', title: 'The committees', policy: 'the-committees' }],
      },
      adoptedBy: 'membership',
    }
  },
})

// Dues: what they are, how they can be paid, when they are collected, when a newcomer’s are due, and what a newcomer pays.
const DUES: Starter = asked({
  id: COLLECTING,
  stage: 'running',
  title: 'Collecting the dues',
  description: 'What the dues are, how they can be paid, once a year or in parts, when they are collected, how long a newcomer has before theirs are due, what someone joining late in the season pays, and who keeps the record of who has paid.',
  topic: 'money',
  chapter: 'Dues',
  // Where the documents say already whose it is, what they say stays.
  shares: [DUES_KEPT_BY],
  // Written since: documents from before have all of the rest, and one where nobody can read the month has none.
  besides: [HOW_THEY_ARE_PAID],
  questions: [
    YEAR_ASKED,
    ...WAYS_ASKED,
    { id: 'grace', kind: 'number', label: 'How long after joining are a newcomer’s dues due?', unit: 'days', min: 1, max: 180, value: 30 },
    { id: 'season', kind: 'text', label: 'Joining when does a newcomer pay full dues, rather than half?', value: 'between March and September', when: { question: 'ways', is: ['yearly'] } },
    { ...WHO_KEEPS_IT, label: 'Who collects the dues, and keeps the record of who has paid?', note: `${WHO_KEEPS_IT.note} Where your documents say whose the record is already, what they say stays.` },
  ],
  reads: duesSaid,
  has: (handbook) => ({ ways: waysBesides(handbook) }),
  lacks: saysNoWay,
  settles: saidOnce,
  fill(answers, known) {
    const ways = waysFrom(answers, known)
    const { yearly, parts } = kindsOf(ways)
    const month = onceIn(ways, answers)
    const whoKeepsIt = capitalize(phrase(answers.text(WHO_KEEPS_IT.id)))
    const grace = answers.number('grace')
    const season = phrase(answers.text('season'))
    const inParts = parts ? '; or, in parts, each part that is left, from the month they join on' : ''
    return {
      procedures: [
        {
          id: 'collecting-the-dues',
          title: 'Collecting the dues',
          purpose: 'So the dues come in when memberships are renewed, and a newcomer knows what they owe and when.',
          trigger: `${yearly ? `${capitalize(month)}, ${parts ? 'a month with a part to pay, ' : ''}` : 'A month with a part to pay, '}or someone joins`,
          outcome: parts ? 'Every member has paid what is due, or arranged to' : 'Every member has paid, or arranged to',
          steps: [
            ...(takesAsking(ways) ? [{ id: 'ways', actor: whoKeepsIt, action: ways.length > 1 ? 'asks each member how they will pay, and writes it down' : 'tells each member how the dues are paid', policies: [{ policy: HOW_THEY_ARE_PAID }] }] : []),
            {
              id: 'collect',
              actor: whoKeepsIt,
              action: !parts ? `collects every member’s dues in ${month}` : yearly ? `collects every member’s dues in ${month} or, from whoever pays in parts, each part in its month` : 'collects each part from every member in its month',
              policies: [{ policy: 'collecting-dues', otherwise: 'Agree another time with them.' }],
            },
            { id: 'newcomer', actor: whoKeepsIt, action: 'collects a newcomer’s dues once they are due', policies: [{ policy: 'when-dues-are-due', otherwise: 'Wait until they are due.' }] },
            { id: 'how-much', actor: whoKeepsIt, action: 'tells the newcomer how much they pay', policies: [{ policy: 'what-a-newcomer-pays' }] },
            { id: 'record', actor: whoKeepsIt, action: 'writes down who has paid, and shows it to nobody but the member it is about', policies: [{ policy: DUES_KEPT_BY }] },
          ],
        },
      ],
      policies: [
        recordOfDues(answers.text(WHO_KEEPS_IT.id)),
        ...whatDuesAre(answers, known),
        ...(isWritten(ways, known) ? [howDuesArePaid(ways)] : []),
        permission(
          { id: 'collecting-dues', title: 'Collecting dues', topic: 'money', purpose: parts ? 'Dues come in when everybody expects them, and nobody is asked for a part before its month.' : 'Dues come in at the start of the season, when memberships are renewed.', subject: 'A member’s dues', verb: 'are', action: 'collected as they should be' },
          [
            {
              requirement: { id: 'month', condition: { match: 'any' as const, tests: [holds('in-collection-month'), holds('arranged-otherwise')] }, reason: `${yearly ? `Dues are collected in ${month}${parts ? ' and, where they are paid in parts, each part in its month' : ''}` : 'Each part is collected in its month'}, unless other arrangements are made.` },
              facts: [yesNo('in-collection-month', yearly ? `they are collected in ${month}${parts ? ' or, where they are paid in parts, each part in its month' : ''}` : 'each part is collected in its month', 'they are collected in another month'), yesNo('arranged-otherwise', 'other arrangements were made', 'no other arrangements were made')],
              met: { 'in-collection-month': true, 'arranged-otherwise': false },
              yes: [{ id: 'arranged', title: 'Paid later, as agreed', facts: { 'in-collection-month': false, 'arranged-otherwise': true } }],
              no: [{ id: 'out-of-the-blue', title: parts ? 'Asked for a part before its month' : 'Asked for out of the blue in June', facts: { 'in-collection-month': false } }],
            },
          ],
          { id: 'on-time', title: yearly ? `Paid in ${month}` : 'A part, paid in its month' }
        ),
        permission(
          { id: 'when-dues-are-due', title: 'When a newcomer’s dues are due', topic: 'money', purpose: 'A newcomer has time to change their mind before paying.', subject: 'A newcomer’s dues', verb: 'are', action: 'due' },
          [
            {
              requirement: { id: 'grace', condition: all(atLeast('days-since-joining', grace)), reason: `${capitalize(days(grace))} after joining${parts ? ', and no part of them before that' : ''}.` },
              facts: [duration('days-since-joining', 'the time since they joined', 'days')],
              met: { 'days-since-joining': grace },
              no: [{ id: 'too-soon', title: 'Joined only just', facts: { 'days-since-joining': grace - 1 } }],
            },
          ],
          { id: 'a-while', title: `${capitalize(days(grace))} on` }
        ),
        {
          id: 'what-a-newcomer-pays',
          title: 'What a newcomer pays',
          topic: 'money',
          kind: 'choice',
          purpose: 'Someone joining late in the season pays only for the part of the year that is left.',
          lead: 'A newcomer pays',
          // In parts, what is left of the year is the parts that are left of it, whenever they joined.
          ...(yearly
            ? {
                facts: [yesNo('joined-in-season', `they joined ${season}`, 'they joined later in the year')],
                outcomes: [
                  { id: 'full', label: `full dues, for the year${inParts}` },
                  { id: 'half', label: `half, for the rest of the year${inParts}` },
                ],
                cases: [{ id: 'in-season', condition: all(holds('joined-in-season')), outcome: 'full' }],
                otherwise: 'half',
                examples: [answer('may', 'Joined in May', 'full', { 'joined-in-season': true }), answer('november', 'Joined in November', 'half', { 'joined-in-season': false })],
              }
            : { facts: [], outcomes: [{ id: 'parts', label: 'each part from the month they join on' }], cases: [], otherwise: 'parts', examples: [answer('may', 'Joined in May', 'parts', {})] }),
        },
      ],
    }
  },
})

// The grounds: what the space allows, what is left behind, and planting in shared ground.
const GROUNDS: Starter = asked({
  id: 'the-grounds',
  stage: 'running',
  title: 'Rules for the grounds',
  description: 'What the space allows, what happens to things left in it, and who agrees to planting in its shared ground.',
  topic: 'spaces',
  chapter: 'The space',
  questions: [
    { id: 'warnings', kind: 'number', label: 'How many warnings does someone get before what they left is removed?', min: 0, max: 10, value: 3 },
    { id: 'planting', kind: 'text', who: true, label: 'Who agrees to planting in the shared ground?', value: 'the full members' },
    {
      id: 'keeps',
      kind: 'several',
      more: true,
      label: 'What do the rules of the space ask?',
      options: options({ clean: 'No litter', honest: 'No stealing', sober: 'No alcohol or illegal substances', quiet: 'No loud music or noise', kind: 'Respect for everyone' }),
      value: ['clean', 'honest', 'sober', 'quiet', 'kind'],
    },
    { id: 'smoking', kind: 'choice', more: true, label: 'Is smoking or vaping kept out of the space?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
    { id: 'drugs', kind: 'choice', more: true, label: 'Are drugs, gambling and illegal plants a rule of their own?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const smoking = answers.choice('smoking') === 'yes'
    const drugs = answers.choice('drugs') === 'yes'
    const keeps = answers.several('keeps')
    const warnings = answers.number('warnings')
    const planting = phrase(answers.text('planting'))
    return {
      procedures: [
        {
          id: 'walking-the-grounds',
          title: 'Walking the grounds',
          purpose: 'So the space stays as the members agreed it should be.',
          trigger: 'Each week of the season',
          outcome: 'The space is as it should be, or someone is dealing with it',
          steps: [
            { id: 'rules', actor: 'Whoever is opening', action: 'asks anyone breaking the rules of the space to stop', policies: [{ policy: 'what-the-space-allows', otherwise: 'Ask them to stop, or to leave.' }] },
            { id: 'left', actor: 'The members', action: 'decide what to do with things left behind', policies: [{ policy: 'things-left-behind', otherwise: 'Warn whoever left it again.' }] },
            { id: 'planting', actor: 'Whoever plants', action: 'plants in the shared ground only as agreed', policies: [{ policy: 'planting-in-shared-ground', otherwise: 'Ask first.' }] },
          ],
        },
      ],
      policies: [
        orAlways(permission(
          { id: 'what-the-space-allows', title: 'What the space allows', topic: 'conduct', purpose: 'The space is clean, safe, quiet and kind, for the members and for the neighbors.', subject: 'Something done in the space', verb: 'is', action: 'allowed' },
          [
            ...(keeps.includes('clean')
              ? [
                  {
                    requirement: { id: 'clean', condition: all(fails('litter')), reason: 'No dumping or littering of any kind: leave no trash behind.' },
                    facts: [yesNo('litter', 'it leaves litter', 'it leaves no trash behind')],
                    met: { litter: false },
                    no: [{ id: 'cups', title: 'Cups left on the benches', facts: { litter: true } }],
                  },
                ]
              : []),
            ...(keeps.includes('honest')
              ? [
                  {
                    requirement: { id: 'honest', condition: all(fails('stealing')), reason: 'Stealing is prohibited.' },
                    facts: [yesNo('stealing', 'it takes what is not theirs', 'it takes nothing that is not theirs')],
                    met: { stealing: false },
                    no: [{ id: 'flowers', title: 'Cutting flowers from someone else’s bed', facts: { stealing: true } }],
                  },
                ]
              : []),
            ...(keeps.includes('sober')
              ? [
                  {
                    requirement: { id: 'sober', condition: all(fails('alcohol')), reason: 'No alcohol or illegal substances.' },
                    facts: [yesNo('alcohol', 'it involves alcohol or illegal substances', 'it involves neither')],
                    met: { alcohol: false },
                    no: [{ id: 'beer', title: 'A beer on the bench', facts: { alcohol: true } }],
                  },
                ]
              : []),
            ...(smoking
              ? [
                  {
                    requirement: { id: 'smoke-free', condition: all(fails('smoking')), reason: 'No smoking or vaping of any kind.' },
                    facts: [yesNo('smoking', 'it is smoking or vaping', 'it is neither')],
                    met: { smoking: false },
                    no: [{ id: 'vaping', title: 'Vaping by the gate', facts: { smoking: true } }],
                  },
                ]
              : []),
            ...(drugs
              ? [
                  {
                    requirement: { id: 'lawful', condition: all(fails('illegal-or-nuisance')), reason: 'No drugs, gambling or illegal plants.' },
                    facts: [yesNo('illegal-or-nuisance', 'it involves drugs, gambling or an illegal plant', 'it involves none of those')],
                    met: { 'illegal-or-nuisance': false },
                    no: [{ id: 'cards', title: 'A card game for money', facts: { 'illegal-or-nuisance': true } }],
                  },
                ]
              : []),
            ...(keeps.includes('quiet')
              ? [
                  {
                    requirement: { id: 'quiet', condition: all(fails('loud')), reason: 'No loud music or unnecessary noise.' },
                    facts: [yesNo('loud', 'it is loud music or unnecessary noise', 'it is quiet')],
                    met: { loud: false },
                    no: [{ id: 'speaker', title: 'A speaker turned up high', facts: { loud: true } }],
                  },
                ]
              : []),
            ...(keeps.includes('kind')
              ? [
                  {
                    requirement: { id: 'kind', condition: all(holds('respectful')), reason: 'Everyone who comes in is cordial and respectful to their fellow human beings and all other life forms.' },
                    facts: [yesNo('respectful', 'it is cordial and respectful', 'it is rude or unkind')],
                    met: { respectful: true },
                    no: [{ id: 'rude', title: 'Shouting at a neighbor', facts: { respectful: false } }],
                  },
                ]
              : []),
          ],
          { id: 'weeding', title: 'Weeding quietly on a Sunday' }
        )),
        permission(
          { id: 'things-left-behind', title: 'Things left behind', topic: 'spaces', purpose: 'Whatever is brought in becomes the group’s, and the space does not fill up with what nobody wants.', subject: 'Something left in the space', action: 'be removed' },
          [
            {
              requirement: { id: 'overnight', condition: all(holds('left-overnight')), reason: 'It was left overnight.' },
              facts: [yesNo('left-overnight', 'it was left overnight', 'it was taken home the same day')],
              met: { 'left-overnight': true },
              no: [{ id: 'same-day', title: 'A chair brought in this morning', facts: { 'left-overnight': false } }],
            },
            ...(warnings > 0
              ? [
                  {
                    requirement: { id: 'warned', condition: all(atLeast('warnings', warnings)), reason: `Whoever brought it was warned ${warnings === 1 ? 'once' : `${warnings} times`} to take it away.` },
                    facts: [count('warnings', 'the number of times whoever brought it was warned')],
                    met: { warnings },
                    no: [{ id: 'warned-once', title: 'Warned only once', facts: { warnings: warnings > 1 ? 1 : 0 } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'voted', condition: all(holds('members-voted')), reason: 'The members vote on removing it.' },
              facts: [MEMBERS_VOTED],
              met: { 'members-voted': true },
              no: [{ id: 'unvoted', title: 'Thrown out by one member', facts: { 'members-voted': false } }],
            },
          ],
          { id: 'old-chairs', title: 'Broken chairs, warned three times, voted out' }
        ),
        permission(
          { id: 'planting-in-shared-ground', title: 'Planting in shared ground', topic: 'spaces', purpose: 'The ground everyone shares changes only as they agree.', subject: 'Someone', action: 'plant in the shared ground' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('planting-approved')), reason: `Planting in the shared ground needs the approval of ${planting}.` },
              facts: [yesNo('planting-approved', `${planting} approved it`, `${planting} have not approved it`)],
              met: { 'planting-approved': true },
              no: [{ id: 'unasked', title: 'Bulbs planted by the bench, unasked', facts: { 'planting-approved': false } }],
            },
          ],
          { id: 'pollinators', title: 'A pollinator patch, approved' }
        ),
      ],
    }
  },
})

// Water and trash: the hydrant, and when trash and recycling go out.
const WEEKDAYS = { sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday' } as const
const WATER: Starter = asked({
  id: 'water-and-trash',
  stage: 'running',
  title: 'Water and trash',
  description: 'Watering from a fire hydrant under the city’s permit, and when the trash and recycling go out for collection.',
  topic: 'spaces',
  chapter: 'The space',
  questions: [
    { id: 'from', kind: 'number', label: 'From what hour does the hydrant permit allow watering?', unit: 'o’clock, on a 24-hour clock', min: 1, max: 22, value: 7 },
    { id: 'for', kind: 'number', label: 'For how many hours a day?', unit: 'hours', min: 1, max: 23, value: 14 },
    { id: 'nights', kind: 'several', label: 'On which nights does trash go out?', options: options(WEEKDAYS), value: ['sunday', 'tuesday', 'thursday'] },
    { id: 'recycling', kind: 'choice', label: 'On which night does recycling go out?', options: options(WEEKDAYS), value: 'tuesday' },
    { id: 'after', kind: 'number', more: true, label: 'From what hour can it go out?', unit: 'o’clock, on a 24-hour clock', min: 0, max: 23, value: 20 },
  ],
  fill(answers) {
    const from = answers.number('from')
    const until = Math.min(23, from + answers.number('for'))
    const picked = answers.several('nights')
    const recycling = answers.choice('recycling')
    // No night picked: trash goes out with the recycling.
    const nights = picked.length > 0 ? picked : [recycling]
    const after = answers.number('after')
    const named = (night: string) => WEEKDAYS[night as keyof typeof WEEKDAYS] ?? night
    const days = Object.keys(WEEKDAYS)
    // A night trash does not go out, where there is one; and one recycling does not, which there always is.
    const offTrash = days.find((night) => !nights.includes(night))
    const offRecycling = days.find((night) => night !== recycling && !nights.includes(night)) ?? days.find((night) => night !== recycling)!
    // Every night, from midnight: trash goes out whenever, and only recycling waits for its night.
    const whenever = offTrash === undefined && after === 0
    const NIGHT_FACTS = [choice('night', 'the night', WEEKDAYS), HOUR, yesNo('recycling', 'it is recycling', 'it is trash')]
    return {
      procedures: [
        {
          id: 'watering-from-the-hydrant',
          title: 'Watering from the hydrant',
          purpose: 'So the space is watered safely, and only as the permit allows.',
          trigger: 'The water barrels are low, in the season',
          outcome: 'The barrels are full, and everything is put away',
          steps: [
            { id: 'check', actor: 'Whoever waters', action: 'checks the permit allows it now', policies: [{ policy: 'using-a-hydrant', otherwise: 'Wait until it does.' }] },
            { id: 'cones', actor: 'Whoever waters', action: 'puts out cones and road bumps, careful of the street, connects the hose to the hydrant, fills the barrels, and puts everything back', policies: [] },
          ],
        },
        {
          id: 'taking-out-the-trash',
          title: 'Taking out the trash',
          purpose: 'So trash goes out when the city collects it, and never waits on the curb.',
          trigger: 'There is trash or recycling to throw out',
          outcome: 'It is out on the curb for collection',
          steps: [{ id: 'when', actor: 'Whoever takes it out', action: 'puts it out on a collection night, checking the city’s schedule on holidays', policies: [{ policy: 'when-trash-goes-out', otherwise: 'Keep it in until a collection night.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'using-a-hydrant', title: 'Using a hydrant', topic: 'spaces', purpose: 'The group waters from the hydrant only as its permit allows.', subject: 'The group', action: 'use the fire hydrant' },
          [
            {
              requirement: { id: 'permit', condition: all(holds('permit-in-effect')), reason: 'Only with this year’s permit.' },
              facts: [yesNo('permit-in-effect', 'this year’s permit is in effect', 'there is no permit this year')],
              met: { 'permit-in-effect': true },
              no: [{ id: 'expired', title: 'Last year’s permit', facts: { 'permit-in-effect': false } }],
            },
            {
              requirement: { id: 'season', condition: all(holds('in-season')), reason: 'In the season.' },
              facts: [IN_SEASON],
              met: { 'in-season': true },
              no: [{ id: 'winter', title: 'In the off-season', facts: { 'in-season': false } }],
            },
            {
              requirement: { id: 'not-before', condition: all(fails('before-hours')), reason: `From ${from}:00.` },
              facts: [yesNo('before-hours', `it is before ${from}:00`, `it is ${from}:00 or later`)],
              met: { 'before-hours': false },
              no: [{ id: 'early', title: 'Before dawn', facts: { 'before-hours': true } }],
            },
            {
              requirement: { id: 'not-after', condition: all(lessThan('hour', until)), reason: `Until ${until}:00.` },
              facts: [HOUR],
              met: { hour: from },
              no: [{ id: 'late', title: 'Late at night', facts: { hour: until } }],
            },
          ],
          { id: 'morning', title: 'A summer morning, permit in hand' }
        ),
        permission(
          { id: 'when-trash-goes-out', title: 'When trash goes out', topic: 'spaces', purpose: 'Trash is never left on the curb to wait.', subject: 'Trash', action: 'go out on the curb' },
          [
            ...(whenever
              ? []
              : [
                  {
                    requirement: { id: 'night', condition: all(among('night', ...nights), atLeast('hour', after)), unless: all(holds('recycling')), reason: `Trash goes out on ${nights.map(named).join(', ')} nights, after ${after}:00.` },
                    facts: NIGHT_FACTS,
                    met: { night: nights[0] ?? 'thursday', hour: after, recycling: false },
                    // On a night it does not go out; or, out every night, too early in it.
                    no: [
                      offTrash
                        ? { id: 'wrong-night', title: `${named(offTrash)} afternoon`, facts: { night: offTrash, hour: Math.max(0, after - 4) } }
                        : { id: 'too-early', title: `${named(nights[0])}, before ${after}:00`, facts: { night: nights[0], hour: after - 1 } },
                    ],
                  },
                ]),
            {
              requirement: { id: 'recycling', condition: all(among('night', recycling), atLeast('hour', after)), unless: all(fails('recycling')), reason: `Recycling goes out on ${named(recycling)} night, after ${after}:00.` },
              facts: whenever ? NIGHT_FACTS : [],
              met: whenever ? { night: recycling, hour: after, recycling: false } : {},
              yes: [{ id: 'recycling-night', title: `Recycling on ${named(recycling)} night`, facts: { recycling: true, night: recycling, hour: after } }],
              no: [{ id: 'recycling-wrong-night', title: `Recycling on ${named(offRecycling)} night`, facts: { recycling: true, night: offRecycling, hour: after } }],
            },
          ],
          { id: 'collection', title: 'A collection night, after dark' }
        ),
      ],
    }
  },
})

// Food: the city’s permit, and what members may bake at home.
const FOOD: Starter = asked({
  id: 'food-in-the-space',
  stage: 'running',
  title: 'Serving food',
  description: 'The city takes feeding the public seriously: a temporary food permit for food prepared or handled in the space, or safe foods baked at home by a registered home processor.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [{ id: 'fee', kind: 'number', money: true, label: 'What does the city’s temporary food permit cost a year?', min: 0, max: 5000, value: 70 }],
  fill(answers) {
    return {
      procedures: [
        {
          id: 'putting-out-food',
          title: 'Putting out food at an event',
          purpose: 'So the food at an event is safe, and served as the city allows.',
          trigger: 'An event will have food for the public',
          outcome: 'The food is permitted, or not served',
          steps: [{ id: 'check', actor: 'Whoever organizes the event', action: 'checks the food is permitted before it is served', policies: [{ policy: 'serving-food', otherwise: 'Serve only what is permitted.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'serving-food', title: 'Serving food', topic: 'safety', purpose: 'The space has no kitchen, and the city takes feeding the public seriously.', subject: 'Food', action: 'be served to the public in the space', notes: 'The temporary food permit costs {permit-fee} a year.', terms: [sum('permit-fee', 'What a temporary food permit costs a year', answers.number('fee'))] },
          [
            {
              requirement: { id: 'permitted', condition: { match: 'any' as const, tests: [holds('temporary-food-permit'), holds('home-processed-safe')] }, reason: 'Food prepared or handled in the space and served to the public needs the city’s temporary food permit; safe foods, as baked goods, can be made at home by a registered home processor, with a label.' },
              facts: [yesNo('temporary-food-permit', 'the group has a temporary food permit for it', 'the group has no food permit'), yesNo('home-processed-safe', 'it is a safe food, made by a registered home processor and labeled', 'it is not such a food')],
              met: { 'temporary-food-permit': true, 'home-processed-safe': false },
              yes: [{ id: 'brownies', title: 'Brownies from a registered home baker', facts: { 'temporary-food-permit': false, 'home-processed-safe': true } }],
              no: [{ id: 'grill', title: 'Burgers grilled for the public, with no permit', facts: { 'temporary-food-permit': false } }],
            },
          ],
          { id: 'fair', title: 'A food stall at the fall fair, permitted' }
        ),
      ],
    }
  },
})

// Records: complete minutes, the secretary on time, the seal, and the secretary’s duties.
const MINUTES: Starter = asked({
  id: 'minutes-and-the-seal',
  stage: 'running',
  title: 'Minutes, notices and the seal',
  description: 'What the minutes record, how soon they and the notice of a meeting go out, who keeps the seal, and what the secretary does.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'notice', kind: 'number', label: 'How long before a meeting does its notice go out?', unit: 'days', min: 1, max: 60, value: 7 },
    { id: 'minutes', kind: 'number', label: 'Within how long after a meeting do the draft minutes go out?', unit: 'days', min: 1, max: 60, value: 7 },
    { id: 'seal', kind: 'choice', label: 'Does the group have a seal?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const notice = answers.number('notice')
    const minutes = answers.number('minutes')
    const seal = answers.choice('seal') === 'yes'
    return {
      procedures: [
        {
          id: 'keeping-the-minutes',
          title: 'Keeping the minutes',
          purpose: 'So the members hear of a meeting in time, and can read what was decided at it.',
          trigger: 'A meeting is coming, or has been held',
          outcome: 'The notice and the minutes are out, and the records kept',
          steps: [
            { id: 'notice', actor: 'The secretary', action: 'sends the notice of the meeting', policies: [{ policy: 'the-secretary-on-time', otherwise: 'Send it at once, and say why it is late.' }] },
            { id: 'minutes', actor: 'The secretary', action: 'takes the minutes, and sends and posts them', policies: [{ policy: 'complete-minutes', otherwise: 'Add what is missing.' }] },
            ...(seal ? [{ id: 'seal', actor: 'The secretary', action: 'keeps the seal with the records', policies: [{ policy: 'keeping-the-seal' }] }] : []),
          ],
        },
      ],
      policies: [
        permission(
          { id: 'complete-minutes', title: 'Complete minutes', topic: 'records', purpose: 'Anyone can see who was there and what was decided, without asking.', subject: 'The minutes of a meeting', verb: 'are', action: 'complete' },
          [
            {
              requirement: { id: 'everything', condition: all(holds('lists-who-came'), holds('lists-motions'), holds('minutes-posted')), reason: 'They list the members present and every motion, carried, not carried or tabled, and are posted after the meeting.' },
              facts: [
                yesNo('lists-who-came', 'they list the members present', 'they do not list who came'),
                yesNo('lists-motions', 'they list every motion and what became of it', 'they leave out a motion'),
                yesNo('minutes-posted', 'they were posted', 'they were not posted'),
              ],
              met: { 'lists-who-came': true, 'lists-motions': true, 'minutes-posted': true },
              no: [{ id: 'no-names', title: 'No list of who came', facts: { 'lists-who-came': false } }],
            },
          ],
          { id: 'posted', title: 'Everyone listed, every motion, posted' }
        ),
        permission(
          { id: 'the-secretary-on-time', title: 'The secretary on time', topic: 'records', purpose: 'Members hear of a meeting in time, and read what happened soon after.', subject: 'The secretary', verb: 'is', action: 'on time with a meeting' },
          [
            {
              requirement: { id: 'notice', condition: all(atLeast('notice-days', notice)), reason: `The notice goes out ${days(notice)} before the meeting.` },
              facts: [duration('notice-days', 'the time between the notice and the meeting', 'days')],
              met: { 'notice-days': notice },
              no: [{ id: 'late-notice', title: 'Notice a day late', facts: { 'notice-days': notice - 1 } }],
            },
            {
              requirement: { id: 'minutes', condition: all(atMost('days-to-minutes', minutes)), reason: `The draft minutes go out within ${days(minutes)} of the meeting.` },
              facts: [duration('days-to-minutes', 'the time between the meeting and sending the draft minutes', 'days')],
              met: { 'days-to-minutes': 1 },
              no: [{ id: 'late-minutes', title: 'Minutes a day late', facts: { 'days-to-minutes': minutes + 1 } }],
            },
          ],
          { id: 'on-time', title: 'Notice in time, minutes soon after' }
        ),
        ...(seal
          ? [
              {
                id: 'keeping-the-seal',
                title: 'Who keeps the seal',
                topic: 'records',
                kind: 'choice',
                purpose: 'The seal is always with someone who answers for it.',
                lead: 'The seal is kept by',
                facts: [yesNo('secretary-holds-it', 'the secretary can keep it', 'the secretary cannot')],
                outcomes: [
                  { id: 'secretary', label: 'the secretary' },
                  { id: 'chair', label: 'the chair, or the vice-chair' },
                ],
                cases: [{ id: 'secretary', condition: all(holds('secretary-holds-it')), outcome: 'secretary' }],
                otherwise: 'chair',
                examples: [answer('secretary', 'The secretary is here', 'secretary', { 'secretary-holds-it': true }), answer('away', 'The secretary is away for the summer', 'chair', { 'secretary-holds-it': false })],
              } satisfies ChoicePolicy,
            ]
          : []),
        statement(
          'the-secretarys-duties',
          'The duties of the secretary',
          'records',
          'Members know what happened at a meeting, hear of the next in time, and the group answers those who write to it.',
          'The secretary takes the minutes of the members’ and the executive committee’s meetings; sends the draft minutes within {minutes-days} of a meeting and its notice {notice-days} before it; reminds members who need it; answers the group’s email and messages; and posts for it online.',
          { terms: [daysTerm('minutes-days', 'How soon the draft minutes go out', minutes), daysTerm('notice-days', 'How long before a meeting its notice goes out', notice)] }
        ),
      ],
    }
  },
})

// Publicity: flyers, photos, and the group chat.
const PUBLICITY: Starter = asked({
  id: 'publicity',
  stage: 'running',
  title: 'Flyers, photos and the chat',
  description: 'Flyers that look like the group’s and are cheap to print, photos worth posting, and which room of the group chat a message goes in.',
  topic: 'communications',
  chapter: 'Publicity',
  questions: [
    { id: 'name', kind: 'text', label: 'How is the group’s name always written?', named: true, value: 'Maple Street Community Garden' },
    { id: 'plants', kind: 'choice', more: true, label: 'Do its photos show a space full of plants?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes', elsewhere: 'no' },
    {
      id: 'rooms',
      kind: 'rows',
      label: 'What does each room of the group chat take?',
      columns: [
        { id: 'room', label: 'Room' },
        { id: 'about', label: 'What goes in it' },
      ],
      value: [
        { room: 'Operations', about: 'day-to-day talk, volunteer days, and something broken' },
        { room: 'Events', about: 'ideas for events, and planning them' },
        { room: 'Treasury', about: 'receipts, reimbursement, and the budget' },
        { room: 'Executive', about: 'policy, discipline, and administrative work' },
      ],
      most: 20,
    },
  ],
  fill(answers) {
    const name = answers.text('name').trim()
    const plants = answers.choice('plants') === 'yes'
    const takenRooms: string[] = []
    const takenTopics: string[] = []
    const rows = answers.rows('rooms').flatMap((row) => {
      if (!row.room?.trim() || !row.about?.trim()) return []
      const room = idFrom(row.room, takenRooms, 'room')
      if (!takenRooms.includes(room)) takenRooms.push(room)
      const topic = idFrom(`about ${row.room}`, takenTopics, 'topic')
      takenTopics.push(topic)
      return [{ room, roomLabel: row.room.trim(), topic, about: row.about.trim() }]
    })
    const rooms = [...new Map(rows.map(({ room, roomLabel }) => [room, roomLabel])).entries()]
    const chat: ChoicePolicy = {
      id: 'where-a-message-goes',
      title: 'Where a message goes',
      topic: 'communications',
      kind: 'choice',
      purpose: 'Everyone reads the rooms they need, and nothing is lost in one long chat.',
      lead: 'In the group chat, it goes in the room for',
      facts: [choice('topic', 'what it is about', Object.fromEntries(rows.map(({ topic, about }) => [topic, about])))],
      outcomes: rooms.map(([id, label]) => ({ id, label })),
      cases: rooms.slice(1).map(([room]) => ({ id: room, condition: all(among('topic', ...rows.filter((row) => row.room === room).map(({ topic }) => topic))), outcome: room })),
      otherwise: rooms[0]?.[0] ?? 'general',
      // One for each room, by the first thing it takes.
      examples: rooms.map(([room, label]) => answer(rows.find((row) => row.room === room)!.topic, `For ${label}`, room, { topic: rows.find((row) => row.room === room)!.topic })),
    }
    return {
      procedures: [
        {
          id: 'making-a-flyer',
          title: 'Making a flyer',
          purpose: 'So every flyer looks like the group’s, and anyone can change its date.',
          trigger: 'An event needs a flyer',
          outcome: 'The flyer is printed and posted',
          steps: [{ id: 'check', actor: 'Whoever makes it', action: 'checks it before printing', policies: [{ policy: 'a-flyer', otherwise: 'Fix it first.' }] }],
        },
        {
          id: 'posting-photos',
          title: 'Posting photos of an event',
          purpose: 'So what people see of the group is the best of it.',
          trigger: 'A few days after an event',
          outcome: 'The best photos are posted',
          steps: [{ id: 'choose', actor: 'Whoever posts', action: 'chooses the photos to post', policies: [{ policy: 'a-photo-to-post', otherwise: 'Choose another.' }] }],
        },
        ...(rows.length > 0 ? [{
          id: 'posting-in-the-chat',
          title: 'Posting in the group chat',
          purpose: 'So a message reaches the people it is for.',
          trigger: 'A member has something to say to the others',
          outcome: 'It is in the right room',
          steps: [{ id: 'room', actor: 'The member', action: 'posts it in the room for it', policies: [{ policy: 'where-a-message-goes' }] }],
        }] : []),
      ],
      policies: [
        permission(
          { id: 'a-flyer', title: 'A flyer', topic: 'communications', purpose: 'Every flyer looks like the group’s, is cheap to print, and anyone can change its date.', subject: 'A flyer', verb: 'is', action: 'ready to print' },
          [
            {
              requirement: { id: 'name', condition: all(holds('name-written-right')), reason: `The group’s name is always written “${name}”.` },
              facts: [yesNo('name-written-right', 'it writes the name as it is always written', 'it writes the name some other way')],
              met: { 'name-written-right': true },
              no: [{ id: 'misnamed', title: 'The name shortened', facts: { 'name-written-right': false } }],
            },
            {
              requirement: { id: 'serif', condition: all(holds('serif')), reason: 'In a serif font.' },
              facts: [yesNo('serif', 'it is in a serif font', 'it is in a sans-serif font')],
              met: { serif: true },
              no: [{ id: 'sans', title: 'In Arial', facts: { serif: false } }],
            },
            {
              requirement: { id: 'ink', condition: all(holds('black-ink')), reason: 'In black ink only, the cheapest to print: on colored paper, it is still noticeable.' },
              facts: [yesNo('black-ink', 'it prints in black ink only', 'it needs color ink')],
              met: { 'black-ink': true },
              no: [{ id: 'color', title: 'A full-color flyer', facts: { 'black-ink': false } }],
            },
            {
              requirement: { id: 'editable', condition: all(holds('text-editable')), reason: 'Its words are added over the design, so anyone can change the date or details.' },
              facts: [yesNo('text-editable', 'its words can be changed', 'its words are part of the picture')],
              met: { 'text-editable': true },
              no: [{ id: 'flattened', title: 'Words baked into the picture', facts: { 'text-editable': false } }],
            },
            {
              requirement: { id: 'margins', condition: all(atLeast('margin-inches', 0.5)), reason: 'Margins of ½ inch usually work well, otherwise 1 inch.' },
              facts: [count('margin-inches', 'its margins, in inches')],
              met: { 'margin-inches': 0.5 },
              no: [{ id: 'edge', title: 'Printed to the edge', facts: { 'margin-inches': 0 } }],
            },
          ],
          { id: 'concert', title: 'The concert flyer' }
        ),
        permission(
          { id: 'a-photo-to-post', title: 'A photo to post', topic: 'communications', purpose: plants ? 'The group’s photos show its space full of plants and people enjoying it.' : 'The group’s photos show people enjoying what it does.', subject: 'A photo of an event', verb: 'is', action: 'one to post' },
          [
            {
              requirement: { id: 'faces', condition: all(fails('awkward-faces')), reason: plants ? 'No awkward faces: better a back turned, or a plant in front.' : 'No awkward faces: better a back turned.' },
              facts: [yesNo('awkward-faces', 'someone’s face is caught awkwardly', 'nobody is caught awkwardly')],
              met: { 'awkward-faces': false },
              no: [{ id: 'mid-bite', title: 'Someone mid-bite', facts: { 'awkward-faces': true } }],
            },
            {
              requirement: { id: 'tidy', condition: all(fails('clutter-in-frame')), reason: 'No cups, food trash, phones, too many signs, clutter or unswept ground.' },
              facts: [yesNo('clutter-in-frame', 'there are cups, trash, phones, signs or clutter in it', 'it is tidy')],
              met: { 'clutter-in-frame': false },
              no: [{ id: 'cups', title: 'Cups on every table', facts: { 'clutter-in-frame': true } }],
            },
            {
              requirement: { id: 'audience', condition: all(fails('empty-audience')), reason: 'Not an empty audience, nor the same people over and over.' },
              facts: [yesNo('empty-audience', 'the audience looks empty, or it is the same people again', 'there are people enjoying it')],
              met: { 'empty-audience': false },
              no: [{ id: 'empty', title: 'Three people and empty chairs', facts: { 'empty-audience': true } }],
            },
            ...(plants ? [{
              requirement: { id: 'green', condition: all(holds('plants-in-frame')), reason: 'It shows the space surrounded by plants, landscape, with a main subject in the middle.' },
              facts: [yesNo('plants-in-frame', 'it shows the space surrounded by plants', 'it shows no plants')],
              met: { 'plants-in-frame': true },
              no: [{ id: 'bare', title: 'A bare wall, no plants in sight', facts: { 'plants-in-frame': false } }],
            }] : []),
          ],
          { id: 'roses', title: 'A guitarist under the roses' }
        ),
        ...(rows.length > 0 ? [chat] : []),
      ],
    }
  },
})

// Live music and event proposals: the sound permit, and what an event proposal must say.
const MUSIC: Starter = asked({
  id: 'live-music',
  stage: 'running',
  title: 'Live music, and proposing an event',
  description: 'Amplified music under the police precinct’s sound permit, over before the neighbors’ evening; and what an event proposed by anyone must promise.',
  topic: 'events',
  chapter: 'Events',
  questions: [
    { id: 'hours', kind: 'number', label: 'For how many hours at most may amplified music play?', unit: 'hours', note: 'With 0, as long as the permit allows.', min: 0, max: 12, value: 4 },
    { id: 'ends', kind: 'number', label: 'By what hour must it end?', unit: 'o’clock, on a 24-hour clock', note: 'With 0, whenever the permit says.', min: 0, max: 23, value: 19 },
    { id: 'permit', kind: 'choice', more: true, label: 'Does it need a sound permit, posted on the gate?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'fee', kind: 'number', money: true, more: true, label: 'What does a sound permit cost?', min: 0, max: 1000, value: 45 },
  ],
  fill(answers) {
    const hours = answers.number('hours')
    // An hour before noon is no evening to be over by: none is set.
    const ends = answers.number('ends') >= 12 ? answers.number('ends') : 0
    const permit = answers.choice('permit') === 'yes'
    return {
      procedures: [
        permit
          ? {
              id: 'applying-for-a-sound-permit',
              title: 'Applying for a sound permit',
              purpose: 'Amplified music is legal only with the police precinct’s permit, posted on the gate.',
              trigger: 'An event with amplified music is approved',
              outcome: 'The permit, for the right date and place, is posted on the gate',
              steps: [
                { id: 'apply', actor: 'Whoever organizes the event', action: 'applies to the precinct with a letter saying the group allows the event, and the fee as a money order', policies: [] },
                { id: 'post', actor: 'Whoever organizes the event', action: 'posts a laminated copy on the gate', policies: [{ policy: 'amplified-sound', otherwise: 'No amplified music without it.' }] },
              ],
            }
          : {
              id: 'applying-for-a-sound-permit',
              title: 'Playing amplified music',
              purpose: 'Amplified music is over before the neighbors’ evening.',
              trigger: 'An event with amplified music is approved',
              outcome: 'The music kept to the rules',
              steps: [{ id: 'check', actor: 'Whoever organizes the event', action: 'checks the music keeps to the rules', policies: [{ policy: 'amplified-sound', otherwise: 'No amplified music, or less of it.' }] }],
            },
        {
          id: 'reviewing-an-event-proposal',
          title: 'Reviewing an event proposal',
          purpose: 'So an event held by anyone is free, sober and supervised.',
          trigger: 'Someone proposes an event',
          outcome: 'It is approved, or they know why not',
          steps: [{ id: 'review', actor: 'The events committee', action: 'reviews the proposal', policies: [{ policy: 'an-event-proposal', otherwise: 'Say what would change it.' }] }],
        },
      ],
      policies: [
        orAlways(permission(
          { id: 'amplified-sound', title: 'Amplified sound', topic: 'events', purpose: 'Amplified music is legal, and over before the neighbors’ evening.', subject: 'Amplified music', action: 'play in the space', notes: 'A sound permit costs {permit-fee}.', terms: [sum('permit-fee', 'What a sound permit costs', answers.number('fee'))] },
          [
            ...(permit
              ? [
                  {
                    requirement: { id: 'permit', condition: all(holds('sound-permit')), reason: 'It needs the precinct’s sound permit, posted on the gate.' },
                    facts: [yesNo('sound-permit', 'there is a sound permit for it, posted on the gate', 'there is no sound permit')],
                    met: { 'sound-permit': true },
                    no: [{ id: 'no-permit', title: 'A speaker with no permit', facts: { 'sound-permit': false } }],
                  },
                ]
              : []),
            ...(hours > 0
              ? [
                  {
                    requirement: { id: 'hours', condition: all(atMost('hours-of-music', hours)), reason: `For ${hours === 1 ? 'an hour' : `${hours} hours`} at most.` },
                    facts: [duration('hours-of-music', 'the time the music plays', 'hours')],
                    met: { 'hours-of-music': hours },
                    no: [{ id: 'too-long', title: 'An hour too long', facts: { 'hours-of-music': hours + 1 } }],
                  },
                ]
              : []),
            ...(ends > 0
              ? [
                  {
                    requirement: { id: 'ends', condition: all(atMost('ends-at', ends)), reason: `Ending by ${ends}:00.` },
                    facts: [count('ends-at', 'the hour it ends, on a 24-hour clock')],
                    met: { 'ends-at': ends },
                    no: [{ id: 'late', title: 'Playing an hour later', facts: { 'ends-at': ends + 1 } }],
                  },
                ]
              : []),
          ],
          { id: 'saturday', title: permit ? 'A Saturday afternoon, permit posted' : 'A Saturday afternoon' }
        )),
        permission(
          { id: 'an-event-proposal', title: 'An event proposal', topic: 'events', purpose: 'Events in the space are free, sober, supervised, and for the group.', subject: 'A proposed event', action: 'be approved' },
          [
            {
              requirement: { id: 'free', condition: all(fails('charges-entry')), reason: 'No event requires its guests to pay, and nothing is sold.' },
              facts: [yesNo('charges-entry', 'guests pay to take part, or tickets or merchandise are sold', 'it is free, and nothing is sold')],
              met: { 'charges-entry': false },
              no: [{ id: 'tickets', title: 'A $10 ticket', facts: { 'charges-entry': true } }],
            },
            {
              requirement: { id: 'for-the-group', condition: all(holds('donations-to-group')), reason: 'Any donations collected at it are for the group itself.' },
              facts: [yesNo('donations-to-group', 'any donations go to the group', 'donations go elsewhere')],
              met: { 'donations-to-group': true },
              no: [{ id: 'tip-jar', title: 'A tip jar for the band', facts: { 'donations-to-group': false } }],
            },
            {
              requirement: { id: 'sober', condition: all(fails('alcohol')), reason: 'No alcohol.' },
              facts: [yesNo('alcohol', 'it involves alcohol or illegal substances', 'it involves neither')],
              met: { alcohol: false },
              no: [{ id: 'wine', title: 'A wine tasting', facts: { alcohol: true } }],
            },
            {
              requirement: { id: 'supervised', condition: all(holds('member-supervising')), reason: 'A member supervises it; the events committee finds one if need be.' },
              facts: [yesNo('member-supervising', 'a member supervises it', 'nobody from the group supervises it')],
              met: { 'member-supervising': true },
              no: [{ id: 'unsupervised', title: 'Nobody from the group there', facts: { 'member-supervising': false } }],
            },
          ],
          { id: 'class', title: 'A free painting class, a member supervising' }
        ),
      ],
    }
  },
})

// The books: a report ready to send, signing a check, and raising money in the group’s name.
const BOOKS: Starter = asked({
  id: 'checking-the-books',
  stage: 'running',
  title: 'Checking the books',
  description: 'A quarterly report that the bank bears out, the signatures a check needs, and raising money in the group’s name only with leave, reporting what came in.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'signatures', kind: 'number', label: 'How many signatures does a check need?', min: 1, max: 4, value: 2 },
    { id: 'leave', kind: 'text', who: true, label: 'Who gives leave to raise money in the group’s name?', value: 'the executive committee' },
  ],
  fill(answers) {
    const signatures = answers.number('signatures')
    const leave = phrase(answers.text('leave'))
    return {
      procedures: [
        {
          id: 'making-a-quarterly-report',
          title: 'Making a quarterly report',
          purpose: 'So every figure is checked against the bank before anyone else sees it.',
          trigger: 'A quarter ends',
          outcome: 'The report and its supporting documents are sent',
          steps: [
            { id: 'check', actor: 'The treasurer', action: 'checks the report against the bank statements and the receipts', policies: [{ policy: 'a-report-ready', otherwise: 'Find what is missing first.' }] },
            { id: 'sign', actor: 'The treasurer', action: 'pays what is owed by check', policies: [{ policy: 'signing-a-check', otherwise: 'Find another signer.' }] },
          ],
        },
        {
          id: 'raising-money',
          title: 'Raising money in the group’s name',
          purpose: 'So the group knows of everything raised in its name, and where it went.',
          trigger: 'A member wants to raise money for the group',
          outcome: 'It is raised with leave, and reported',
          steps: [{ id: 'leave', actor: 'The member', action: `asks ${leave}, raises the money, and reports the results`, policies: [{ policy: 'raising-money-in-the-groups-name', otherwise: 'Stop, and ask first.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'a-report-ready', title: 'A report ready to send', topic: 'money', purpose: 'Nothing goes out that the bank does not bear out.', subject: 'A quarterly report', verb: 'is', action: 'ready to send' },
          [
            {
              requirement: { id: 'balances', condition: all(holds('balance-matches')), reason: 'Its ending balance matches the bank statement’s: a difference means transactions are missing, to be found first.' },
              facts: [yesNo('balance-matches', 'its ending balance matches the statement', 'its ending balance differs')],
              met: { 'balance-matches': true },
              no: [{ id: 'out', title: '$12 out, transactions still missing', facts: { 'balance-matches': false } }],
            },
            {
              requirement: { id: 'missing', condition: { match: 'any' as const, tests: [fails('money-missing'), holds('shortfall-noted')] }, reason: 'Money missing from the bank account is noted at the end of the report.' },
              facts: [yesNo('money-missing', 'money is missing from the bank account', 'no money is missing from the account'), yesNo('shortfall-noted', 'the missing money is noted at its end', 'nothing is noted')],
              met: { 'money-missing': false, 'shortfall-noted': false },
              yes: [{ id: 'noted', title: '$20 gone, and noted', facts: { 'money-missing': true, 'shortfall-noted': true } }],
              no: [{ id: 'unnoted', title: '$20 gone, and nothing said', facts: { 'money-missing': true } }],
            },
            {
              requirement: { id: 'valid', condition: all(holds('transactions-valid'), holds('receipts-attached'), holds('checks-cleared')), reason: 'Every transaction is valid, every expense has its receipt, and every check written has cleared.' },
              facts: [
                yesNo('transactions-valid', 'every transaction is valid', 'a transaction is not valid'),
                yesNo('receipts-attached', 'every expense has its receipt', 'a receipt is missing'),
                yesNo('checks-cleared', 'every check written has cleared', 'a check has not cleared'),
              ],
              met: { 'transactions-valid': true, 'receipts-attached': true, 'checks-cleared': true },
              no: [{ id: 'lost-receipt', title: 'A lost hardware receipt', facts: { 'receipts-attached': false } }],
            },
          ],
          { id: 'square', title: 'Every figure matching, every receipt there' }
        ),
        permission(
          { id: 'signing-a-check', title: 'Signing a check', topic: 'money', purpose: 'No one person spends the group’s money alone.', subject: 'A check', action: 'be paid' },
          [
            {
              requirement: { id: 'signed', condition: all(atLeast('authorized-signatures', signatures)), reason: `It has ${signatures === 1 ? 'the signature' : `${signatures} signatures`} of those who may sign.` },
              facts: [count('authorized-signatures', 'the number of signatures on it of those who may sign')],
              met: { 'authorized-signatures': signatures },
              no: [{ id: 'one-short', title: 'One signature short', facts: { 'authorized-signatures': signatures - 1 } }],
            },
          ],
          { id: 'signed', title: 'Signed by both' }
        ),
        permission(
          { id: 'raising-money-in-the-groups-name', title: 'Raising money in the group’s name', topic: 'money', purpose: 'Nobody raises money in the group’s name without its leave, and everything raised is accounted for.', subject: 'A member', action: 'raise money in the group’s name' },
          [
            {
              requirement: { id: 'leave', condition: all(holds('approved'), holds('results-reported')), reason: `With leave from ${leave}, reporting the results to them.` },
              facts: [yesNo('approved', `${leave} gave leave`, `${leave} gave no leave`), yesNo('results-reported', 'they report the results', 'they do not report the results')],
              met: { approved: true, 'results-reported': true },
              no: [{ id: 'unasked', title: 'A raffle nobody knew of', facts: { approved: false } }],
            },
          ],
          { id: 'a-car-wash', title: 'A car wash, approved and reported' }
        ),
      ],
    }
  },
})

// Incident reports: what one says.
const INCIDENTS: Starter = asked({
  id: 'incident-reports',
  stage: 'running',
  title: 'Incident reports',
  description: 'Anything that goes wrong in the space is written down, with who saw it and what would put it right.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [{ id: 'to', kind: 'text', who: true, label: 'Who receives an incident report?', value: 'the chair' }],
  fill(answers) {
    const to = phrase(answers.text('to'))
    return {
      procedures: [
        {
          id: 'reporting-an-incident-in-writing',
          title: 'Reporting an incident in writing',
          purpose: 'So whoever decides what to do knows what happened.',
          trigger: 'Something happens that someone thinks breaks the rules',
          outcome: `${capitalize(to)} has the report`,
          steps: [{ id: 'report', actor: 'Whoever saw it', action: `fills in an incident report, and gives it, with any photo or recording, to ${to}`, policies: [{ policy: 'a-complete-incident-report', otherwise: 'Fill in what is missing.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'a-complete-incident-report', title: 'A complete incident report', topic: 'safety', purpose: 'Whoever decides what to do knows what happened, who saw it, and what the reporter thinks would resolve it.', subject: 'An incident report', verb: 'is', action: 'complete' },
          [
            {
              requirement: { id: 'everything', condition: all(holds('says-who-when-where'), holds('says-what-happened'), holds('says-resolution')), reason: 'It gives the reporter’s name, the date, time and place, the people involved, what happened and who else saw it, and how the reporter thinks it should be resolved.' },
              facts: [
                yesNo('says-who-when-where', 'it gives the reporter, the date, time and place, and who was involved', 'it leaves out who, when or where'),
                yesNo('says-what-happened', 'it says what happened, and who else saw it', 'it does not say what happened'),
                yesNo('says-resolution', 'it says how it should be resolved', 'it does not say how it should be resolved'),
              ],
              met: { 'says-who-when-where': true, 'says-what-happened': true, 'says-resolution': true },
              no: [{ id: 'anonymous', title: 'A note with no name or date', facts: { 'says-who-when-where': false } }],
            },
          ],
          { id: 'filled-in', title: 'Every question answered' }
        ),
      ],
    }
  },
})

// Who comes first: room for another full member, and who is offered membership first.
const FIRST: Starter = asked({
  id: 'who-comes-first',
  stage: 'growing',
  title: 'Room, and who comes first',
  description: 'How many full members the space has room for, and who is offered membership first when there is a place.',
  topic: 'membership',
  chapter: 'Joining',
  questions: [
    { id: 'most', kind: 'number', label: 'How many full members, who vote, can the group have?', min: 1, max: 1000, value: 36 },
    { id: 'first', kind: 'choice', label: 'Who is offered membership first?', options: options({ elsewhere: 'Those who belong to no other group like it', anyone: 'Anyone, in turn' }), value: 'elsewhere' },
  ],
  fill(answers) {
    const most = answers.number('most')
    const elsewhere = answers.choice('first') === 'elsewhere'
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'room-for-a-member', title: 'Room for another full member', topic: 'membership', purpose: 'The space is small, and its full members can only be so many.', subject: 'Someone', action: 'become a full member' },
          [
            {
              requirement: { id: 'room', condition: all(lessThan('members', most)), reason: `There can be no more than ${most} full members.` },
              facts: [count('members', 'the number of full members now')],
              met: { members: Math.max(0, most - 1) },
              no: [{ id: 'full', title: 'Every place taken', facts: { members: most } }],
            },
          ],
          { id: 'a-place', title: 'A place free' }
        ),
        ...(elsewhere
          ? [
              permission(
                { id: 'offered-membership-first', title: 'Who is offered membership first', topic: 'membership', purpose: 'The space is small, so it goes first to those with no other.', subject: 'Someone', action: 'be offered membership first' },
                [
                  {
                    requirement: { id: 'no-other', condition: all(fails('member-elsewhere')), reason: 'Membership goes first to those who belong to no other group like it.' },
                    facts: [yesNo('member-elsewhere', 'they belong to another group like it', 'they belong to no other')],
                    met: { 'member-elsewhere': false },
                    no: [{ id: 'elsewhere', title: 'A member of the garden down the street', facts: { 'member-elsewhere': true } }],
                  },
                ],
                { id: 'first', title: 'A neighbor with no garden of their own' }
              ),
            ]
          : []),
      ],
      bylaws: {
        article: 'Membership',
        sections: [{ id: 'room-for-a-member', title: 'Room for another full member', policy: 'room-for-a-member' }, ...(elsewhere ? [{ id: 'offered-membership-first', title: 'Who is offered membership first', policy: 'offered-membership-first' }] : [])],
      },
    }
  },
})

// Keeping a key: never copied, and a lost one paid for.
const KEY_CARE: Starter = asked({
  id: 'keeping-keys',
  stage: 'growing',
  title: 'Keeping a key',
  description: 'A key opens the space for everyone: it is never copied or handed on, and whoever loses one pays for it.',
  topic: 'spaces',
  chapter: 'Keys',
  questions: [
    { id: 'cost', kind: 'number', money: true, label: 'What does a new key cost?', min: 0, max: 500, value: 10 },
    { id: 'lock-up', kind: 'choice', more: true, label: 'Does whoever holds a key lock everything up when they leave?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const lockUp = answers.choice('lock-up') === 'yes'
    return {
      procedures: [
        {
          id: 'when-a-key-is-lost',
          title: 'When a key is lost',
          purpose: 'So a lost key is replaced, and paid for, before the gate is left unopened.',
          trigger: 'Someone loses their key',
          outcome: 'They have a new key, paid for',
          steps: [
            { id: 'tell', actor: 'Whoever lost it', action: 'tells the membership committee at once', policies: [] },
            { id: 'pay', actor: 'Whoever lost it', action: 'pays for a new one', policies: [{ policy: 'keeping-a-key', otherwise: 'No new key until it is paid for.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'keeping-a-key', title: 'Keeping a key', topic: 'spaces', purpose: 'A key opens the space for everyone; it is never copied or handed on, and a lost one is paid for.', subject: 'Whoever holds a key', verb: 'is', action: 'keeping it as they should', notes: 'A new key costs {key-cost}.', terms: [sum('key-cost', 'What a new key costs', answers.number('cost'))] },
          [
            {
              requirement: { id: 'not-copied', condition: all(fails('copied-or-handed-on')), reason: 'Keys are never copied or handed to anyone.' },
              facts: [yesNo('copied-or-handed-on', 'they copied it or handed it on', 'they kept it to themselves')],
              met: { 'copied-or-handed-on': false },
              no: [{ id: 'copied', title: 'A copy made for a friend', facts: { 'copied-or-handed-on': true } }],
            },
            {
              requirement: { id: 'paid', condition: { match: 'any' as const, tests: [fails('lost-one'), holds('paid-for-lost')] }, reason: 'Whoever lost a key pays for it.' },
              facts: [yesNo('lost-one', 'they lost a key', 'they never lost one'), yesNo('paid-for-lost', 'they paid for the one they lost', 'they have not paid for it')],
              met: { 'lost-one': false, 'paid-for-lost': false },
              yes: [{ id: 'paid', title: 'Lost one, and paid for it', facts: { 'lost-one': true, 'paid-for-lost': true } }],
              no: [{ id: 'unpaid', title: 'Lost one, and never paid', facts: { 'lost-one': true } }],
            },
            ...(lockUp
              ? [
                  {
                    requirement: { id: 'locked', condition: all(holds('gate-locked'), holds('property-secured')), reason: 'They lock the gate, and secure the group’s things, when they leave.' },
                    facts: [yesNo('gate-locked', 'they locked the gate', 'they left the gate unlocked'), yesNo('property-secured', 'they secured the group’s things', 'they left the group’s things out')],
                    met: { 'gate-locked': true, 'property-secured': true },
                    no: [{ id: 'shed-open', title: 'The shed left open', facts: { 'property-secured': false } }],
                  },
                ]
              : []),
          ],
          { id: 'kept', title: 'A key kept safe for years' }
        ),
      ],
    }
  },
})

export const GARDEN_MEETING_STARTERS: readonly Starter[] = [REGULAR]
export const GARDEN_BYLAWS_STARTERS: readonly Starter[] = [KINDS, ORDER, PARENT]
export const GARDEN_OFFICERS_STARTERS: readonly Starter[] = [EXECUTIVE]
export const GARDEN_COMMITTEES_STARTERS: readonly Starter[] = [COMMITTEE_LIST]
export const GARDEN_RUNNING_STARTERS: readonly Starter[] = [DUES, GROUNDS, WATER, FOOD, MINUTES, PUBLICITY, MUSIC, BOOKS, INCIDENTS]
export const GARDEN_GROWING_STARTERS: readonly Starter[] = [FIRST, KEY_CARE]
