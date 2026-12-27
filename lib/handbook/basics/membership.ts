import { DUES_KEPT_BY, recordOfDues, WHO_KEEPS_IT } from '../library/dues-kept.ts'
import type { Basic, Built } from '../basics.ts'
import type { PermissionPolicy, Policy, StatementPolicy } from '../model.ts'
import { aFairHearing, BECOMING_A_MEMBER, ENDING_A_MEMBERSHIP, leaving, MEMBER_IN_GOOD_STANDING, WHO_MAY_VOTE, whoSetsTheDues } from '../library/bylaws.ts'
import { AGREEMENT_SIGNED, APPLICATION_REVIEWED, CAME_TO_A_MEETING, FEE_PAID, FORM_COMPLETED, IN_GOOD_STANDING, JOINED_A_COMMITTEE, MISSED_IN_A_ROW, TIME_SINCE_JOINED, VOTES_CAST, VOTES_FOR } from '../library/facts.ts'
import { all, atLeast, count, fails, holds, lessThan, yesNo } from '../library/helpers.ts'
import { words } from '../library/terms.ts'
import { namedTogether, oneOfThem } from '../calling.ts'
import { appointedAsked, appointedIn } from './directors.ts'
import { directorsAppointed } from '../library/directors.ts'
import { federation, senderNamed } from '../library/delegates.ts'
import { always, capitalize, SHARES, days, enough, factIn, inWords, months, oneOf, options, orAlways, permission, sentence, shareTest, type Part, type ShareName } from './write.ts'

/**
 * The basics about members: what the group is for, who belongs, who is in
 * good standing and votes, and how membership ends.
 */

export const NAME_AND_PURPOSE_BASIC: Basic = {
  id: 'name-and-purpose',
  title: 'Name and purpose',
  asks: 'What is the group called, what is it for, and who does it serve?',
  why: 'A group that has not written down what it is for drifts, and ends up arguing over whether something is any of its business.',
  questions: [
    {
      id: 'name',
      kind: 'text',
      label: 'What is the group called?',
      note: 'As it appears on anything the group has signed or filed. Left empty, the name the documents have now stays.',
      optional: true,
      named: true,
      example: 'Maple Street Community Garden',
      value: '',
    },
    {
      id: 'purpose',
      kind: 'text',
      label: 'What is it for, in a sentence or two?',
      lines: 3,
      value: 'To bring neighbors together to look after a shared space, and to share the work and what comes of it.',
    },
    { id: 'serves', kind: 'text', optional: true, label: 'Who does it serve?', value: 'Everyone who lives nearby, whoever they are.' },
  ],
  build(answers) {
    const name = answers.text('name')
    const policy: StatementPolicy = {
      id: 'name-and-purpose',
      title: 'Name and purpose',
      topic: 'membership',
      kind: 'statement',
      purpose: 'So everyone knows what the group is for, and can tell whether something is its business.',
      text: [
        name ? 'The group is called {name}.' : '',
        'Its purpose: {purpose}',
        answers.text('serves') ? 'It serves: {serves}' : '',
        'It is run by its members for its purpose, and not for anyone’s profit: whatever it has or earns goes to its purpose, never to its members.',
      ]
        .filter(Boolean)
        .join('\n\n'),
      terms: [
        ...(name ? [words('name', 'What the group is called', name.replace(/\.$/, ''))] : []),
        words('purpose', 'What it is for', sentence(answers.text('purpose'))),
        ...(answers.text('serves') ? [words('serves', 'Who it serves', sentence(answers.text('serves')))] : []),
      ],
    }
    return {
      article: 'Name and purpose',
      sections: [{ id: 'name-and-purpose', title: 'Name and purpose', policy: 'name-and-purpose' }],
      policies: [policy],
      ...(name ? { organization: { name } } : {}),
    }
  },
  policies: ['name-and-purpose'],
  prompts: [
    'Its name, exactly as on anything it has signed or filed',
    'What it is for, in a sentence or two',
    'Who it serves',
    'That it is not run for anyone’s profit',
    'Where it is based, if that matters to what it does',
  ],
}

const VOUCHED = yesNo('vouched-by-member', 'a member has vouched for the applicant', 'no member has vouched for the applicant')
const WELCOMED_AT_A_MEETING = yesNo(
  'welcomed-at-a-meeting',
  'the members have agreed at a meeting to welcome the applicant',
  'the members have not agreed at a meeting to welcome the applicant'
)
const COMMITTEE_WELCOMED = yesNo(
  'committee-welcomed',
  'the membership committee has agreed to welcome the applicant',
  'the membership committee has not agreed to welcome the applicant'
)

const reasonOf = (policy: PermissionPolicy, id: string) => policy.requirements.find((requirement) => requirement.id === id)?.reason

/** Who votes, as it is asked: its board alone, or those the organizations in it send, or its members, by what they are called where that is something else. */
export const votersAsked = (votes: string, called: string, organizations: string): NonNullable<Built['voters']> => {
  if (votes === 'board') return { boardRun: true }
  if (votes === 'delegates') return { member: { one: 'delegate', many: 'delegates' }, sends: senderNamed(organizations) }
  const many = namedTogether(called)
  return many && many.toLowerCase() !== 'members' ? { member: { one: oneOfThem(many), many } } : {}
}

/** Where whoever belongs is an organization: what is asked of somebody who joins is not, and the other way around. */
const SENT = { question: 'votes', is: ['delegates'] }

export const WHO_BELONGS_BASIC: Basic = {
  id: 'who-belongs',
  title: 'Who belongs',
  asks: 'Who can become a member, and who says yes?',
  why: 'Without it, membership is whatever whoever is there that day thinks it is, and someone is always turned away, or let in, unfairly.',
  questions: [
    {
      id: 'votes',
      kind: 'choice',
      label: 'Who runs it, in the end?',
      options: options({
        members: ['Its members', 'Everyone who belongs to it has a vote in the big decisions, as in an association, a club, a co-op or a congregation.'],
        board: ['Its board', 'The directors vote and nobody else does, as in most charities: people give, volunteer or are helped, and a board answers for it.'],
        delegates: ['The organizations that belong to it', 'Each sends people to vote for it, as in a federation of clubs, a coalition or a council of churches.'],
      }),
      value: 'members',
    },
    {
      id: 'called',
      kind: 'text',
      optional: true,
      more: true,
      when: { question: 'votes', is: ['members'] },
      label: 'What are they called, together?',
      note: 'Or “residents”, “owners”, “neighbors” or “players”: the documents then say so everywhere. Left empty, they are members.',
      example: 'members',
      value: '',
    },
    ...appointedAsked({ question: 'votes', is: ['board'] }, { every: true }),
    {
      id: 'organizations',
      kind: 'text',
      optional: true,
      when: SENT,
      label: 'What are the organizations that belong to it called, together?',
      note: 'Left empty, they are called “organizations”.',
      example: 'clubs',
      value: '',
    },
    {
      id: 'sends',
      kind: 'choice',
      when: SENT,
      label: 'How many delegates does each send?',
      options: options({ same: ['The same number each', 'A small one has as much of a say as a large one.'], size: ['More, the more people belong to it', 'With a limit, so that one cannot outvote all the rest.'] }),
      value: 'same',
    },
    { id: 'delegates', kind: 'number', when: { question: 'sends', is: ['same'] }, label: 'How many is that?', unit: 'delegates', min: 1, max: 50, value: 2 },
    { id: 'per', kind: 'number', when: { question: 'sends', is: ['size'] }, label: 'One delegate for every how many people?', note: 'Each sends at least one.', unit: 'people', min: 1, max: 100_000, value: 50 },
    { id: 'most-delegates', kind: 'number', when: { question: 'sends', is: ['size'] }, label: 'And no more than how many?', unit: 'delegates', min: 1, max: 1000, value: 5 },
    {
      id: 'be',
      kind: 'text',
      optional: true,
      label: 'Who can belong to it?',
      note: 'Finish the sentence: somebody can belong to it if… Left empty, anybody can.',
      example: 'they own a home at Elm Court',
      value: '',
    },
    {
      id: 'age',
      unless: SENT,
      more: true,
      kind: 'number',
      label: 'How old does someone have to be to join?',
      unit: 'years',
      note: 'Someone younger can still join along with a parent or guardian who is a member. With 0, there is no age at all.',
      min: 0,
      max: 21,
      value: 18,
    },
    {
      id: 'hours',
      unless: SENT,
      kind: 'number',
      label: 'How many hours does someone volunteer before they join?',
      unit: 'hours',
      parts: true,
      note: 'With 0, nobody has to volunteer first.',
      min: 0,
      max: 100,
      value: 10,
    },
    {
      id: 'first',
      unless: SENT,
      kind: 'several',
      label: 'What else does someone do before they join?',
      options: options({
        mentor: 'Talk with a mentor about how the group works',
        orientation: 'Come to an orientation',
        vouched: 'Have a member vouch for them',
        application: 'Hand in an application, which is reviewed',
        committee: 'Join a committee',
        meeting: 'Come to a members’ meeting',
        fee: 'Pay the fee',
        form: 'Fill in the membership form',
        agree: 'Read and agree to the bylaws and the rules',
      }),
      value: ['mentor', 'orientation'],
    },
    {
      id: 'joins',
      when: SENT,
      kind: 'several',
      label: 'What does one do before it joins?',
      options: options({
        vote: 'Decide to join, by its own rules',
        application: 'Hand in an application, which is reviewed',
        agree: 'Agree in writing to these bylaws',
        fee: 'Pay the fee',
      }),
      value: ['vote', 'agree'],
    },
    {
      id: 'decides',
      kind: 'choice',
      label: 'Who says yes?',
      unless: { question: 'appointed', is: ['all'] },
      options: options({
        members: 'The members, at a meeting',
        committee: 'A membership committee',
        nobody: ['Nobody: anyone who has done all this is a member', 'Quickest, and nobody is turned away by a vote; but the members never meet them first.'],
      }),
      value: 'members',
    },
  ],
  build(answers) {
    const voters = votersAsked(answers.choice('votes'), answers.text('called'), answers.text('organizations'))
    if (voters.sends) return { article: 'Membership', ...federation(answers), voters }
    const age = answers.number('age')
    const hours = answers.number('hours')
    const first = answers.several('first')
    const decides = answers.choice('decides')
    const be = oneOf(answers.text('be'))
    const appointed = answers.choice('votes') === 'board' ? appointedIn(answers) : undefined
    // Where another organization appoints some of them, its word is enough; and where it appoints them all, nothing else is.
    const chosen = appointed && {
      fact: yesNo('appointed-by-another', `${appointed.by} has appointed the applicant`, `${appointed.by} has not appointed the applicant`),
      reason: `${capitalize(appointed.by)} appoints every director, and has not told the secretary in writing that it appoints this one.`,
    }
    const instead = chosen && appointed.seats !== 'all' ? { unless: all(holds(chosen.fact.id)) } : {}
    const alsoAsks = chosen && appointed.seats !== 'all' ? { facts: [chosen.fact], met: { [chosen.fact.id]: false } } : { facts: [], met: {} }
    const appointedOne = (welcomed: string) => (chosen && appointed.seats !== 'all' ? { yes: [{ id: 'appointed', title: `Appointed by ${appointed.by}`, facts: { [welcomed]: false, [chosen.fact.id]: true } }] } : {})
    const parts: Part[] = []
    // An owner, a parent of a pupil, a nurse with a license: what a group that is not for everybody is for.
    if (be) {
      parts.push({
        requirement: { id: 'one-of-them', condition: all(holds('is-who-it-is-for')), reason: `Somebody can belong only if ${be}.` },
        facts: [yesNo('is-who-it-is-for', be, 'it is for others than them')],
        met: { 'is-who-it-is-for': true },
        no: [{ id: 'not-one-of-them', title: 'Somebody it is not for', facts: { 'is-who-it-is-for': false } }],
      })
    }
    if (age > 0) {
      parts.push({
        requirement: {
          id: 'old-enough',
          condition: all(atLeast('applicant-age', age)),
          unless: all(holds('guardian-is-member')),
          reason: reasonOf(BECOMING_A_MEMBER, 'old-enough'),
        },
        facts: [factIn(BECOMING_A_MEMBER, 'applicant-age'), factIn(BECOMING_A_MEMBER, 'guardian-is-member')],
        met: { 'applicant-age': age + 16, 'guardian-is-member': false },
        yes: [
          { id: 'just-old-enough', title: `An applicant who turned ${age} last week`, facts: { 'applicant-age': age } },
          { id: 'with-a-parent', title: `An applicant of ${age - 1} whose parent is a member`, facts: { 'applicant-age': age - 1, 'guardian-is-member': true } },
        ],
        no: [{ id: 'turns-tomorrow', title: `An applicant who turns ${age} tomorrow`, facts: { 'applicant-age': age - 1 } }],
      })
    }
    if (hours > 0) {
      parts.push({
        requirement: { id: 'volunteered', condition: all(atLeast('applicant-hours', hours)), reason: reasonOf(BECOMING_A_MEMBER, 'volunteered') },
        facts: [factIn(BECOMING_A_MEMBER, 'applicant-hours')],
        met: { 'applicant-hours': hours * 2 },
        yes: [{ id: 'hours-done', title: `Has volunteered exactly ${hours} hours`, facts: { 'applicant-hours': hours } }],
        no: [{ id: 'hours-short', title: `Keen, but ${Math.max(0, hours - 1)} hours in`, facts: { 'applicant-hours': Math.max(0, hours - 1) } }],
      })
    }
    if (first.includes('mentor')) {
      parts.push({
        requirement: { id: 'mentor', condition: all(holds('talked-with-mentor')), reason: reasonOf(BECOMING_A_MEMBER, 'mentor') },
        facts: [factIn(BECOMING_A_MEMBER, 'talked-with-mentor')],
        met: { 'talked-with-mentor': true },
        no: [{ id: 'no-mentor-yet', title: 'Has not had the talk with a mentor yet', facts: { 'talked-with-mentor': false } }],
      })
    }
    if (first.includes('orientation')) {
      parts.push({
        requirement: { id: 'orientation', condition: all(holds('went-to-orientation')), reason: 'Come to an orientation first.' },
        facts: [factIn(BECOMING_A_MEMBER, 'went-to-orientation')],
        met: { 'went-to-orientation': true },
        no: [{ id: 'missed-orientation', title: 'Missed the orientation', facts: { 'went-to-orientation': false } }],
      })
    }
    if (first.includes('vouched')) {
      parts.push({
        requirement: { id: 'vouched', condition: all(holds('vouched-by-member')), reason: 'Ask a member who knows you to vouch for you.' },
        facts: [VOUCHED],
        met: { 'vouched-by-member': true },
        no: [{ id: 'nobody-vouches', title: 'New to the area, and nobody knows them yet', facts: { 'vouched-by-member': false } }],
      })
    }
    // Whatever else the group asks of someone first, each a requirement of its own.
    const steps = [
      { option: 'application', id: 'application', fact: APPLICATION_REVIEWED, reason: 'Hand in an application first: it is reviewed before anything else.', title: 'Asked to join, no application yet' },
      { option: 'committee', id: 'committee', fact: JOINED_A_COMMITTEE, reason: 'Join one of the committees first.', title: 'On no committee yet' },
      { option: 'meeting', id: 'meeting', fact: CAME_TO_A_MEETING, reason: 'Come to a members’ meeting first.', title: 'Never been to a meeting' },
      { option: 'fee', id: 'fee', fact: FEE_PAID, reason: 'Pay the fee first.', title: 'Everything done but the fee' },
      { option: 'form', id: 'form', fact: FORM_COMPLETED, reason: 'Fill in the membership form first.', title: 'No form filled in' },
      { option: 'agree', id: 'agreed', fact: AGREEMENT_SIGNED, reason: 'Read the bylaws and the rules, and agree to them, first.', title: 'Has not read the bylaws' },
    ] as const
    for (const { option, id, fact, reason, title } of steps) {
      if (!first.includes(option)) continue
      parts.push({ requirement: { id, condition: all(holds(fact.id)), reason }, facts: [fact], met: { [fact.id]: true }, no: [{ id: `without-${id}`, title, facts: { [fact.id]: false } }] })
    }
    if (chosen && appointed.seats === 'all') {
      parts.push({
        requirement: { id: 'appointed', condition: all(holds(chosen.fact.id)), reason: chosen.reason },
        facts: [chosen.fact],
        met: { [chosen.fact.id]: true },
        no: [{ id: 'not-appointed', title: `Somebody the others would like, whom ${appointed.by} has not appointed`, facts: { [chosen.fact.id]: false } }],
      })
    } else if (decides === 'members') {
      parts.push({
        requirement: {
          id: 'welcomed',
          condition: all(holds('welcomed-at-a-meeting')),
          ...instead,
          reason: 'The members have not welcomed you at a meeting yet. You are on the agenda of the next one.',
        },
        facts: [WELCOMED_AT_A_MEETING, ...alsoAsks.facts],
        met: { 'welcomed-at-a-meeting': true, ...alsoAsks.met },
        ...appointedOne('welcomed-at-a-meeting'),
        no: [{ id: 'meeting-next-week', title: 'Ready, but the meeting is next week', facts: { 'welcomed-at-a-meeting': false } }],
      })
    } else if (decides === 'committee') {
      parts.push({
        requirement: { id: 'welcomed', condition: all(holds('committee-welcomed')), ...instead, reason: 'The membership committee has not met you yet.' },
        facts: [COMMITTEE_WELCOMED, ...alsoAsks.facts],
        met: { 'committee-welcomed': true, ...alsoAsks.met },
        ...appointedOne('committee-welcomed'),
        no: [{ id: 'committee-next-week', title: 'Ready, but the membership committee meets next week', facts: { 'committee-welcomed': false } }],
      })
    }
    const described = {
      id: 'becoming-a-member',
      title: 'Becoming a member',
      topic: 'membership' as const,
      purpose: 'Members decide together how the group is run, so the group should know them, and they the group, before they join.',
      notes: BECOMING_A_MEMBER.notes,
    }
    const policy: Policy =
      parts.length === 0
        ? always({ ...described, subject: 'Anyone who asks', action: 'become a member' })
        : permission({ ...described, subject: 'An applicant', action: 'become a member' }, parts, {
            id: 'ready',
            title: 'Someone who has done everything asked',
          })
    return {
      article: 'Membership',
      sections: [
        { id: 'becoming-a-member', title: 'Becoming a member', policy: 'becoming-a-member' },
        ...(appointed ? [{ id: 'appointed-directors', title: 'Directors another organization appoints', policy: 'appointed-directors' }] : []),
      ],
      policies: [policy, ...(appointed ? [directorsAppointed(appointed)] : [])],
      voters,
    }
  },
  policies: ['becoming-a-member'],
  more: ['appointed-directors', 'joining-as-an-organization', 'sending-delegates'],
  prompts: [
    'Whether there is an age to join, and how a younger person can',
    'What someone does before they join: volunteering, an orientation, a talk',
    'Who says yes, and how quickly',
    'What someone is told if the answer is not yet',
    'That nobody is turned away for who they are',
  ],
}

export const GOOD_STANDING_BASIC: Basic = {
  id: 'good-standing',
  title: 'Good standing and voting',
  asks: 'What does a member keep up, and when may they vote?',
  why: 'Without it, nobody can say who may vote, and a close vote ends in an argument about who should have been counted.',
  questions: [
    { id: 'dues', kind: 'choice', label: 'Do members pay dues?', note: 'With dues, a member who is behind on them cannot vote. Nobody is behind before any are due. Robert’s Rules lets whoever is behind vote, unless the bylaws say otherwise, as these then will.', options: options({ yes: 'Yes', no: 'No dues' }), value: 'yes' },
    {
      id: 'dues-set-by',
      more: true,
      kind: 'choice',
      label: 'Who sets the dues?',
      note: 'What they are goes in the policies and procedures, where it is easy to change.',
      options: options({ members: 'The members, at a meeting once a year', executive: 'The executive committee, once a year' }),
      value: 'members',
    },
    {
      id: 'waivable',
      more: true,
      kind: 'choice',
      label: 'Can a member who finds the dues hard to pay have them waived?',
      options: options({ yes: 'Yes, just by asking', no: 'No' }),
      value: 'yes',
    },
    { ...WHO_KEEPS_IT, more: true, when: { question: 'dues', is: ['yes'] } },
    {
      id: 'hours',
      kind: 'number',
      label: 'How many hours a year does a member volunteer?',
      unit: 'hours',
      parts: true,
      note: 'With 0, nobody has to.',
      min: 0,
      max: 100,
      value: 12,
    },
    {
      id: 'wait',
      more: true,
      kind: 'number',
      label: 'How long is someone a member before they may vote?',
      unit: 'months',
      note: 'With 0, from the day they join, as Robert’s Rules has it. Waiting a little stops a meeting being packed with people who joined last week.',
      min: 0,
      max: 24,
      value: 0,
    },
    { id: 'attendance', more: true, kind: 'choice', label: 'Does good standing depend on coming to meetings?', options: options({ yes: 'Yes, and a meeting they were excused from counts', present: 'Yes, counting only those they come to', no: 'No' }), value: 'no' },
    { id: 'meetings', more: true, when: { question: 'attendance', is: ['yes', 'present'] }, kind: 'number', label: 'How many members’ meetings does a member come to each year?', note: 'With 0, none are asked of anyone.', min: 0, max: 24, value: 3 },
    { id: 'missed', more: true, when: { question: 'attendance', is: ['yes', 'present'] }, kind: 'number', label: 'After how many meetings missed in a row is a member no longer in good standing?', note: 'With 0, never for that alone.', min: 0, max: 12, value: 4 },
    { id: 'voters', more: true, kind: 'choice', label: 'Who may vote?', options: options({ standing: 'Every member in good standing', full: 'Only full members, as the bylaws say who those are', every: 'Every member, in good standing or not' }), value: 'standing' },
    { id: 'in-person', more: true, kind: 'choice', label: 'Does a member vote in person, with no proxies or absentee ballots?', note: 'Robert’s Rules has it so, unless the bylaws say otherwise.', options: options({ yes: 'Yes', no: 'Not necessarily' }), value: 'no' },
  ],
  build(answers) {
    // Only where good standing depends on them at all.
    const attendance = answers.choice('attendance') !== 'no'
    const excused = answers.choice('attendance') === 'yes'
    const meetings = attendance ? answers.number('meetings') : 0
    const missed = attendance ? answers.number('missed') : 0
    const fullOnly = answers.choice('voters') === 'full'
    const inPerson = answers.choice('in-person') === 'yes'
    const dues = answers.choice('dues') === 'yes'
    const byMembers = answers.choice('dues-set-by') === 'members'
    const waivable = answers.choice('waivable') === 'yes'
    const hours = answers.number('hours')
    const wait = answers.number('wait')

    const waived = byMembers
      ? factIn(MEMBER_IN_GOOD_STANDING, 'dues-waived')
      : yesNo(
          'dues-waived-by-executive',
          "the executive committee waived this year's dues for the member",
          "the executive committee did not waive this year's dues for the member"
        )
    const standing: Part[] = []
    if (dues) {
      standing.push({
        requirement: {
          id: 'dues',
          condition: all(holds('dues-up-to-date')),
          ...(waivable ? { unless: all(holds(waived.id)) } : {}),
          reason: waivable ? "What is due so far of this year's dues is not paid yet. If they are hard to pay, ask: they can be waived, and nobody has to say why." : "What is due so far of this year's dues is not paid yet.",
        },
        facts: [factIn(MEMBER_IN_GOOD_STANDING, 'dues-up-to-date'), ...(waivable ? [waived] : [])],
        met: { 'dues-up-to-date': true, ...(waivable ? { [waived.id]: false } : {}) },
        yes: waivable ? [{ id: 'waived-this-year', title: 'Could not afford the dues this year, and had them waived', facts: { 'dues-up-to-date': false, [waived.id]: true } }] : [],
        no: [{ id: 'forgot-dues', title: 'Forgot to pay this year', facts: { 'dues-up-to-date': false } }],
      })
    }
    if (hours > 0) {
      standing.push({
        requirement: { id: 'hours', condition: all(atLeast('member-hours', hours)), reason: 'Volunteer a little more this year. Any task counts: ask what needs doing.' },
        facts: [factIn(MEMBER_IN_GOOD_STANDING, 'member-hours')],
        met: { 'member-hours': hours + 20 },
        yes: [{ id: 'exactly-enough', title: `Exactly ${hours} hours this year`, facts: { 'member-hours': hours } }],
        no: [{ id: 'busy-year', title: `A busy year: ${Math.max(0, hours - 1)} hours`, facts: { 'member-hours': Math.max(0, hours - 1) } }],
      })
    }
    if (meetings > 0) {
      standing.push({
        requirement: { id: 'meetings', condition: all(atLeast('meetings-attended', meetings)), reason: `Come to ${meetings === 1 ? 'a members’ meeting' : `${meetings} members’ meetings`} each year.` },
        facts: [count('meetings-attended', excused ? 'the number of meetings they came to, or were excused from' : 'the number of meetings they came to')],
        met: { 'meetings-attended': meetings },
        no: [{ id: 'never-came', title: 'Never at a meeting this year', facts: { 'meetings-attended': 0 } }],
      })
    }
    if (missed > 0) {
      standing.push({
        requirement: { id: 'not-away', condition: all(lessThan('meetings-missed-in-a-row', missed)), reason: `Missing ${missed === 1 ? 'a meeting' : `${missed} meetings in a row`} ends good standing until you are back.` },
        facts: [MISSED_IN_A_ROW],
        met: { 'meetings-missed-in-a-row': 0 },
        no: [{ id: 'away', title: 'Away all spring', facts: { 'meetings-missed-in-a-row': missed } }],
      })
    }
    const describedStanding = {
      id: 'member-in-good-standing',
      title: 'A member in good standing',
      topic: 'membership' as const,
      purpose: MEMBER_IN_GOOD_STANDING.purpose,
    }
    const goodStanding: Policy =
      standing.length === 0
        ? always({ ...describedStanding, subject: 'Every member', verb: 'is', action: 'in good standing' })
        : permission({ ...describedStanding, subject: 'A member', verb: 'is', action: 'in good standing' }, standing, {
            id: 'keeping-up',
            title: 'Keeping up with everything',
          })

    const whoSets = whoSetsTheDues({ dues, byMembers, waivable })

    const voting: Part[] =
      answers.choice('voters') === 'every'
        ? []
        : [
            {
              requirement: { id: 'good-standing', condition: all(holds('in-good-standing')), reason: reasonOf(WHO_MAY_VOTE, 'good-standing') },
              facts: [IN_GOOD_STANDING],
              met: { 'in-good-standing': true },
              no: [{ id: 'lapsed', title: 'A long-time member who has let things lapse this year', facts: { 'in-good-standing': false } }],
            },
          ]
    if (fullOnly) {
      voting.push({
        requirement: { id: 'full-member', condition: all(holds('voting-member')), reason: 'Only full members vote.' },
        facts: [yesNo('voting-member', 'they are a full member, who may vote', 'they are not a full member yet')],
        met: { 'voting-member': true },
        no: [{ id: 'not-full-yet', title: 'A new member, not full yet', facts: { 'voting-member': false } }],
      })
    }
    if (inPerson) {
      voting.push({
        requirement: { id: 'in-person', condition: all(holds('at-the-meeting'), fails('through-representative')), reason: 'Only in person: no proxies, and no absentee ballots.' },
        facts: [yesNo('at-the-meeting', 'they are at the meeting', 'they are not there'), yesNo('through-representative', 'they vote by proxy or absentee ballot', 'they vote themselves')],
        met: { 'at-the-meeting': true, 'through-representative': false },
        no: [{ id: 'by-proxy', title: 'Away, and voting by proxy', facts: { 'at-the-meeting': false, 'through-representative': true } }],
      })
    }
    if (wait > 0) {
      voting.push({
        requirement: {
          id: 'been-a-member',
          condition: all(atLeast('time-since-joined', wait)),
          reason: `New members vote once they have been members for ${months(wait)}.`,
        },
        facts: [TIME_SINCE_JOINED],
        met: { 'time-since-joined': wait + 36 },
        yes: [{ id: 'just-long-enough', title: `Joined exactly ${months(wait)} ago`, facts: { 'time-since-joined': wait } }],
        no: [
          {
            id: 'just-joined',
            title: wait > 1 ? `Joined ${months(wait - 1)} and two weeks ago` : 'Joined two weeks ago',
            facts: { 'time-since-joined': wait - 0.5 },
          },
        ],
      })
    }
    const mayVote = orAlways(
      permission({ id: 'who-may-vote', title: 'Who may vote', topic: 'voting', purpose: WHO_MAY_VOTE.purpose, subject: 'A member', action: 'vote at a meeting' }, voting, {
        id: 'long-time-member',
        title: 'A member of three years, in good standing',
      })
    )

    return {
      article: 'Membership',
      sections: [
        { id: 'member-in-good-standing', title: 'A member in good standing', policy: 'member-in-good-standing' },
        { id: 'who-sets-the-dues', title: 'Who sets the dues', policy: 'who-sets-the-dues' },
        { id: 'who-may-vote', title: 'Who may vote', policy: 'who-may-vote' },
      ],
      policies: [goodStanding, whoSets, mayVote, ...(dues ? [recordOfDues(answers.text(WHO_KEEPS_IT.id))] : [])],
      chapter: 'Dues',
    }
  },
  policies: ['member-in-good-standing', 'who-may-vote', 'who-sets-the-dues'],
  more: [DUES_KEPT_BY],
  prompts: [
    'Whether members pay dues, and who sets them',
    'What happens when someone cannot afford them',
    'Whether members volunteer some hours a year',
    'How long someone is a member before they vote',
    'What good standing lets a member do',
  ],
}

export const MEMBERSHIP_ENDS_BASIC: Basic = {
  id: 'membership-ends',
  title: 'When membership ends',
  asks: 'How does someone stop being a member, and how can the members end it?',
  why: 'Ending someone’s membership is the hardest thing a group does. Deciding how in the middle of a falling-out makes it unfair, or makes it look so.',
  questions: [
    {
      id: 'lapse',
      kind: 'number',
      label: 'After how long out of good standing does a membership end on its own?',
      unit: 'months',
      note: 'With 0, it never ends on its own: only when the member leaves, or the members end it.',
      min: 0,
      max: 36,
      value: 12,
    },
    {
      id: 'notice',
      more: true,
      kind: 'number',
      label: 'How long before the meeting is the member told, in writing, why?',
      unit: 'days',
      note: 'About 30 gives somebody time to prepare an answer.',
      min: 0,
      max: 60,
      value: 30,
    },
    {
      id: 'hearing',
      more: true,
      kind: 'choice',
      label: 'Is the member offered a hearing first?',
      options: options({ yes: ['Yes', 'They hear what is said, can answer it, and can bring another member to speak for them.'], no: 'No' }, 'yes'),
      value: 'yes',
    },
    {
      id: 'ballot',
      more: true,
      kind: 'choice',
      label: 'How do the members vote on it?',
      options: options({ secret: ['On paper, in secret', 'So that nobody has to vote against a neighbor in front of them.'], hands: 'By a show of hands' }, 'secret'),
      value: 'secret',
    },
    {
      id: 'share',
      kind: 'choice',
      label: 'How many of the votes does it take?',
      options: options({ majority: SHARES.majority.label, 'two-thirds': SHARES['two-thirds'].label, 'three-quarters': SHARES['three-quarters'].label }, 'two-thirds'),
      value: 'two-thirds',
    },
    { id: 'cure', more: true, kind: 'choice', label: 'Does the member first have time to put the problem right?', options: options({ yes: 'Yes: only if it goes on after that', no: 'No' }), value: 'no' },
  ],
  build(answers) {
    const cure = answers.choice('cure') === 'yes'
    const lapse = answers.number('lapse')
    const notice = answers.number('notice')
    const hearing = answers.choice('hearing') === 'yes'
    const share = answers.choice('share') as ShareName
    const secret = answers.choice('ballot') === 'secret'

    const cast = 12
    const needed = enough(share, cast)
    const parts: Part[] = []
    if (notice > 0) {
      parts.push({
        requirement: { id: 'notice', condition: all(atLeast('notice-given', notice)) },
        facts: [factIn(ENDING_A_MEMBERSHIP, 'notice-given')],
        met: { 'notice-given': notice + 14 },
        yes: [{ id: 'notice-on-time', title: `Told exactly ${days(notice)} ahead`, facts: { 'notice-given': notice } }],
        no: [{ id: 'notice-late', title: `Told only ${days(notice - 1)} ahead`, facts: { 'notice-given': notice - 1 } }],
      })
    }
    if (hearing) {
      parts.push({
        requirement: { id: 'hearing', condition: all(holds('offered-hearing')) },
        facts: [factIn(ENDING_A_MEMBERSHIP, 'offered-hearing')],
        met: { 'offered-hearing': true },
        no: [{ id: 'no-hearing', title: 'Never offered a hearing', facts: { 'offered-hearing': false } }],
      })
    }
    if (cure) {
      parts.push({
        requirement: { id: 'after-the-cure', condition: all(holds('cure-period-over')), reason: 'Only if the problem goes on after the time they were given to put it right.' },
        facts: [yesNo('cure-period-over', 'the problem went on after the time to put it right', 'that time is not over, or it was put right')],
        met: { 'cure-period-over': true },
        no: [{ id: 'still-curing', title: 'Still putting it right', facts: { 'cure-period-over': false } }],
      })
    }
    parts.push({
      requirement: { id: 'votes', condition: all(shareTest('votes-for', share, 'votes-cast')) },
      facts: [VOTES_FOR, VOTES_CAST],
      met: { 'votes-for': cast, 'votes-cast': cast },
      yes: [{ id: 'just-enough', title: `${needed} of ${cast} agree`, facts: { 'votes-for': needed } }],
      no: [{ id: 'not-enough', title: `${needed - 1} of ${cast} agree`, facts: { 'votes-for': needed - 1 } }],
    })
    const ending = permission(
      {
        id: 'ending-a-membership',
        title: 'Ending a membership',
        topic: 'membership',
        purpose: ENDING_A_MEMBERSHIP.purpose,
        notes: ENDING_A_MEMBERSHIP.notes,
        subject: 'The members',
        action: "end someone's membership",
      },
      parts,
      { id: 'everyone-agrees', title: `Every one of the ${inWords(cast)} who vote agrees` }
    )
    return {
      article: 'Membership',
      sections: [
        { id: 'leaving', title: 'Leaving', policy: 'leaving' },
        { id: 'a-fair-hearing', title: 'A fair hearing', policy: 'a-fair-hearing' },
        { id: 'ending-a-membership', title: 'Ending a membership', policy: 'ending-a-membership' },
      ],
      policies: [leaving(lapse), aFairHearing({ hearing, secret }), ending],
    }
  },
  policies: ['ending-a-membership'],
  more: ['leaving', 'a-fair-hearing'],
  prompts: [
    'How a member leaves',
    'Whether a membership ends on its own when someone stops keeping up',
    'How much notice someone gets, and why, before the members decide',
    'Whether they are heard first, and can bring someone',
    'How many of the votes it takes',
  ],
}

