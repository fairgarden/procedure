import { inWords, options, permission, phrase, type Part } from '../basics/write.ts'
import { dayAnswered, WHEN_IT_MEETS, WHICH_MONTHS } from '../basics/meetings.ts'
import { idFrom, MONTHS, type ChoicePolicy, type Month, type StatementPolicy } from '../model.ts'
import type { Question } from '../questions.ts'
import { monthsFrom } from '../regular-days.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { AGREEMENT_SIGNED, CAME_TO_A_MEETING, FEE_PAID, FORM_COMPLETED, JOINED_A_COMMITTEE, MEMBERS_VOTED } from './facts.ts'
import { all, answer, any, answeredBy, atLeast, atMost, count, duration, fails, holds, yesNo } from './helpers.ts'
import { dayTerms } from './meeting.ts'
import { listOf, routine, words } from './terms.ts'

/**
 * What a group writes down about belonging to it, beyond who may join: what
 * members may expect and what they give, volunteers, organizations as
 * members, rejoining after removal, acting in an emergency, and the
 * executive's own meetings. Each writes the policy a standard names as its
 * usual one: see `standards.ts`.
 */

const statement = (id: string, title: string, topic: StatementPolicy['topic'], purpose: string, text: string, more: Partial<StatementPolicy> = {}): StatementPolicy => ({ id, title, topic, kind: 'statement', purpose, text, ...more })
const yesOrNo = options({ yes: 'Yes', no: 'No' })

/** A list's rows, each named once, in the words as they go in a sentence. */
const listed = (rows: readonly Readonly<Record<string, string>>[], column: string, fallback: string) => {
  const taken: string[] = []
  return rows.flatMap((row) => {
    const label = row[column]?.trim()
    if (!label) return []
    const id = idFrom(label, taken, fallback)
    taken.push(id)
    return [{ id, label: phrase(label).replace(/^./, (first) => first.toLowerCase()) }]
  })
}

// What members may expect and what they give, volunteers, logging the work, dues in hardship, and signing the bylaws.
const MEMBERS: Starter = asked({
  id: 'members-and-volunteers',
  stage: 'bylaws',
  title: 'Members and volunteers',
  description: 'What every member may expect and what each gives, how volunteers differ, where volunteer work is logged, dues for someone who cannot afford them, and signing the bylaws.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    {
      id: 'rights',
      kind: 'rows',
      label: 'What may every member expect?',
      columns: [{ id: 'right', label: 'Right' }],
      value: [{ right: 'A key to the gate and the shed' }, { right: 'A plot to tend' }, { right: 'A vote in what the group does' }, { right: 'A chance to serve as an officer' }],
      elsewhere: [{ right: 'A say in what the group does, and a vote on it' }, { right: 'Notice of every meeting' }, { right: 'To see the budget and the minutes' }, { right: 'A chance to serve as an officer' }],
      most: 10,
    },
    {
      id: 'duties',
      kind: 'rows',
      label: 'What does every member do?',
      columns: [{ id: 'duty', label: 'Duty' }],
      value: [
        { duty: 'Keeps their plot, and the space, clean' },
        { duty: 'Helps with the group’s activities' },
        { duty: 'Takes a turn keeping the space open' },
        { duty: 'Treats everyone with respect' },
        { duty: 'Says when they cannot do their part, and finds someone to help' },
      ],
      elsewhere: [{ duty: 'Helps with the group’s activities' }, { duty: 'Comes to meetings when they can' }, { duty: 'Treats everyone with respect' }, { duty: 'Says when they cannot do their part, and finds someone to help' }],
      most: 12,
    },
    { id: 'volunteers', kind: 'choice', label: 'Can someone volunteer without becoming a member?', options: yesOrNo, value: 'yes' },
    { id: 'hardship', kind: 'choice', label: 'Can dues be worked out with someone who cannot afford them?', options: yesOrNo, value: 'yes' },
    { id: 'log', kind: 'text', label: 'Where is volunteer work logged?', value: 'the log book, or the online form', more: true },
    { id: 'kept', kind: 'text', label: 'Where is a signed copy of the bylaws kept?', value: 'the shed', elsewhere: 'the secretary’s files', more: true },
  ],
  fill(answers) {
    const rights = listed(answers.rows('rights'), 'right', 'right')
    const duties = listed(answers.rows('duties'), 'duty', 'duty')
    const volunteers = answers.choice('volunteers') === 'yes'
    const hardship = answers.choice('hardship') === 'yes'
    const relief: ChoicePolicy = {
      id: 'dues-in-hardship',
      title: 'Dues in hardship',
      topic: 'membership',
      kind: 'choice',
      purpose: 'Nobody is kept out of the group only for being unable to pay.',
      lead: 'A member pays',
      facts: [yesNo('unable-to-afford', 'they cannot afford the dues', 'they can afford them')],
      outcomes: [
        { id: 'dues', label: 'the dues' },
        { id: 'arranged', label: 'what is worked out with them: more volunteer hours, dues another member gives, or donations' },
      ],
      cases: [{ id: 'hardship', condition: all(holds('unable-to-afford')), outcome: 'arranged' }],
      otherwise: 'dues',
      examples: [answer('paying', 'A member paying in the spring', 'dues', { 'unable-to-afford': false }), answer('laid-off', 'A member laid off this winter', 'arranged', { 'unable-to-afford': true })],
    }
    return {
      procedures: [],
      policies: [
        statement('members-rights', 'Members’ rights', 'membership', 'Everyone knows what belonging gives them.', 'Every member may expect {rights}.', {
          terms: [rights.length > 0 ? listOf('rights', 'What every member may expect', rights) : words('rights', 'What every member may expect', 'to be treated as every other member is')],
        }),
        statement('what-members-do', 'What members do', 'membership', 'Everyone knows what belonging asks of them.', 'Every member {duties}.', {
          terms: [duties.length > 0 ? listOf('duties', 'What every member does', duties) : words('duties', 'What every member does', 'does their share of the work')],
        }),
        ...(volunteers
          ? [
              statement(
                'what-volunteers-do',
                'What volunteers do',
                'membership',
                'Anyone can help, without taking on all that a member does.',
                'Volunteers help without a member’s responsibilities: they {volunteers-skip}. They come after members for anything there is not enough of, and get a key only as the members decide.',
                { terms: [words('volunteers-skip', 'What volunteers do not do', 'pay no dues, need not come to meetings, and do not speak for the group')] }
              ),
            ]
          : []),
        statement(
          'logging-volunteer-work',
          'Logging volunteer work',
          'volunteers',
          'Everyone’s work is counted, and anyone can see what needs doing.',
          'Volunteer work is anything others would value that takes your attention: sweeping, watering, picking up litter, committee tasks, planning, helping at an event. It counts once it is logged, in {log}, with when it started.',
          { terms: [words('log', 'Where volunteer work is logged', phrase(answers.text('log')))] }
        ),
        ...(hardship ? [relief] : []),
        statement(
          'signing-the-bylaws',
          'Signing the bylaws',
          'membership',
          'The bylaws are the members’ own, and kept where anyone can read them.',
          'Members sign these bylaws to show they made them, and later members to show they have read them and will keep them. A signed copy is kept in {kept}.',
          { terms: [words('kept', 'Where a signed copy is kept', phrase(answers.text('kept')))] }
        ),
      ],
      bylaws: {
        article: 'Membership',
        sections: [
          { id: 'members-rights', title: 'Members’ rights', policy: 'members-rights' },
          { id: 'what-members-do', title: 'What members do', policy: 'what-members-do' },
          ...(volunteers ? [{ id: 'what-volunteers-do', title: 'What volunteers do', policy: 'what-volunteers-do' }] : []),
          ...(hardship ? [{ id: 'dues-in-hardship', title: 'Dues in hardship', policy: 'dues-in-hardship' }] : []),
          { id: 'signing-the-bylaws', title: 'Signing the bylaws', policy: 'signing-the-bylaws' },
        ],
      },
    }
  },
})

// Organizations as members: joining as one, being sponsored, and what sponsorship gives.
const ORGANIZATIONS: Starter = asked({
  id: 'organizations-as-members',
  stage: 'bylaws',
  title: 'Organizations as members',
  description: 'How a school, a congregation or another group joins as a member through its representatives, and how one can be sponsored instead, and what that gives it.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    { id: 'representatives', kind: 'number', label: 'How many representatives may an organization name?', min: 1, max: 5, value: 2 },
    { id: 'hours', kind: 'number', unit: 'hours', label: 'How many hours does an organization volunteer to join?', min: 0, max: 40, value: 2 },
    { id: 'sponsored', kind: 'choice', label: 'Can the group sponsor an organization instead?', options: yesOrNo, value: 'yes' },
    { id: 'meetings', kind: 'number', label: 'How many members’ meetings does a sponsored organization’s representative come to each season?', min: 0, max: 12, value: 2, when: { question: 'sponsored', is: ['yes'] }, more: true },
    { id: 'review', kind: 'text', label: 'How often are sponsorships reviewed?', value: 'every year', when: { question: 'sponsored', is: ['yes'] }, more: true },
  ],
  fill(answers) {
    const representatives = answers.number('representatives')
    const hours = answers.number('hours')
    const sponsored = answers.choice('sponsored') === 'yes'
    const meetings = answers.number('meetings')
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'an-organization-joining', title: 'An organization joining', topic: 'membership', purpose: 'A school or a congregation can belong, with people who answer for it.', subject: 'An organization', action: 'join as a member for the season' },
          [
            {
              requirement: {
                id: 'representatives',
                condition: all(atMost('representatives', representatives)),
                reason: `It names ${representatives === 1 ? 'a representative' : `no more than ${inWords(representatives)} representatives`}, who agree to the bylaws and rules, answer for its members’ conduct, and hold its key.`,
              },
              facts: [count('representatives', 'the number of representatives it names')],
              met: { representatives },
              no: [{ id: 'crowd', title: 'A whole class named as representatives', facts: { representatives: representatives + 1 } }],
            },
            ...(hours > 0
              ? [
                  {
                    requirement: { id: 'hours', condition: all(atLeast('applicant-hours', hours)), reason: `It volunteers ${hours === 1 ? 'an hour' : `${hours} hours`} first.` },
                    facts: [duration('applicant-hours', 'the time the applicant has volunteered', 'hours')],
                    met: { 'applicant-hours': hours },
                    no: [{ id: 'no-hours', title: 'No hours yet', facts: { 'applicant-hours': hours - 1 } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'committee', condition: all(holds('joined-a-committee')), reason: 'It joins a committee.' },
              facts: [JOINED_A_COMMITTEE],
              met: { 'joined-a-committee': true },
              no: [{ id: 'no-committee', title: 'On no committee', facts: { 'joined-a-committee': false } }],
            },
            {
              requirement: { id: 'meeting', condition: all(holds('came-to-a-meeting')), reason: 'A representative comes to a members’ meeting.' },
              facts: [CAME_TO_A_MEETING],
              met: { 'came-to-a-meeting': true },
              no: [{ id: 'no-meeting', title: 'Never at a meeting', facts: { 'came-to-a-meeting': false } }],
            },
            {
              requirement: { id: 'fee', condition: all(holds('fee-paid')), reason: 'It pays the season’s fee.' },
              facts: [FEE_PAID],
              met: { 'fee-paid': true },
              no: [{ id: 'unpaid', title: 'The fee still owed', facts: { 'fee-paid': false } }],
            },
            {
              requirement: { id: 'form', condition: all(holds('form-completed')), reason: 'Its representatives fill in the membership form.' },
              facts: [FORM_COMPLETED],
              met: { 'form-completed': true },
              no: [{ id: 'no-form', title: 'No form filled in', facts: { 'form-completed': false } }],
            },
            {
              requirement: { id: 'agreed', condition: all(holds('agreement-signed')), reason: 'They agree to the bylaws and the rules.' },
              facts: [AGREEMENT_SIGNED],
              met: { 'agreement-signed': true },
              no: [{ id: 'unsigned', title: 'The rules not yet agreed to', facts: { 'agreement-signed': false } }],
            },
          ],
          { id: 'school', title: 'A school, two teachers named, every step done' }
        ),
        ...(sponsored
          ? [
              permission(
                { id: 'a-sponsored-organization', title: 'A sponsored organization', topic: 'membership', purpose: 'An organization the group supports keeps in touch, and keeps its side.', subject: 'An organization', action: 'be sponsored by the group' },
                [
                  {
                    requirement: { id: 'joined', condition: all(holds('group-requirements-met')), reason: 'It meets every requirement of an organization joining.' },
                    facts: [answeredBy('an-organization-joining', yesNo('group-requirements-met', 'it meets every requirement of an organization joining', 'it does not'))],
                    met: { 'group-requirements-met': true },
                    no: [{ id: 'not-joined', title: 'Never joined', facts: { 'group-requirements-met': false } }],
                  },
                  ...(meetings > 0
                    ? [
                        {
                          requirement: { id: 'meetings', condition: all(atLeast('representative-meetings', meetings)), reason: `A representative comes to ${meetings === 1 ? 'a members’ meeting' : `${inWords(meetings)} members’ meetings`} each season.` },
                          facts: [count('representative-meetings', 'the members’ meetings a representative came to this season')],
                          met: { 'representative-meetings': meetings },
                          no: [{ id: 'absent', title: 'Not seen at a meeting all season', facts: { 'representative-meetings': meetings - 1 } }],
                        },
                      ]
                    : []),
                  {
                    requirement: { id: 'in-touch', condition: all(holds('in-touch')), reason: 'It keeps in touch with the group’s leaders about its use of the space.' },
                    facts: [yesNo('in-touch', 'it keeps in touch with the leaders', 'nobody hears from it')],
                    met: { 'in-touch': true },
                    no: [{ id: 'silent', title: 'Nobody has heard from it since May', facts: { 'in-touch': false } }],
                  },
                  {
                    requirement: { id: 'terms', condition: all(holds('terms-kept')), reason: 'It keeps to its agreed terms, signs and publicity.' },
                    facts: [yesNo('terms-kept', 'it keeps to its agreed terms', 'it went beyond them')],
                    met: { 'terms-kept': true },
                    no: [{ id: 'banner', title: 'Its banner on the gate, unagreed', facts: { 'terms-kept': false } }],
                  },
                  {
                    requirement: { id: 'contribution', condition: all(holds('contribution-accepted')), reason: 'It gives a yearly contribution the members accept, in money or in kind.' },
                    facts: [yesNo('contribution-accepted', 'the members accepted its contribution', 'it gave none the members accepted')],
                    met: { 'contribution-accepted': true },
                    no: [{ id: 'nothing-given', title: 'Nothing given this year', facts: { 'contribution-accepted': false } }],
                  },
                ],
                { id: 'youth-group', title: 'A youth group, in touch all season' }
              ),
              statement(
                'what-sponsorship-gives',
                'What sponsorship gives',
                'membership',
                'A sponsored organization knows what it has, and what it does not.',
                'Sponsorship gives an organization no ownership of the space, no right to anything it shares out, no use of it to itself, and no say on the group’s behalf. Sponsorships are reviewed {review}, and may be renewed, changed or ended.',
                { terms: [words('review', 'How often sponsorships are reviewed', phrase(answers.text('review')))] }
              ),
            ]
          : []),
      ],
      bylaws: {
        article: 'Membership',
        sections: [
          { id: 'an-organization-joining', title: 'An organization joining', policy: 'an-organization-joining' },
          ...(sponsored
            ? [
                { id: 'a-sponsored-organization', title: 'A sponsored organization', policy: 'a-sponsored-organization' },
                { id: 'what-sponsorship-gives', title: 'What sponsorship gives', policy: 'what-sponsorship-gives' },
              ]
            : []),
        ],
      },
    }
  },
})

const REJOINING = { season: 'Once the next season comes', vote: 'When the members vote them back in', either: 'Either' } as const

// When membership is at risk: rejoining after removal, suspending in an emergency, and who presides over a grievance.
const AT_RISK: Starter = asked({
  id: 'when-membership-is-at-risk',
  stage: 'bylaws',
  title: 'Rejoining, emergencies and grievances',
  description: 'How someone removed can rejoin, when the executive can suspend a member at once, and who presides over a grievance against the president.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    { id: 'rejoin', kind: 'choice', label: 'How does someone who was removed rejoin?', options: options(REJOINING), value: 'either' },
    { id: 'requirements', kind: 'choice', more: true, label: 'Do they meet every requirement of joining again first?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
    { id: 'allows', kind: 'choice', more: true, label: 'Can what they were removed for rule out rejoining?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'approving', kind: 'number', label: 'How many of the executive approve suspending a member at once?', min: 1, max: 9, value: 3 },
    { id: 'presides', kind: 'text', who: true, label: 'Who presides over a grievance against the president?', value: 'the vice-president' },
  ],
  fill(answers) {
    const rejoin = answers.choice('rejoin') as keyof typeof REJOINING
    const approving = answers.number('approving')
    const presides = phrase(answers.text('presides'))
    const season = yesNo('next-season', 'the next season has come', 'it is still the same season')
    const back: Part =
      rejoin === 'season'
        ? {
            requirement: { id: 'back', condition: all(holds('next-season')), reason: 'Once the next season comes.' },
            facts: [season],
            met: { 'next-season': true },
            no: [{ id: 'same-season', title: 'Removed in June, back in August', facts: { 'next-season': false } }],
          }
        : rejoin === 'vote'
          ? {
              requirement: { id: 'back', condition: all(holds('members-voted')), reason: 'When the members vote them back in.' },
              facts: [MEMBERS_VOTED],
              met: { 'members-voted': true },
              no: [{ id: 'unvoted', title: 'Back with no vote', facts: { 'members-voted': false } }],
            }
          : {
              requirement: { id: 'back', condition: any(holds('next-season'), holds('members-voted')), reason: 'Once the next season comes, or sooner when the members vote them back in.' },
              facts: [season, MEMBERS_VOTED],
              met: { 'next-season': true, 'members-voted': false },
              no: [{ id: 'same-season', title: 'Removed in June, back in August, with no vote', facts: { 'next-season': false } }],
              yes: [{ id: 'voted-back', title: 'Voted back in the same season', facts: { 'next-season': false, 'members-voted': true } }],
            }
    const presiding: ChoicePolicy = {
      id: 'who-presides-over-a-grievance',
      title: 'Who presides over a grievance',
      topic: 'grievances',
      kind: 'choice',
      purpose: 'Nobody presides over a grievance against themselves.',
      lead: 'A grievance is presided over by',
      facts: [yesNo('against-the-president', 'it is against the president', 'it is against someone else')],
      outcomes: [
        { id: 'president', label: 'the president' },
        { id: 'next', label: presides },
      ],
      cases: [{ id: 'against-the-president', condition: all(holds('against-the-president')), outcome: 'next' }],
      otherwise: 'president',
      examples: [answer('member', 'A grievance against a member', 'president', { 'against-the-president': false }), answer('president', 'A grievance against the president', 'next', { 'against-the-president': true })],
    }
    // Every requirement of joining met again: unless, where a vote of the members is enough by itself, they vote them back.
    const requirements: Part[] =
      answers.choice('requirements') === 'yes'
        ? [
            {
              requirement: { id: 'requirements', condition: all(holds('requirements-met')), ...(rejoin === 'either' ? { unless: all(holds('members-voted')) } : {}), reason: 'With every requirement of joining met again.' },
              facts: [yesNo('requirements-met', 'they meet every requirement of joining again', 'they do not meet them all'), ...(rejoin === 'either' ? [MEMBERS_VOTED] : [])],
              met: { 'requirements-met': true, ...(rejoin === 'either' ? { 'members-voted': false } : {}) },
              no: [{ id: 'dues-unpaid', title: 'Back the next spring, dues unpaid', facts: { 'requirements-met': false } }],
            },
          ]
        : []
    const allowed: Part[] =
      answers.choice('allows') === 'yes'
        ? [
            {
              requirement: { id: 'allowed', condition: all(holds('problem-allows')), reason: 'Unless what they were removed for rules it out.' },
              facts: [yesNo('problem-allows', 'what they were removed for allows it', 'what they were removed for rules it out')],
              met: { 'problem-allows': true },
              no: [{ id: 'theft', title: 'Removed for theft', facts: { 'problem-allows': false } }],
            },
          ]
        : []
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'rejoining-after-removal', title: 'Rejoining after removal', topic: 'membership', purpose: 'Removal need not be forever.', subject: 'Someone removed from the group', action: 'rejoin' },
          [back, ...requirements, ...allowed],
          { id: 'spring', title: 'Back the next spring, after a neglected plot' }
        ),
        permission(
          { id: 'suspending-in-an-emergency', title: 'Suspending in an emergency', topic: 'membership', purpose: 'The group can act at once against a real risk, and the members still decide.', subject: 'The executive', action: 'suspend a member at once, before the members review it' },
          [
            {
              requirement: { id: 'risk', condition: all(holds('immediate-risk')), reason: 'Only with good reason to believe the member puts people, property or the group’s work at risk.' },
              facts: [yesNo('immediate-risk', 'there is good reason to believe they put someone or something at risk', 'there is no such reason')],
              met: { 'immediate-risk': true },
              no: [{ id: 'grudge', title: 'An old quarrel, and no risk', facts: { 'immediate-risk': false } }],
            },
            {
              requirement: { id: 'approved', condition: all(atLeast('executive-approving', approving)), reason: `${approving === 1 ? 'One' : `At least ${inWords(approving)}`} of the executive approve it.` },
              facts: [count('executive-approving', 'the number of the executive who approve it')],
              met: { 'executive-approving': approving },
              no: [{ id: 'too-few', title: approving === 1 ? 'Nobody approved' : 'One short of enough', facts: { 'executive-approving': approving - 1 } }],
            },
            {
              requirement: { id: 'recused', condition: all(holds('involved-recused')), reason: 'Anyone involved steps aside.' },
              facts: [yesNo('involved-recused', 'anyone involved stepped aside', 'someone involved took part')],
              met: { 'involved-recused': true },
              no: [{ id: 'involved', title: 'The officer in the quarrel voted', facts: { 'involved-recused': false } }],
            },
            {
              requirement: { id: 'reviewed', condition: all(holds('reviewed-at-next-meeting')), reason: 'The members review it at their next meeting.' },
              facts: [yesNo('reviewed-at-next-meeting', 'it goes to the members at their next meeting', 'it never goes to the members')],
              met: { 'reviewed-at-next-meeting': true },
              no: [{ id: 'quiet', title: 'Kept from the members', facts: { 'reviewed-at-next-meeting': false } }],
            },
          ],
          { id: 'threats', title: 'Threats against a member, three agreeing' }
        ),
        presiding,
      ],
      bylaws: {
        article: 'Discipline',
        sections: [
          { id: 'rejoining-after-removal', title: 'Rejoining after removal', policy: 'rejoining-after-removal' },
          { id: 'suspending-in-an-emergency', title: 'Suspending in an emergency', policy: 'suspending-in-an-emergency' },
          { id: 'who-presides-over-a-grievance', title: 'Who presides over a grievance', policy: 'who-presides-over-a-grievance' },
        ],
      },
    }
  },
})

// The executive's own meetings, filling an office until the next election, a conflict at a meeting, and staffing the committees.
const LEADERS: Starter = asked({
  id: 'leaders-meetings-and-committees',
  stage: 'officers',
  title: 'The executive’s meetings',
  description: 'How often the executive meets, filling an office until the next election, staying through a conflict at a meeting, and spreading the members across the committees.',
  topic: 'officers',
  chapter: 'Officers',
  questions: [
    { id: 'often', kind: 'number', unit: 'months', label: 'Every how many months does the executive meet?', min: 1, max: 12, value: 2 },
    ...WHICH_MONTHS({ more: true }),
    {
      id: 'same-day',
      quiet: true,
      more: true,
      kind: 'choice',
      label: 'Always on the same day?',
      options: options({ no: ['No, as it suits', 'Whoever is on it finds a day each time.'], yes: ['Yes', 'Everybody keeps it free, and the members know when it meets.'] }),
      value: 'no',
    },
    ...WHEN_IT_MEETS({ week: 'third', day: 'tuesday' }).map((question): Question => ({ ...question, more: true, when: { question: 'same-day', is: ['yes'] } })),
    { id: 'spread', kind: 'text', label: 'How are the members spread across the committees?', value: 'evenly, among those not on the executive', more: true },
  ],
  fill(answers) {
    const often = answers.number('often')
    // From one month to another, as often as that; and every so many months of a year that has no end, without them.
    const season = answers.choice('year') === 'some' ? monthsFrom(answers.choice('first-month') as Month, answers.choice('last-month') as Month) : MONTHS
    const { terms: day, words: onTheDay } =
      answers.choice('same-day') === 'yes'
        ? { terms: dayTerms('the executive meets', dayAnswered(answers, 'monthly')).filter(({ id }) => id !== 'often' && id !== 'months'), words: ', on the {week} {day}, from {starts} to {ends}' }
        : { terms: [], words: '' }
    return {
      procedures: [
        {
          id: 'holding-an-executive-meeting',
          title: 'Holding an executive meeting',
          purpose: 'The executive meets in the open, on time, and plans the year with everyone welcome.',
          carriesOut: { policy: 'the-executives-meetings', term: 'meets' },
          outcome: 'The executive has met, and the members know what it decided',
          steps: [
            { id: 'meet', actor: 'The executive', action: 'meets, and any member may come', policies: [] },
            { id: 'plan', actor: 'The executive', action: 'once a year, beside the annual meeting, reviews the season and sets the next year’s priorities and budget', policies: [] },
          ],
        },
      ],
      policies: [
        statement(
          'the-executives-meetings',
          'The executive’s meetings',
          'meetings',
          'The executive meets in the open, and plans the year with everyone welcome.',
          `The executive meets {meets}${onTheDay}, and as needed out of season. Once a year, beside the annual meeting, it reviews the past season and sets the next year’s priorities and budget. Every member may come.`,
          { terms: [routine('meets', 'How often the executive meets', { every: often, unit: 'month', ...(season.length === MONTHS.length ? {} : { months: [...season] }) }), ...day] }
        ),
        permission(
          { id: 'filling-an-office-for-now', title: 'Filling an office for now', topic: 'officers', purpose: 'No office stands empty until the next election.', subject: 'Someone', action: 'fill an empty office until the next election' },
          [
            {
              requirement: { id: 'elected', condition: all(holds('elected')), unless: all(fails('contested')), reason: 'The members find a volunteer; where more than one wants it, they hold an election.' },
              facts: [yesNo('contested', 'more than one wants it', 'only one offered'), yesNo('elected', 'the members elected them', 'nobody held an election')],
              met: { contested: true, elected: true },
              no: [{ id: 'unelected', title: 'Two wanted it, and nobody voted', facts: { elected: false } }],
              yes: [{ id: 'only-one', title: 'The only volunteer', facts: { contested: false, elected: false } }],
            },
          ],
          { id: 'elected', title: 'Chosen from two, by election' }
        ),
        permission(
          { id: 'settling-a-conflict-at-a-meeting', title: 'Settling a conflict at a meeting', topic: 'meetings', purpose: 'A conflict at a meeting is settled, not walked away from.', subject: 'A member in a conflict at a meeting', action: 'leave the meeting' },
          [
            {
              requirement: { id: 'settled', condition: any(holds('conflict-resolved'), holds('on-the-next-agenda')), reason: 'Not until it is resolved, or put on the next agenda to be resolved.' },
              facts: [yesNo('conflict-resolved', 'it is resolved', 'it is not resolved'), yesNo('on-the-next-agenda', 'it is on the next agenda', 'it is on no agenda')],
              met: { 'conflict-resolved': true, 'on-the-next-agenda': false },
              no: [{ id: 'walked-out', title: 'Walking out mid-argument', facts: { 'conflict-resolved': false } }],
              yes: [{ id: 'next-time', title: 'Put on the next agenda', facts: { 'conflict-resolved': false, 'on-the-next-agenda': true } }],
            },
          ],
          { id: 'resolved', title: 'Settled, then home' }
        ),
        statement(
          'staffing-the-committees',
          'Staffing the committees',
          'volunteers',
          'Every committee has enough hands, and nobody carries too much.',
          'Each committee has enough active members to do its work without overburdening anyone. At the start of each season the members are spread across the committees {spread}; each committee’s head says what it needs, and the executive may ask more to join one with more work. Committee work, logged, counts toward a member’s volunteer hours.',
          { terms: [words('spread', 'How the members are spread across the committees', phrase(answers.text('spread')))] }
        ),
      ],
      // When it meets is for the executive to say, and to change, and stands among its own.
      ofLead: true,
      bylaws: {
        article: 'Officers',
        sections: [
          { id: 'filling-an-office-for-now', title: 'Filling an office for now', policy: 'filling-an-office-for-now' },
          { id: 'settling-a-conflict-at-a-meeting', title: 'Settling a conflict at a meeting', policy: 'settling-a-conflict-at-a-meeting' },
        ],
      },
    }
  },
})

/** Who sees to somebody who asks to join, which Members goes by when it cannot know everything the rule for joining asks. */
const APPLICANTS: Starter = asked({
  id: 'looking-over-applicants',
  stage: 'running',
  title: 'Somebody asks to join',
  description: 'Who looks over what somebody has done to join, and says when they are a member; and whether they are a member in full at once. Members goes by it.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    { id: 'who', kind: 'text', who: true, label: 'Who looks it over?', value: 'an officer' },
    { id: 'first', kind: 'choice', label: 'What are they at first?', options: options({ active: 'A member in full', probationary: 'A member on trial' }), value: 'active' },
  ],
  fill(answers) {
    const who = phrase(answers.text('who'))
    const alone = (id: string, title: string, purpose: string, lead: string, outcomes: ChoicePolicy['outcomes'], otherwise: string, notes?: string): ChoicePolicy => ({
      id, title, topic: 'other', kind: 'choice', purpose, ...(notes ? { notes } : {}), lead, outcomes, cases: [], otherwise, facts: [],
      examples: [{ id: 'anybody', title: 'Anybody who asks', facts: {}, expect: { outcome: otherwise } }],
    })
    return {
      procedures: [
        {
          id: 'somebody-asks-to-join', title: 'Somebody asks to join', purpose: 'So nobody waits without knowing what for.', trigger: 'Somebody asks to join', outcome: 'They are a member, or know what is left to do',
          steps: [
            { id: 'asks', actor: 'Whoever wants to join', action: 'asks to on the site, and sees what there is to do', policies: [] },
            { id: 'looks', actor: who.replace(/^./, (first) => first.toUpperCase()), action: 'marks each thing as they do it, and welcomes them once nothing is left', policies: [{ policy: 'who-looks-over-an-applicant' }, { policy: 'what-a-newcomer-is' }] },
          ],
        },
      ],
      policies: [
        alone('who-looks-over-an-applicant', 'Who looks over somebody who asks to join', 'Somebody who asks always has somebody to turn to.', 'Somebody who asks to join is looked after by', [{ id: 'whoever', label: who }], 'whoever', 'An officer can do it as well, whoever it is left to.'),
        alone('what-a-newcomer-is', 'What a newcomer is at first', 'Everybody knows where they stand.', 'Somebody who joins is, at first,', [{ id: 'active', label: 'a member in full' }, { id: 'probationary', label: 'a member on trial' }], answers.choice('first')),
      ],
    }
  },
})

export const BELONGING_BYLAWS_STARTERS: readonly Starter[] = [MEMBERS, ORGANIZATIONS, AT_RISK]
export const BELONGING_OFFICERS_STARTERS: readonly Starter[] = [LEADERS]
export const BELONGING_RUNNING_STARTERS: readonly Starter[] = [APPLICANTS]
