import { always, capitalize, days, months as monthsOf, options, orAlways, permission, phrase } from '../basics/write.ts'
import { idFrom, type ChoicePolicy, type Id, type PermissionPolicy, type Policy } from '../model.ts'
import { AGENDA_KEPT } from '../standards.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { HOUR, IN_SEASON, MEMBERS_VOTED, MISSED_IN_A_ROW, VOTES_CAST, VOTES_FOR, VOTING_MEMBERS } from './facts.ts'
import { numberOf, words } from './terms.ts'
import { all, among, answer, atLeast, atMost, choice, count, duration, fails, holds, lessThan, share, yesNo } from './helpers.ts'

/**
 * What a group shares out, and what each member gives back: a resource held
 * by one member at a time, as a garden plot, a bed, a locker or a shelf in the
 * shed; each member's share of the work and the meetings; a trial membership
 * with a sponsor; the steps of discipline; when the space closes and goes
 * quiet; projects that change it; and the agenda of a meeting.
 */

const SHARED_RESOURCE: Starter = asked({
  id: 'sharing-a-resource',
  stage: 'running',
  title: 'Sharing out a resource',
  description: 'Something the group has only so many of, held by one member at a time: a garden plot, a bed, a locker. Who can have one, in what order, and when it goes back.',
  topic: 'spaces',
  chapter: 'Sharing',
  questions: [
    { id: 'what', kind: 'text', label: 'What does the group share out?', value: 'a plot', elsewhere: 'a locker' },
    { id: 'who', kind: 'choice', label: 'Who can have one?', options: options({ full: 'Full members', members: 'Any member in good standing', anyone: 'Any member' }), value: 'full' },
    { id: 'one', kind: 'choice', label: 'Can someone have more than one?', options: options({ one: 'One each', sharing: 'One each, though they may share someone else’s too', more: 'More than one' }), value: 'one' },
    { id: 'approver', kind: 'text', who: true, label: 'Who looks after them, and approves each one?', value: 'the executive committee' },
    { id: 'approves', more: true, kind: 'choice', label: 'Does each one need their approval?', options: options({ yes: 'Yes', no: 'No: the next on the list has it' }), value: 'yes' },
    { id: 'warned', kind: 'choice', label: 'Is someone told in writing first, with time to put a neglected one right?', options: options({ yes: 'Yes', no: 'No: one that is let go goes back' }), value: 'yes' },
    { id: 'notice', kind: 'number', label: 'How long after written notice does a neglected one go back?', unit: 'days', min: 1, max: 90, value: 10, when: { question: 'warned', is: ['yes'] } },
    { id: 'letter', kind: 'choice', label: 'Does someone giving one back say so in a letter they sign?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'review', kind: 'text', label: 'When is it settled, each year, who holds each one?', value: 'by April 15' },
    { id: 'household', kind: 'number', more: true, label: 'How many may one household hold at most?', note: 'With 0, there is no limit for a household.', min: 0, max: 10, value: 0 },
    { id: 'second-from', kind: 'text', optional: true, more: true, label: 'Where someone can have more than one, from when can they ask for a second?', example: 'May 15', value: '' },
    { id: 'notices', kind: 'number', more: true, label: 'How many written notices does someone get before a neglected one goes back?', min: 1, max: 5, value: 1, when: { question: 'warned', is: ['yes'] } },
  ],
  fill(answers) {
    const household = answers.number('household')
    const secondFrom = phrase(answers.text('second-from'))
    const notices = answers.number('notices')
    const what = phrase(answers.text('what'))
    const letter = answers.choice('letter') === 'yes'
    const review = phrase(answers.text('review'))
    const it = what.replace(/^an? /, 'the ')
    const approver = phrase(answers.text('approver'))
    const notice = answers.number('notice')
    const full = answers.choice('who') === 'full'
    const anyMember = answers.choice('who') === 'anyone'
    const approves = answers.choice('approves') === 'yes'
    const one = answers.choice('one') !== 'more'
    const sharing = answers.choice('one') === 'sharing'
    const warned = answers.choice('warned') === 'yes'
    return {
      procedures: [
        {
          id: 'taking-back-a-resource',
          title: `Taking back ${what}`,
          purpose: 'So what the group shares goes to someone who will look after it, and nobody loses theirs without a warning.',
          trigger: `${capitalize(it)} is not being looked after`,
          outcome: `${capitalize(it)} is looked after again, or is with the next person waiting`,
          steps: [
            ...(warned
              ? [
                  { id: 'notice', actor: capitalize(approver), action: `tells whoever has it, in writing, what is wrong and that it goes back in ${days(notice)} unless that changes`, policies: [] },
                  { id: 'look-again', actor: capitalize(approver), action: `looks again once ${days(notice)} have passed`, policies: [{ policy: 'keeping-a-shared-resource', otherwise: 'It stays with them.' }] },
                ]
              : [{ id: 'look-again', actor: capitalize(approver), action: 'looks at whether it is kept up', policies: [{ policy: 'keeping-a-shared-resource', otherwise: 'It stays with them.' }] }]),
            { id: 'next', actor: capitalize(approver), action: 'offers it to the next person on the waiting list', policies: [{ policy: 'assigning-a-shared-resource', otherwise: 'Offer it to the one after.' }] },
          ],
        },
        {
          id: 'giving-one-back',
          title: `Giving back ${what}`,
          purpose: 'So nobody is left holding what they no longer use, and the next person waiting gets it.',
          trigger: `Someone no longer wants ${it}`,
          outcome: `${capitalize(it)} is with the next person waiting`,
          steps: [
            { id: 'say-so', actor: 'Whoever has it', action: letter ? `signs a letter giving ${it} up` : `tells ${approver} they are giving ${it} up`, policies: [] },
            { id: 'take-back', actor: capitalize(approver), action: 'takes it back', policies: letter ? [{ policy: 'giving-back-a-resource', otherwise: 'Ask them for the letter first.' }] : [] },
            { id: 'offer', actor: capitalize(approver), action: 'offers it to the next person on the waiting list', policies: [{ policy: 'assigning-a-shared-resource', otherwise: 'Offer it to the one after.' }] },
          ],
        },
      ],
      policies: [
        ...(letter
          ? [
              permission(
                { id: 'giving-back-a-resource', title: `Giving back ${what}`, topic: 'spaces', purpose: 'Nothing is taken from someone on another’s say-so: they give it up themselves, in writing.', subject: `${capitalize(it)} someone gives up`, action: 'go to someone else' },
                [
                  {
                    requirement: { id: 'letter', condition: all(holds('signed-a-letter')), reason: 'Whoever gives it up signs a letter saying so first.' },
                    facts: [yesNo('signed-a-letter', 'they signed a letter giving it up', 'they have not signed a letter')],
                    met: { 'signed-a-letter': true },
                    no: [{ id: 'only-said', title: 'Said so in passing, nothing signed', facts: { 'signed-a-letter': false } }],
                  },
                ],
                { id: 'signed', title: 'Moving away, and signed the letter' }
              ),
            ]
          : []),
        {
          id: 'reviewing-the-shares',
          title: `Reviewing who holds each ${what.replace(/^an? /, '')}`,
          topic: 'spaces',
          kind: 'statement',
          purpose: 'Once a year everyone sees who holds what, so what goes unused goes to someone waiting.',
          text: `Who holds each ${what.replace(/^an? /, '')} is reviewed once a year, and settled {settled}.`,
          terms: [words('settled', 'When it is settled who holds each', review)],
        },
        permission(
          {
            id: 'assigning-a-shared-resource',
            title: `Who is given ${what}`,
            topic: 'spaces',
            purpose: 'There are only so many to go round, so they go in turn, to the people the group has agreed can have one.',
            subject: 'A member',
            action: `be given ${what}`,
          },
          [
            ...(anyMember
              ? []
              : [
                  {
                    requirement: { id: 'eligible', condition: all(holds('eligible-for-it')), reason: full ? `Only full members are given ${what}.` : `Only members in good standing are given ${what}.` },
                    facts: [yesNo('eligible-for-it', full ? 'the member is a full member' : 'the member is in good standing', full ? 'the member is not a full member' : 'the member is not in good standing')],
                    met: { 'eligible-for-it': true },
                    no: [{ id: 'too-new', title: full ? 'A member who joined this spring' : 'A member whose dues are not paid', facts: { 'eligible-for-it': false } }],
                  },
                ]),
            ...(one
              ? [
                  {
                    requirement: {
                      id: 'one-each',
                      condition: all(fails('holds-one-already')),
                      ...(sharing ? { unless: all(holds('sharing-it')) } : {}),
                      reason: sharing ? `Each member has one ${what.replace(/^an? /, '')} at most, though they may share another’s with whoever has it.` : `Each member has one ${what.replace(/^an? /, '')} at most.`,
                    },
                    facts: [yesNo('holds-one-already', `the member has ${what} already`, `the member has none yet`), ...(sharing ? [yesNo('sharing-it', 'they are sharing it with whoever has it', 'they are not sharing it')] : [])],
                    met: { 'holds-one-already': false, ...(sharing ? { 'sharing-it': false } : {}) },
                    ...(sharing ? { yes: [{ id: 'sharing', title: 'Sharing a friend’s, with one of their own', facts: { 'holds-one-already': true, 'sharing-it': true } }] } : {}),
                    no: [{ id: 'second', title: 'A second one, for a friend', facts: { 'holds-one-already': true } }],
                  },
                ]
              : []),
            ...(household > 0
              ? [
                  {
                    requirement: { id: 'household', condition: all(lessThan('household-holds', household)), reason: `No household holds more than ${household}.` },
                    facts: [count('household-holds', 'the number their household holds already')],
                    met: { 'household-holds': 0 },
                    no: [{ id: 'household-full', title: 'A household with as many as it may have', facts: { 'household-holds': household } }],
                  },
                ]
              : []),
            ...(!one && secondFrom
              ? [
                  {
                    requirement: { id: 'second', condition: all(holds('second-requests-open')), unless: all(fails('holds-one-already')), reason: `A second is given from ${secondFrom}, and not before.` },
                    facts: [yesNo('holds-one-already', `the member has ${what} already`, `the member has none yet`), yesNo('second-requests-open', `it is ${secondFrom} or later`, `it is before ${secondFrom}`)],
                    met: { 'holds-one-already': false, 'second-requests-open': false },
                    no: [{ id: 'early-second', title: 'A second one, asked for too soon', facts: { 'holds-one-already': true, ...(household > 0 ? { 'household-holds': Math.min(1, household - 1) } : {}) } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'in-turn', condition: all(holds('next-in-line')), reason: 'They go in the order people asked: the next name on the waiting list.' },
              facts: [yesNo('next-in-line', 'the member is next on the waiting list', 'someone is ahead of the member on the waiting list')],
              met: { 'next-in-line': true },
              no: [{ id: 'skipping', title: 'Given to whoever asked last', facts: { 'next-in-line': false } }],
            },
            ...(approves
              ? [
                  {
                    requirement: { id: 'approved', condition: all(holds('resource-approved')), reason: `${capitalize(approver)} approves each one.` },
                    facts: [yesNo('resource-approved', `${approver} approved it`, `${approver} has not approved it`)],
                    met: { 'resource-approved': true },
                    no: [{ id: 'handed-over', title: 'Handed over by the last one to have it', facts: { 'resource-approved': false } }],
                  },
                ]
              : []),
          ],
          { id: 'next-on-the-list', title: approves ? 'The next name on the list, approved' : 'The next name on the list' }
        ),
        permission(
          {
            id: 'keeping-a-shared-resource',
            title: `Keeping ${what}`,
            topic: 'spaces',
            purpose: warned ? 'Whoever has one looks after it, and is told in writing, with time to put it right, before it goes to someone else.' : 'Whoever has one looks after it, so that it is used, and not kept from someone who would.',
            subject: `Whoever has ${what}`,
            action: 'keep it',
          },
          [
            // Told once in writing, or as many times as the group says; or, where nobody is, kept up or given back.
            !warned
              ? {
                  requirement: { id: 'looked-after', condition: all(holds('kept-up')), reason: 'Neglected, it goes back to the group.' },
                  facts: [yesNo('kept-up', 'they keep it up', 'they have let it go')],
                  met: { 'kept-up': true },
                  no: [{ id: 'gone', title: 'Overgrown all season', facts: { 'kept-up': false } }],
                }
              : notices > 1
              ? {
                  requirement: {
                    id: 'looked-after',
                    condition: { match: 'any' as const, tests: [holds('kept-up'), lessThan('notices', notices), atMost('days-since-notice', notice)] },
                    reason: `Neglected, told so in writing ${notices} times, and more than ${days(notice)} since the last, it goes back to the group.`,
                  },
                  facts: [yesNo('kept-up', 'they keep it up', 'they have let it go'), count('notices', 'the written notices they have had'), duration('days-since-notice', 'the time since they were told', 'days')],
                  met: { 'kept-up': true, notices: 0, 'days-since-notice': 0 },
                  yes: [
                    { id: 'not-told', title: 'Overgrown, but told only once', facts: { 'kept-up': false, notices: notices - 1, 'days-since-notice': 365 } },
                    { id: 'just-told', title: 'Overgrown, and told again today', facts: { 'kept-up': false, notices, 'days-since-notice': 0 } },
                  ],
                  no: [{ id: 'gone', title: 'Overgrown, and told every time, a year ago', facts: { 'kept-up': false, notices, 'days-since-notice': 365 } }],
                }
              : {
                  requirement: {
                    id: 'looked-after',
                    condition: { match: 'any' as const, tests: [holds('kept-up'), fails('notified-in-writing'), atMost('days-since-notice', notice)] },
                    reason: `Neglected, and told so in writing more than ${days(notice)} ago, it goes back to the group.`,
                  },
                  facts: [
                    yesNo('kept-up', 'they keep it up', 'they have let it go'),
                    yesNo('notified-in-writing', 'they were told in writing that it is neglected', 'nobody has told them in writing'),
                    duration('days-since-notice', 'the time since they were told', 'days'),
                  ],
                  met: { 'kept-up': true, 'notified-in-writing': false, 'days-since-notice': 0 },
                  yes: [
                    { id: 'not-told', title: 'Overgrown, but nobody has written to them', facts: { 'kept-up': false } },
                    { id: 'just-told', title: 'Overgrown, and told today', facts: { 'kept-up': false, 'notified-in-writing': true, 'days-since-notice': 0 } },
                  ],
                  no: [{ id: 'gone', title: 'Overgrown, and told a year ago', facts: { 'kept-up': false, 'notified-in-writing': true, 'days-since-notice': 365 } }],
                },
          ],
          { id: 'kept-up', title: 'Weeded and watered all season' }
        ),
      ],
    }
  },
})

const MEMBERS_SHARE: Starter = asked({
  id: 'doing-ones-share',
  stage: 'running',
  title: 'A member’s share of the work',
  description: 'What each member gives the group in a year: hours keeping the space open, hours of work, the meetings they come to, and a committee.',
  topic: 'volunteers',
  chapter: 'Members',
  questions: [
    { id: 'open', kind: 'number', label: 'How many hours a year does each member keep the space open?', unit: 'hours', min: 0, max: 500, value: 25, elsewhere: 0 },
    { id: 'work', kind: 'number', label: 'How many hours a year of other work?', unit: 'hours', min: 0, max: 500, value: 15 },
    { id: 'meetings', kind: 'number', label: 'What share of the members’ meetings do they come to?', unit: '%', min: 0, max: 100, value: 50 },
    { id: 'committee', kind: 'choice', label: 'Is each member on a committee?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'monthly-open', kind: 'number', label: 'How many hours a month, in the season, does each member keep the space open?', unit: 'hours', min: 0, max: 100, value: 2, elsewhere: 0 },
    { id: 'monthly-work', kind: 'number', label: 'How many hours a month, in the season, of other work?', unit: 'hours', min: 0, max: 100, value: 2, elsewhere: 0 },
    { id: 'grace', kind: 'number', more: true, label: 'How long does a new full member have to join a committee?', unit: 'months', min: 0, max: 24, value: 6 },
    { id: 'missed', kind: 'number', more: true, label: 'After how many meetings missed in a row is a full member reduced to one who does not vote?', note: 'None, to never reduce anyone for it.', min: 0, max: 12, value: 4 },
    { id: 'reduced-for', kind: 'number', more: true, label: 'How long can a reduced member stay one before they may be removed?', unit: 'months', min: 1, max: 60, value: 24 },
    { id: 'workdays', kind: 'number', more: true, label: 'How many workdays does each member come to, each year?', note: 'With 0, none are asked of anyone.', min: 0, max: 20, value: 0 },
    { id: 'leads', kind: 'choice', more: true, label: 'Does each member lead an event or a workday each year?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const open = answers.number('open')
    const work = answers.number('work')
    const meetings = answers.number('meetings')
    const monthlyOpen = answers.number('monthly-open')
    const monthlyWork = answers.number('monthly-work')
    const monthly = monthlyOpen > 0 || monthlyWork > 0
    const committee = answers.choice('committee') === 'yes'
    const grace = answers.number('grace')
    const missed = answers.number('missed')
    const reducedFor = answers.number('reduced-for')
    const workdays = answers.number('workdays')
    const leads = answers.choice('leads') === 'yes'
    return {
      procedures: [
        {
          id: 'checking-a-members-share',
          title: 'Checking each member’s share',
          purpose: 'So nobody falls behind without being told while there is still time to catch up.',
          trigger: 'Each month of the season, and when memberships are renewed',
          outcome: 'Every member knows where they stand',
          steps: [
            { id: 'tally', actor: 'The membership committee', action: 'adds up each member’s hours and the meetings they came to', policies: [] },
            ...(monthly ? [{ id: 'this-month', actor: 'The membership committee', action: 'reminds anyone behind on this month’s hours', policies: [{ policy: 'this-months-share', otherwise: 'Remind them what is left this month.' }] }] : []),
            { id: 'check', actor: 'The membership committee', action: 'checks each member is doing their share', policies: [{ policy: 'a-members-share', otherwise: 'Remind them what is left to do, and by when.' }] },
            { id: 'active', actor: 'The membership committee', action: 'tells the members of any full member who has fallen behind, to be reduced to a member who does not vote', policies: [{ policy: 'staying-a-full-member', otherwise: 'Tell the members at the next meeting.' }] },
          ],
        },
      ],
      bylaws: {
        article: 'Membership',
        sections: [
          { id: 'staying-a-full-member', title: 'Staying a full member', policy: 'staying-a-full-member' },
          { id: 'removing-a-reduced-member', title: 'Removing a member who was reduced', policy: 'removing-a-reduced-member' },
        ],
      },
      policies: [
        orAlways(permission(
          {
            id: 'a-members-share',
            title: 'A member’s share of the work',
            topic: 'volunteers',
            purpose: 'The space stays open and looked after because every member does a part, and decides things with the others.',
            subject: 'A member',
            verb: 'is',
            action: 'doing their share',
          },
          [
            ...(open > 0
              ? [
                  {
                    requirement: { id: 'open-hours', condition: all(atLeast('scheduled-hours', open)), reason: `Each member keeps the space open ${open} hours a year.` },
                    facts: [duration('scheduled-hours', 'the hours they have kept the space open this year', 'hours')],
                    met: { 'scheduled-hours': open },
                    no: [{ id: 'never-opened', title: 'Never signed up to open', facts: { 'scheduled-hours': 0 } }],
                  },
                ]
              : []),
            ...(work > 0
              ? [
                  {
                    requirement: { id: 'work-hours', condition: all(atLeast('work-hours', work)), reason: `Each member gives ${work} hours a year of other work.` },
                    facts: [duration('work-hours', 'the hours of other work they have given this year', 'hours')],
                    met: { 'work-hours': work },
                    no: [{ id: 'no-work', title: 'Opens, but never works', facts: { 'work-hours': 0 } }],
                  },
                ]
              : []),
            ...(workdays > 0
              ? [
                  {
                    requirement: { id: 'workdays', condition: all(atLeast('workdays-attended', workdays)), reason: `Each member comes to ${workdays === 1 ? 'a workday' : `${workdays} workdays`} a year.` },
                    facts: [count('workdays-attended', 'the workdays they came to this year')],
                    met: { 'workdays-attended': workdays },
                    no: [{ id: 'no-workdays', title: 'Never at a workday', facts: { 'workdays-attended': 0 } }],
                  },
                ]
              : []),
            ...(leads
              ? [
                  {
                    requirement: { id: 'leads', condition: all(holds('led-an-event')), reason: 'Each member leads an event or a workday each year.' },
                    facts: [yesNo('led-an-event', 'they led an event or a workday this year', 'they led nothing')],
                    met: { 'led-an-event': true },
                    no: [{ id: 'never-led', title: 'Came to everything, led nothing', facts: { 'led-an-event': false } }],
                  },
                ]
              : []),
            ...(meetings > 0
              ? [
                  {
                    requirement: { id: 'meetings', condition: all(share('meetings-attended', 'at-least', meetings, 100, 'meetings-held')), reason: `Each member comes to at least ${meetings}% of the meetings.` },
                    facts: [count('meetings-attended', 'the number of meetings they came to, or were excused from'), count('meetings-held', 'the number of meetings held this year')],
                    met: { 'meetings-attended': 8, 'meetings-held': 8 },
                    no: [{ id: 'absent', title: 'Came to one meeting of eight', facts: { 'meetings-attended': 1 } }],
                  },
                ]
              : []),
            ...(answers.choice('committee') === 'yes'
              ? [
                  {
                    requirement: { id: 'committee', condition: all(holds('on-a-committee')), reason: 'Each member is on a committee.' },
                    facts: [yesNo('on-a-committee', 'they are on a committee', 'they are on no committee')],
                    met: { 'on-a-committee': true },
                    no: [{ id: 'no-committee', title: 'On no committee', facts: { 'on-a-committee': false } }],
                  },
                ]
              : []),
          ],
          { id: 'all-done', title: 'Every hour, meeting and committee' }
        )),
        ...(monthly
          ? [
              permission(
                { id: 'this-months-share', title: 'A member’s share this month', topic: 'volunteers', purpose: 'The work is spread through the season, a little each month, not left to its end.', subject: 'A member', verb: 'is', action: 'doing their share this month' },
                [
                  ...(monthlyOpen > 0
                    ? [
                        {
                          requirement: { id: 'open', condition: all(atLeast('scheduled-this-month', monthlyOpen)), unless: all(fails('in-season')), reason: `In the season, each member keeps the space open ${monthlyOpen} hours a month.` },
                          facts: [IN_SEASON, duration('scheduled-this-month', 'the hours they have signed up to keep the space open this month', 'hours')],
                          met: { 'in-season': true, 'scheduled-this-month': monthlyOpen },
                          yes: [{ id: 'winter', title: 'Nothing in January, the off-season', facts: { 'in-season': false, 'scheduled-this-month': 0 } }],
                          no: [{ id: 'none-signed-up', title: 'June, and no hours signed up', facts: { 'scheduled-this-month': 0 } }],
                        },
                      ]
                    : []),
                  ...(monthlyWork > 0
                    ? [
                        {
                          requirement: { id: 'work', condition: all(atLeast('worked-this-month', monthlyWork)), unless: all(fails('in-season')), reason: `In the season, each member gives ${monthlyWork} hours a month of other work.` },
                          facts: [IN_SEASON, duration('worked-this-month', 'the hours of other work they have given this month', 'hours')],
                          met: { 'in-season': true, 'worked-this-month': monthlyWork },
                          no: [{ id: 'no-work', title: 'July, and no work yet', facts: { 'worked-this-month': 0 } }],
                        },
                      ]
                    : []),
                ],
                { id: 'on-track', title: 'May, with this month’s hours done' }
              ),
            ]
          : []),
        orAlways(permission(
          { id: 'staying-a-full-member', title: 'Staying a full member', topic: 'membership', purpose: 'A full member decides for everyone, so they take their share in it; one who falls behind is reduced to a member who does not vote, not put out.', subject: 'A full member', action: 'stay a full member, rather than be reduced to a member who does not vote' },
          [
            ...(committee && grace > 0
              ? [
                  {
                    requirement: { id: 'committee', condition: { match: 'any' as const, tests: [holds('on-a-committee'), lessThan('months-as-full-member', grace)] }, reason: `They join a committee within ${grace === 1 ? 'a month' : `${grace} months`} of becoming a full member.` },
                    facts: [yesNo('on-a-committee', 'they are on a committee', 'they are on no committee'), duration('months-as-full-member', 'the time since they became a full member', 'months')],
                    met: { 'on-a-committee': true, 'months-as-full-member': 24 },
                    yes: [{ id: 'new', title: 'Newly a full member, still choosing a committee', facts: { 'on-a-committee': false, 'months-as-full-member': grace - 1 } }],
                    no: [{ id: 'never-joined', title: 'Two years a full member, on no committee', facts: { 'on-a-committee': false } }],
                  },
                ]
              : []),
            ...(missed > 0
              ? [
                  {
                    requirement: { id: 'in-a-row', condition: all(lessThan('meetings-missed-in-a-row', missed)), reason: `Missing ${missed} meetings in a row reduces a full member.` },
                    facts: [MISSED_IN_A_ROW],
                    met: { 'meetings-missed-in-a-row': 0 },
                    no: [{ id: 'missed-in-a-row', title: `Missed ${missed} meetings in a row`, facts: { 'meetings-missed-in-a-row': missed } }],
                  },
                ]
              : []),
            ...(meetings > 0
              ? [
                  {
                    requirement: { id: 'meetings', condition: all(share('meetings-attended', 'at-least', meetings, 100, 'meetings-held')), reason: `Coming to fewer than ${meetings}% of the meetings in a year reduces a full member.` },
                    facts: [count('meetings-attended', 'the number of meetings they came to, or were excused from'), count('meetings-held', 'the number of meetings held this year')],
                    met: { 'meetings-attended': 8, 'meetings-held': 8 },
                    no: [{ id: 'rarely', title: `At ${Math.ceil((meetings * 8) / 100) - 1} meetings of eight`, facts: { 'meetings-attended': Math.ceil((meetings * 8) / 100) - 1 } }],
                  },
                ]
              : []),
          ],
          { id: 'active', title: 'On a committee, at every meeting' }
        )),
        permission(
          { id: 'removing-a-reduced-member', title: 'Removing a member who was reduced', topic: 'membership', purpose: 'A reduced member is on the way back to full membership, not settled outside it.', subject: 'The members', action: 'remove a member who was reduced' },
          [
            {
              requirement: { id: 'long-enough', condition: all(atLeast('months-since-reduced', reducedFor)), reason: `A reduced member who has not become a full member again within ${reducedFor} months risks being removed.` },
              facts: [duration('months-since-reduced', 'the time since they were reduced', 'months')],
              met: { 'months-since-reduced': reducedFor },
              no: [{ id: 'recently', title: 'Reduced only lately', facts: { 'months-since-reduced': reducedFor - 1 } }],
            },
          ],
          { id: 'long-reduced', title: 'Reduced long ago, and never back' }
        ),
      ],
    }
  },
})

/** What a project proposal answers, part by part. */
const PROPOSAL: Array<[string, string, string]> = [
  ['description', 'Description', 'It summarizes the project.'],
  ['sketch', 'Sketch', 'It has a single rough sketch of the finished project.'],
  ['benefits', 'Benefits', 'It says why the project benefits the space, the community and the members.'],
  ['challenges', 'Challenges', 'It gives what could go wrong, as damage, spills, weather and mistakes, and how each is dealt with.'],
  ['maintenance', 'Additional Maintenance', 'It says what the project adds that the members will have to keep up, and what that costs.'],
  ['funding', 'Funding & Materials', 'It says how much it costs, every supply with its cost and quantity, and where the money comes from: a project that runs out of money cannot pause the work or disturb the space.'],
  ['tools', 'Tools & Safety', 'It says what tools are needed, what must be bought, and any safety concerns.'],
  ['space', 'Space & History', 'It has a photo of where it goes, and says what space it takes, what it removes or changes, and how it keeps the space’s history.'],
  ['timeline', 'Timeline', 'It says how long the project and its deliveries take, step by step.'],
  ['steward', 'Steward', 'It names who leads it, and who may make small changes to the plan that do not stray from it.'],
  ['alternatives', 'Alternatives', 'It gives other ways of doing it, their flaws, and how the plan differs.'],
  ['details', 'Details', 'It describes the project clearly enough, with measured schematics for anything built, that a stand-in could lead a workday.'],
]

const PROPOSAL_GROUPS: Array<[string, string, string[]]> = [
  ['what', 'No description', ['description', 'sketch', 'space']],
  ['why', 'No benefits given', ['benefits', 'challenges', 'alternatives']],
  ['cost', 'No costs given', ['funding', 'maintenance', 'tools']],
  ['how', 'No timeline', ['timeline', 'steward', 'details']],
]

/** The units a trial is counted in. */
const TRIAL_UNITS = options({ months: 'Months', weeks: 'Weeks' })

const TRIAL: Starter = asked({
  id: 'joining-on-trial',
  stage: 'growing',
  title: 'Trying membership out, with a sponsor',
  description: 'A newcomer joins on trial, with a member to show them how things are done, and becomes a member once they have put in some hours and the members agree.',
  topic: 'membership',
  chapter: 'Joining',
  questions: [
    { id: 'months', kind: 'number', label: 'How long is the trial at least?', min: 0, max: 104, value: 1, units: { options: TRIAL_UNITS, value: 'months' } },
    { id: 'hours', kind: 'number', label: 'How many hours do they give first?', unit: 'hours', min: 0, max: 200, value: 8 },
    { id: 'trained', kind: 'choice', label: 'Do they go through training first?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'sponsor', kind: 'choice', more: true, label: 'Does a member sponsor them, and say when they are ready?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'guidelines', kind: 'choice', more: true, label: 'Do they keep the members’ guidelines meanwhile, as members do?', options: options({ yes: 'Yes', no: 'Not as a rule of its own' }), value: 'no' },
    { id: 'who', kind: 'choice', label: 'Who agrees to them as members?', options: options({ members: 'The members, at a meeting', committee: 'The membership committee' }), value: 'members' },
    { id: 'full-after', kind: 'number', label: 'How long after joining does a new member become a full member, who votes?', unit: 'months', min: 1, max: 60, value: 12 },
    { id: 'full-meetings', kind: 'number', more: true, label: 'What share of the meetings does a new member come to first?', unit: '%', min: 0, max: 100, value: 50 },
    { id: 'volunteer-trial', kind: 'number', more: true, label: 'Is the trial shorter for someone joining as a volunteer? How long is theirs?', note: 'With 0, it is the same for everyone.', min: 0, max: 104, value: 0, units: { options: TRIAL_UNITS, value: 'weeks' } },
  ],
  fill(answers) {
    const unit = answers.unit('months')
    const volunteerTrial = answers.number('volunteer-trial')
    const volunteerUnit = answers.unit('volunteer-trial')
    const joiningAs = choice('joining-as', 'what they are joining as', { member: 'a member', volunteer: 'a volunteer' })
    // How long a trial has lasted, in whichever unit it is counted.
    const lasted = (counted: string) => duration(`${counted}-on-trial`, 'the time since the trial began', counted)
    const length = (count: number, counted: string) => `${count === 1 ? `a ${counted.replace(/s$/, '')}` : `${count} ${counted}`}`
    const fullAfter = answers.number('full-after')
    const fullMeetings = answers.number('full-meetings')
    const months = answers.number('months')
    const hours = answers.number('hours')
    const members = answers.choice('who') === 'members'
    const sponsored = answers.choice('sponsor') === 'yes'
    const by = members ? 'the members, at a meeting' : 'the membership committee'
    return {
      procedures: [
        {
          id: 'a-trial-membership',
          title: 'A trial membership',
          purpose: 'So a newcomer learns how the group works from someone who knows it, and the members know them before they vote.',
          trigger: 'Someone asks to join',
          outcome: 'They are a member, or they know what is still to do',
          steps: [
            { id: 'apply', actor: 'The newcomer', action: 'fills in the application, and comes to a meeting', policies: [] },
            ...(sponsored ? [{ id: 'sponsor', actor: 'The membership committee', action: 'gives them a sponsor: a member who shows them how things are done', policies: [] }] : []),
            { id: 'hours', actor: 'The newcomer', action: `gives ${hours} hours, and logs them${answers.choice('trained') === 'yes' ? ', and goes through training' : ''}`, policies: [] },
            ...(sponsored ? [{ id: 'report', actor: 'The sponsor', action: 'tells the membership committee they are ready', policies: [] }] : []),
            { id: 'decide', actor: members ? 'The members' : 'The membership committee', action: 'decide whether they become a member', policies: [{ policy: 'finishing-a-trial', otherwise: 'Say what is still to do.' }] },
          ],
        },
        {
          id: 'growing-into-a-full-member',
          title: 'Growing into a full member',
          purpose: 'So a new member who has kept up their share becomes one who votes, when the time comes.',
          trigger: `${fullAfter} months have passed since they joined, or the executive committee speeds it up`,
          outcome: 'They are a full member, or they know what is still to do',
          steps: [
            { id: 'check', actor: 'The membership committee', action: 'checks the meetings they came to and the hours they gave', policies: [] },
            { id: 'vote', actor: 'The members', action: 'decide whether they become a full member', policies: [{ policy: 'becoming-a-full-member', otherwise: 'Say what is still to do.' }] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'finishing-a-trial',
            title: 'Finishing a trial membership',
            topic: 'membership',
            purpose: sponsored ? 'Members are people the group has seen do the work, and a sponsor vouches for.' : 'Members are people the group has seen do the work.',
            subject: 'Someone on a trial membership',
            action: 'become a member',
          },
          [
            // As long as a trial lasts, in the unit the group counts it in; and for a volunteer, where theirs is shorter, a trial of its own.
            ...(months > 0
              ? [
                  {
                    requirement: {
                      id: 'long-enough',
                      condition: all(atLeast(`${unit}-on-trial`, months)),
                      ...(volunteerTrial > 0 ? { unless: all(among('joining-as', 'volunteer')) } : {}),
                      reason: `The trial lasts at least ${length(months, unit)}${volunteerTrial > 0 ? ' for a member' : ''}.`,
                    },
                    facts: [lasted(unit), ...(volunteerTrial > 0 ? [joiningAs] : [])],
                    met: { [`${unit}-on-trial`]: months, ...(volunteerTrial > 0 ? { 'joining-as': 'member' } : {}) },
                    no: [{ id: 'too-soon', title: 'Asking the week they applied', facts: { [`${unit}-on-trial`]: 0 } }],
                  },
                ]
              : []),
            ...(volunteerTrial > 0
              ? [
                  {
                    requirement: { id: 'volunteer-long-enough', condition: all(atLeast(`${volunteerUnit}-on-trial`, volunteerTrial)), unless: all(among('joining-as', 'member')), reason: `A volunteer’s trial lasts at least ${length(volunteerTrial, volunteerUnit)}.` },
                    facts: [lasted(volunteerUnit), joiningAs],
                    met: { [`${volunteerUnit}-on-trial`]: volunteerUnit === unit ? Math.max(months, volunteerTrial) : volunteerTrial, 'joining-as': 'member' },
                    no: [{ id: 'volunteer-too-soon', title: 'A volunteer, not long in', facts: { 'joining-as': 'volunteer', [`${volunteerUnit}-on-trial`]: volunteerTrial - 1 } }],
                  },
                ]
              : []),
            ...(hours > 0
              ? [
                  {
                    requirement: { id: 'hours', condition: all(atLeast('hours-volunteered', hours)), reason: `They give ${hours} hours first.` },
                    facts: [duration('hours-volunteered', 'the hours they have given', 'hours')],
                    met: { 'hours-volunteered': hours },
                    no: [{ id: 'few-hours', title: 'Three hours given', facts: { 'hours-volunteered': Math.min(3, hours - 1) } }],
                  },
                ]
              : []),
            ...(answers.choice('trained') === 'yes'
              ? [
                  {
                    requirement: { id: 'trained', condition: all(holds('trained')), reason: 'They go through training first.' },
                    facts: [yesNo('trained', 'they went through training', 'they have not been through training')],
                    met: { trained: true },
                    no: [{ id: 'untrained', title: 'Missed the training', facts: { trained: false } }],
                  },
                ]
              : []),
            ...(answers.choice('guidelines') === 'yes'
              ? [
                  {
                    requirement: { id: 'kept-the-rules', condition: all(holds('kept-the-guidelines')), reason: 'Meanwhile they keep the same guidelines as members.' },
                    facts: [yesNo('kept-the-guidelines', 'they kept the guidelines members keep', 'they did not keep them')],
                    met: { 'kept-the-guidelines': true },
                    no: [{ id: 'missed', title: 'Missed every meeting', facts: { 'kept-the-guidelines': false } }],
                  },
                ]
              : []),
            ...(sponsored
              ? [
                  {
                    requirement: { id: 'sponsor', condition: all(holds('sponsor-reported')), reason: 'Their sponsor says they are ready.' },
                    facts: [yesNo('sponsor-reported', 'their sponsor says they are ready', 'their sponsor has not said they are ready')],
                    met: { 'sponsor-reported': true },
                    no: [{ id: 'not-vouched', title: 'Their sponsor is not sure yet', facts: { 'sponsor-reported': false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'agreed', condition: all(holds('members-approved')), reason: `${capitalize(by)} agree to them.` },
              facts: [yesNo('members-approved', `${by} agreed`, `${by} have not agreed`)],
              met: { 'members-approved': true },
              no: [{ id: 'voted-down', title: 'Voted down', facts: { 'members-approved': false } }],
            },
          ],
          { id: 'ready', title: sponsored ? 'Hours in, sponsor sure, members agree' : 'Hours in, members agree' }
        ),
        permission(
          { id: 'becoming-a-full-member', title: 'Becoming a full member', topic: 'membership', purpose: 'Full members have shown, over time, that they will look after the group, and decide for it.', subject: 'A new member', action: 'become a full member' },
          [
            {
              requirement: { id: 'long-enough', condition: all(atLeast('months-since-joining', fullAfter)), unless: all(holds('sped-up')), reason: `${fullAfter === 12 ? 'A year passes' : fullAfter === 1 ? 'A month passes' : `${monthsOf(fullAfter).replace(/^./, (first: string) => first.toUpperCase())} pass`} from joining, unless the executive committee speeds it up.` },
              facts: [duration('months-since-joining', 'the time since they joined', 'months'), yesNo('sped-up', 'the executive committee sped it up', 'nobody sped it up')],
              met: { 'months-since-joining': fullAfter, 'sped-up': false },
              yes: [{ id: 'sped-up', title: 'Sped up by the executive committee', facts: { 'months-since-joining': fullAfter - 1, 'sped-up': true } }],
              no: [{ id: 'too-soon', title: 'Joined not long enough ago', facts: { 'months-since-joining': fullAfter - 1 } }],
            },
            ...(fullMeetings > 0
              ? [
                  {
                    requirement: { id: 'meetings', condition: all(share('meetings-attended', 'at-least', fullMeetings, 100, 'meetings-held')), reason: `They come to at least ${fullMeetings}% of the meetings.` },
                    facts: [count('meetings-attended', 'the number of meetings they came to, or were excused from'), count('meetings-held', 'the number of meetings held this year')],
                    met: { 'meetings-attended': 8, 'meetings-held': 8 },
                    no: [{ id: 'rarely', title: `At ${Math.ceil((fullMeetings * 8) / 100) - 1} meetings of eight`, facts: { 'meetings-attended': Math.ceil((fullMeetings * 8) / 100) - 1 } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'share', condition: all(holds('kept-their-hours'), holds('took-part')), reason: 'They keep the hours every member gives, and take part in the group’s work.' },
              facts: [yesNo('kept-their-hours', 'they kept their hours', 'they fell short of their hours'), yesNo('took-part', 'they took part in the group’s work', 'they took no part in it')],
              met: { 'kept-their-hours': true, 'took-part': true },
              no: [{ id: 'short', title: 'Ten hours short', facts: { 'kept-their-hours': false } }],
            },
            {
              requirement: { id: 'agreed', condition: all(holds('members-approved')), reason: `${capitalize(by)} agree.` },
              facts: [yesNo('members-approved', `${by} agreed`, `${by} have not agreed`)],
              met: { 'members-approved': true },
              no: [{ id: 'not-yet', title: 'Not agreed yet', facts: { 'members-approved': false } }],
            },
          ],
          { id: 'a-year-on', title: 'A year on, at every meeting, hours kept, agreed' }
        ),
        {
          id: 'the-stages-of-membership',
          title: 'The stages of membership',
          topic: 'membership',
          kind: 'statement',
          purpose: 'Everyone knows where they are on the way to full membership, and what comes next.',
          text: 'Someone joining is first a member on trial, until they finish it; then a new member; and, {full-after} after joining, a full member, who votes.',
          terms: [numberOf('full-after', 'How long after joining someone becomes a full member', fullAfter, 'months')],
        },
      ],
      bylaws: {
        article: 'Membership',
        sections: [
          { id: 'finishing-a-trial', title: 'Finishing a trial membership', policy: 'finishing-a-trial' },
          { id: 'becoming-a-full-member', title: 'Becoming a full member', policy: 'becoming-a-full-member' },
          { id: 'the-stages-of-membership', title: 'The stages of membership', policy: 'the-stages-of-membership' },
        ],
      },
    }
  },
})

const discipline = (fine: number, weeks: number): ChoicePolicy => ({
  id: 'the-next-step',
  title: 'The next step of discipline',
  topic: 'conduct',
  kind: 'choice',
  purpose: 'Everyone knows what happens when a rule is broken, and it is the same for everyone: a warning first, then more.',
  notes: 'A fine is {fine}.',
  terms: [{ id: 'fine', label: 'How much a fine is', type: 'money', value: fine }],
  lead: 'For a member who breaks a rule, the next step is',
  facts: [
    choice('severity', 'what they did', { minor: 'something minor, as litter or noise', serious: 'something serious, as stealing or abuse' }),
    choice('last-step', 'the last step already taken for it', { none: 'none yet', warned: 'a warning', 'warned-in-writing': 'a warning in writing', fined: 'a fine', suspended: 'a suspension' }),
  ],
  outcomes: [
    { id: 'verbal', label: 'a warning, said to them' },
    { id: 'written', label: 'a warning in writing' },
    { id: 'fine', label: 'a fine' },
    { id: 'suspended', label: `a suspension of ${weeks === 1 ? 'a week' : `${weeks} weeks`}` },
    { id: 'longer', label: 'a longer suspension' },
  ],
  cases: [
    { id: 'first', condition: all(among('last-step', 'none')), outcome: 'verbal' },
    { id: 'second', condition: all(among('last-step', 'warned')), outcome: 'written' },
    { id: 'minor', condition: all(among('severity', 'minor')), outcome: 'fine' },
    { id: 'serious', condition: all(among('last-step', 'warned-in-writing')), outcome: 'suspended' },
  ],
  otherwise: 'longer',
  examples: [
    answer('first-time', 'Litter left, the first time', 'verbal', { severity: 'minor', 'last-step': 'none' }),
    answer('again', 'Litter left again, after a warning', 'written', { severity: 'minor', 'last-step': 'warned' }),
    answer('third', 'Litter a third time', 'fine', { severity: 'minor', 'last-step': 'warned-in-writing' }),
    answer('serious', 'Stealing, after two warnings', 'suspended', { severity: 'serious', 'last-step': 'warned-in-writing' }),
    answer('serious-again', 'Stealing again, after a suspension', 'longer', { severity: 'serious', 'last-step': 'suspended' }),
  ],
})

/** A step of a group's own ladder: what it is called, by its id. */
interface Rung {
  id: string
  label: string
}

/**
 * The next step, as a group's own ladder has it: each step after the one
 * before, the last again after that; something serious starting further up;
 * and something unsafe met at once with what the group says, the first time.
 */
const ownLadder = (steps: readonly Rung[], serious: number, atOnce: string): ChoicePolicy => {
  const from = steps[serious - 1]
  // How serious it is matters only where something starts further up, or is met at once.
  const graded = serious > 1 || atOnce !== ''
  const as = (severity: string): Record<string, string> => (graded ? { severity } : {})
  return {
    id: 'the-next-step',
    title: 'The next step of discipline',
    topic: 'conduct',
    kind: 'choice',
    purpose: 'Everyone knows what happens when a rule is broken, and it is the same for everyone: a step at a time, as far as it has to go.',
    lead: 'For a member who breaks a rule, the next step is',
    facts: [
      ...(graded ? [choice('severity', 'what they did', { minor: `something that starts at ${steps[0].label}`, ...(serious > 1 ? { serious: `something that starts at ${from.label}` } : {}), ...(atOnce ? { unsafe: 'something serious or unsafe' } : {}) })] : []),
      choice('last-step', 'the last step already taken for it', { none: 'none yet', ...Object.fromEntries(steps.slice(0, -1).map(({ id, label }) => [id, label])) }),
    ],
    outcomes: [...steps.map(({ id, label }) => ({ id, label })), ...(atOnce ? [{ id: 'at-once', label: atOnce }] : [])],
    cases: [
      ...(atOnce ? [{ id: 'unsafe', condition: all(among('severity', 'unsafe'), among('last-step', 'none')), outcome: 'at-once' }] : []),
      ...(serious > 1 ? [{ id: 'serious', condition: all(among('severity', 'serious'), among('last-step', 'none', ...steps.slice(0, serious - 1).map(({ id }) => id))), outcome: from.id }] : []),
      ...steps.slice(0, -1).map((step, index) => ({ id: index === 0 ? 'first' : `after-${steps[index - 1].id}`, condition: all(among('last-step', index === 0 ? 'none' : steps[index - 1].id)), outcome: step.id })),
    ],
    otherwise: steps[steps.length - 1].id,
    examples: [
      answer('first-time', 'The first time', steps[0].id, { ...as('minor'), 'last-step': 'none' }),
      ...steps.slice(1).map((step, index) => answer(`after-${steps[index].id}`, `Again, after ${steps[index].label}`, step.id, { ...as('minor'), 'last-step': steps[index].id })),
      ...(serious > 1 ? [answer('serious', 'Something serious, the first time', from.id, { severity: 'serious', 'last-step': 'none' })] : []),
      ...(atOnce ? [answer('unsafe', 'Something unsafe, the first time', 'at-once', { severity: 'unsafe', 'last-step': 'none' })] : []),
    ],
  }
}

const DISCIPLINE: Starter = asked({
  id: 'steps-of-discipline',
  stage: 'running',
  title: 'Steps of discipline',
  description: 'What happens when a member breaks a rule: a warning, a warning in writing, then a fine for something minor or a suspension for something serious.',
  topic: 'conduct',
  chapter: 'Getting along',
  questions: [
    {
      id: 'ladder',
      kind: 'choice',
      label: 'What are the steps?',
      options: options({ usual: 'A warning, a warning in writing, then a fine for something minor or a suspension', own: 'Steps of our own, in order' }),
      value: 'usual',
    },
    { id: 'fine', kind: 'number', label: 'How much is a fine, in the group’s money?', min: 0, max: 1000, value: 20, when: { question: 'ladder', is: ['usual'] } },
    { id: 'weeks', kind: 'number', label: 'How long is a first suspension?', unit: 'weeks', min: 1, max: 52, value: 2, when: { question: 'ladder', is: ['usual'] } },
    {
      id: 'steps',
      kind: 'rows',
      label: 'What are the steps, from the first?',
      note: 'The last is taken again after that.',
      columns: [{ id: 'step', label: 'Step' }],
      value: [{ step: 'A warning, said to them' }, { step: 'A warning in writing' }, { step: 'A suspension' }, { step: 'The end of their membership' }],
      most: 10,
      when: { question: 'ladder', is: ['own'] },
    },
    { id: 'serious-from', kind: 'number', label: 'At which step does something serious start?', note: 'With 1, it starts at the first, as anything else does.', min: 1, max: 10, value: 3, when: { question: 'ladder', is: ['own'] } },
    { id: 'at-once', kind: 'text', optional: true, label: 'What can something unsafe be met with at once?', example: 'immediate suspension', value: '', when: { question: 'ladder', is: ['own'] } },
    {
      id: 'offenses',
      kind: 'rows',
      label: 'Which offenses are minor, and which serious?',
      columns: [
        { id: 'offense', label: 'Offense' },
        { id: 'severity', label: 'Minor or serious' },
      ],
      value: [
        { offense: 'Littering, or not cleaning up before closing', severity: 'minor' },
        { offense: 'Loud music or unnecessary noise', severity: 'minor' },
        { offense: 'Unpaid dues', severity: 'minor' },
        { offense: 'Stealing', severity: 'serious' },
        { offense: 'Abusive behavior', severity: 'serious' },
        { offense: 'An event nobody approved', severity: 'serious' },
      ],
      most: 25,
    },
    { id: 'breach', kind: 'number', more: true, label: 'How much longer is a suspension someone breaks?', unit: 'weeks', min: 1, max: 12, value: 1 },
    { id: 'wait', kind: 'number', more: true, label: 'What share of the voting members can agree that a suspension waits for its appeal to be heard?', unit: '%', min: 1, max: 100, value: 25 },
  ],
  fill(answers) {
    const breach = answers.number('breach')
    const wait = answers.number('wait')
    const taken: string[] = ['other']
    const offenses = answers.rows('offenses').flatMap((row) => {
      if (!row.offense?.trim()) return []
      const id = idFrom(row.offense, taken, 'offense')
      taken.push(id)
      return [{ id, label: row.offense.trim().replace(/^./, (first) => first.toLowerCase()), serious: /^s/i.test(row.severity ?? '') }]
    })
    const minor = offenses.filter(({ serious }) => !serious)
    const serious = offenses.filter((offense) => offense.serious)
    // A ladder of the group's own, where it lists at least two steps.
    const rungs: Rung[] = []
    for (const { step } of answers.choice('ladder') === 'own' ? answers.rows('steps') : []) {
      const label = phrase(step ?? '').replace(/^./, (first) => first.toLowerCase())
      if (label) rungs.push({ id: idFrom(label.slice(0, 40), ['none', 'at-once', ...rungs.map(({ id }) => id)], 'step'), label })
    }
    const own = rungs.length >= 2
    const seriousFrom = Math.min(answers.number('serious-from'), rungs.length)
    const atOnce = phrase(answers.text('at-once')).replace(/^./, (first) => first.toLowerCase())
    const weeksOf = (n: number) => (n === 1 ? 'a week' : `${n} weeks`)
    const severity: ChoicePolicy = {
      id: 'how-serious-it-is',
      title: 'How serious an offense is',
      topic: 'conduct',
      kind: 'choice',
      purpose: 'Everyone knows which offenses lead to a fine, and which to a suspension.',
      lead: 'An offense is',
      facts: [choice('offense', 'what they did', { ...Object.fromEntries(offenses.map(({ id, label }) => [id, label])), other: 'something else' })],
      outcomes: [
        { id: 'minor', label: own ? `one that starts at ${rungs[0].label}` : 'a minor issue' },
        { id: 'serious', label: own ? `one that starts at ${rungs[seriousFrom - 1].label}` : 'a serious issue' },
        { id: 'unlisted', label: 'neither: the list does not name it' },
      ],
      cases: [
        ...(minor.length > 0 ? [{ id: 'minor', condition: all(among('offense', ...minor.map(({ id }) => id))), outcome: 'minor' }] : []),
        ...(serious.length > 0 ? [{ id: 'serious', condition: all(among('offense', ...serious.map(({ id }) => id))), outcome: 'serious' }] : []),
      ],
      otherwise: 'unlisted',
      examples: [
        ...[minor[0], serious[0]].filter(Boolean).map((offense) => answer(offense.id, capitalize(offense.label), offense.serious ? 'serious' : 'minor', { offense: offense.id })),
        answer('something-else', 'Something the list does not name', 'unlisted', { offense: 'other' }),
      ],
    }
    const suspensions: Policy[] = [
      permission(
        { id: 'during-a-suspension', title: 'During a suspension', topic: 'conduct', purpose: 'A suspension means what it says, the same for everyone.', subject: 'A suspended member', verb: 'is', action: 'keeping to their suspension' },
        [
          {
            requirement: { id: 'no-events', condition: all(fails('at-an-event')), reason: 'While suspended, they attend none of the group’s events.' },
            facts: [choice('suspension', 'what they are suspended from', { events: 'the group’s events', visiting: 'the space itself' }), yesNo('at-an-event', 'they are at one of the group’s events', 'they are at none of its events')],
            met: { suspension: 'events', 'at-an-event': false },
            no: [{ id: 'at-the-potluck', title: 'At the summer potluck, while suspended', facts: { 'at-an-event': true } }],
          },
          {
            requirement: { id: 'away', condition: all(fails('on-the-property'), fails('has-key')), unless: all(among('suspension', 'events')), reason: 'Suspended from the space, they give up their key and stay away from it for the whole of the suspension.' },
            facts: [yesNo('on-the-property', 'they are in the space', 'they are not in the space'), yesNo('has-key', 'they still have their key', 'they gave up their key')],
            met: { 'on-the-property': false, 'has-key': false },
            yes: [{ id: 'only-events', title: 'Suspended only from events, in the space on a Tuesday', facts: { 'on-the-property': true, 'has-key': true } }],
            no: [{ id: 'kept-key', title: 'Suspended from the space, and kept their key', facts: { suspension: 'visiting', 'has-key': true } }],
          },
        ],
        { id: 'keeping-away', title: 'Suspended from events, and at none' }
      ),
      {
        id: 'breaking-a-suspension',
        title: 'Breaking a suspension',
        topic: 'conduct',
        kind: 'choice',
        purpose: 'A suspension holds, and nobody helps another get round one.',
        lead: 'Someone found breaking a suspension, or letting another break theirs without reporting it, has',
        facts: [yesNo('suspended', 'they are the one suspended', 'they let someone else break their suspension')],
        outcomes: [
          { id: 'extended', label: `their suspension extended by ${weeksOf(breach)}` },
          { id: 'suspended', label: `a suspension of their own, for ${weeksOf(breach)}` },
        ],
        cases: [{ id: 'themselves', condition: all(holds('suspended')), outcome: 'extended' }],
        otherwise: 'suspended',
        examples: [answer('broke-it', 'Came to the garden while suspended', 'extended', { suspended: true }), answer('let-them', 'Let a suspended friend in, and said nothing', 'suspended', { suspended: false })],
      },
      permission(
        { id: 'appealing-a-suspension', title: 'Appealing a suspension', topic: 'grievances', purpose: 'Anyone suspended can be heard again, by the people who answer for the group.', subject: 'A suspension', action: 'be reversed' },
        [
          {
            requirement: { id: 'appealed', condition: all(holds('appealed')), reason: 'The member appeals it, to the chair or whoever hears grievances.' },
            facts: [yesNo('appealed', 'the member appealed it', 'the member has not appealed')],
            met: { appealed: true },
            no: [{ id: 'never-appealed', title: 'Never appealed', facts: { appealed: false } }],
          },
          {
            requirement: { id: 'reversed', condition: all(holds('executive-voted-to-reverse')), reason: 'The executive committee votes to reverse it.' },
            facts: [yesNo('executive-voted-to-reverse', 'the executive committee voted to reverse it', 'the executive committee has not voted to reverse it')],
            met: { 'executive-voted-to-reverse': true },
            no: [{ id: 'upheld', title: 'The executive committee upheld it', facts: { 'executive-voted-to-reverse': false } }],
          },
        ],
        { id: 'reversed', title: 'Appealed, and reversed at the next meeting' }
      ),
      permission(
        { id: 'waiting-on-an-appeal', title: 'Waiting on an appeal', topic: 'grievances', purpose: 'A suspension can wait for its appeal to be heard, when there is reason to think it may not be needed.', subject: 'A suspension', action: 'wait for the meeting that hears its appeal' },
        [
          {
            requirement: { id: 'agreed', condition: { match: 'any' as const, tests: [holds('chair-agrees'), holds('coordinator-agrees'), share('members-agreeing', 'at-least', wait, 100, 'voting-members')] }, reason: `The chair, whoever hears grievances, or ${wait}% of the voting members agree that it waits.` },
            facts: [
              yesNo('chair-agrees', 'the chair agrees it waits', 'the chair does not agree'),
              yesNo('coordinator-agrees', 'whoever hears grievances agrees it waits', 'whoever hears grievances does not agree'),
              count('members-agreeing', 'the number of voting members who agree it waits'),
              VOTING_MEMBERS,
            ],
            met: { 'chair-agrees': true, 'coordinator-agrees': false, 'members-agreeing': 0, 'voting-members': 20 },
            yes: [{ id: 'members', title: `${wait}% of the voting members agree`, facts: { 'chair-agrees': false, 'members-agreeing': Math.ceil((20 * wait) / 100) } }],
            no: [{ id: 'nobody', title: 'Nobody agrees it should wait', facts: { 'chair-agrees': false } }],
          },
        ],
        { id: 'chair', title: 'The chair agrees it waits' }
      ),
      { id: 'acting-in-an-emergency', title: 'Acting in an emergency', topic: 'grievances', kind: 'statement', purpose: 'Even when something cannot wait, whoever is disciplined is treated fairly.', text: '{emergency-set-by} sets out how it acts in an emergency, and the due process anyone it disciplines then has.', terms: [words('emergency-set-by', 'Who sets out how it acts in an emergency', 'The executive committee')] },
    ]
    return {
      procedures: [
        {
          id: 'when-a-rule-is-broken',
          title: 'When a rule is broken',
          purpose: 'So the same thing happens to everyone, and it is written down.',
          trigger: 'Someone reports that a member broke a rule',
          outcome: 'The member knows the step taken, and it is in the record',
          steps: [
            { id: 'record', actor: 'The chair', action: 'looks up the steps already taken for it', policies: [] },
            ...(offenses.length > 0 ? [{ id: 'how-serious', actor: 'The chair', action: 'says how serious it is', policies: [{ policy: 'how-serious-it-is' }] }] : []),
            { id: 'decide', actor: 'The chair', action: 'takes the next step', policies: [{ policy: 'the-next-step' }] },
            { id: 'tell', actor: 'The chair', action: 'tells the member, and writes it down, with what they may not do while suspended', policies: [{ policy: 'during-a-suspension', otherwise: 'Remind them, and take the next step.' }] },
            { id: 'breach', actor: 'The chair', action: 'deals with anyone found breaking a suspension, or helping another to', policies: [{ policy: 'breaking-a-suspension' }] },
          ],
        },
        {
          id: 'hearing-an-appeal',
          title: 'Hearing an appeal',
          purpose: 'So anyone suspended is heard again, quickly, by the people who answer for the group.',
          trigger: 'A suspended member appeals',
          outcome: 'The suspension stands or is reversed, and the member knows which',
          steps: [
            { id: 'wait', actor: 'The chair', action: 'asks whether the suspension waits until the appeal is heard', policies: [{ policy: 'waiting-on-an-appeal', otherwise: 'It stands until the meeting.' }] },
            { id: 'hear', actor: 'The executive committee', action: 'hears the appeal at its next meeting, and votes', policies: [{ policy: 'appealing-a-suspension', otherwise: 'It stands.' }] },
          ],
        },
      ],
      policies: [...(offenses.length > 0 ? [severity] : []), own ? ownLadder(rungs, seriousFrom, atOnce) : discipline(answers.number('fine'), answers.number('weeks')), ...suspensions],
      bylaws: {
        article: 'Discipline',
        sections: [
          { id: 'appealing-a-suspension', title: 'Appealing a suspension', policy: 'appealing-a-suspension' },
          { id: 'waiting-on-an-appeal', title: 'Waiting on an appeal', policy: 'waiting-on-an-appeal' },
          { id: 'acting-in-an-emergency', title: 'Acting in an emergency', policy: 'acting-in-an-emergency' },
        ],
      },
    }
  },
})

const HOURS: Starter = asked({
  id: 'closing-time',
  stage: 'running',
  title: 'Closing time and quiet hours',
  description: 'When music stops and when the space closes, later on Friday and Saturday nights: for the neighbors, and for whoever locks up.',
  topic: 'spaces',
  chapter: 'The space',
  questions: [
    { id: 'quiet', kind: 'number', label: 'When does it go quiet on a weeknight?', unit: 'o’clock, on a 24-hour clock', note: 'With 0, or at closing, it goes quiet when it closes.', min: 0, max: 24, value: 19 },
    { id: 'closed', kind: 'number', label: 'When is it empty and locked on a weeknight?', unit: 'o’clock, on a 24-hour clock', min: 12, max: 24, value: 21 },
    { id: 'later', kind: 'number', label: 'How much later on Friday and Saturday?', unit: 'hours', min: 0, max: 4, value: 1 },
    { id: 'opens', kind: 'number', label: 'How early can someone be there in the morning?', unit: 'o’clock, on a 24-hour clock', min: 0, max: 12, value: 6 },
    { id: 'open-hours', kind: 'text', label: 'When is the space open to the public?', value: 'Tuesday and Thursday from 5:30 to 8 p.m., and Sunday from noon to 6 p.m.' },
    { id: 'attended', kind: 'choice', label: 'Is whoever opened it there the whole time it is open to the public?', options: options({ yes: 'Yes', no: 'No' }), value: 'no', more: true },
    { id: 'members-stay', kind: 'choice', label: 'May members stay after closing?', options: options({ no: 'No', yes: 'Yes: closing is for everyone else' }), value: 'no', more: true },
    { id: 'members-only', kind: 'choice', label: 'Outside the open hours, is the space for members alone?', options: options({ yes: 'Yes', no: 'No' }), value: 'no', more: true },
  ],
  fill(answers) {
    const attended = answers.choice('attended') === 'yes'
    const membersOnly = answers.choice('members-only') === 'yes'
    const quiet = answers.number('quiet')
    const closed = answers.number('closed')
    const later = answers.number('later')
    const opens = answers.number('opens')
    const membersStay = answers.choice('members-stay') === 'yes'
    // Later at the weekend, where it is: and for whoever may stay after closing, no closing at all.
    const weeknight = all(fails('weekend-night'))
    const weekend = all(holds('weekend-night'))
    const closing = (on: 'weeknight' | 'weekend') =>
      membersStay
        ? later > 0
          ? { unless: { match: 'any' as const, tests: [on === 'weeknight' ? holds('weekend-night') : fails('weekend-night'), holds('is-member')] } }
          : { unless: all(holds('is-member')) }
        : later > 0
          ? { unless: on === 'weeknight' ? weekend : weeknight }
          : {}
    const isMember = yesNo('is-member', 'they are a member', 'they are not a member')
    // Quiet before closing, or closing is the quiet.
    const quietToo = quiet > 0 && quiet < closed
    const before = (quietToo ? quiet : closed) - 1
    return {
      procedures: [
        {
          id: 'closing-up',
          title: 'Closing up',
          purpose: 'So the neighbors get their quiet, and the space is never left open.',
          trigger: 'The evening comes to an end',
          outcome: 'The space is empty and locked',
          steps: [
            { id: 'quiet', actor: 'Whoever is opening', action: 'turns the music off, and asks for quiet, in time', policies: [{ policy: 'using-the-space-at-a-time', otherwise: 'Turn it off now.' }] },
            { id: 'leave', actor: 'Whoever is opening', action: membersStay ? 'asks everyone but members to leave before closing time' : 'asks everyone to leave before closing time', policies: [] },
            { id: 'lock', actor: 'Whoever is opening', action: 'puts everything away, and locks the gate', policies: [{ policy: 'locking-up', otherwise: 'Go back and lock up.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'locking-up', title: 'Locking up', topic: 'spaces', purpose: 'The space is never left open.', subject: 'Whoever leaves last', verb: 'is', action: 'leaving the space as they should' },
          [
            {
              requirement: { id: 'locked', condition: all(holds('gate-locked'), holds('property-secured')), reason: 'They lock the gate, and secure the group’s things.' },
              facts: [yesNo('gate-locked', 'they locked the gate', 'they left the gate unlocked'), yesNo('property-secured', 'they secured the group’s things', 'they left the group’s things out')],
              met: { 'gate-locked': true, 'property-secured': true },
              no: [{ id: 'open-gate', title: 'The gate left open overnight', facts: { 'gate-locked': false } }],
            },
            ...(attended
              ? [
                  {
                    requirement: { id: 'there', condition: all(holds('present-while-open')), reason: 'They are there the whole time it is open to the public.' },
                    facts: [yesNo('present-while-open', 'they are there whenever it is open to the public', 'they left it open, and went')],
                    met: { 'present-while-open': true },
                    no: [{ id: 'left-open', title: 'Opened, then left for an hour', facts: { 'present-while-open': false } }],
                  },
                ]
              : []),
          ],
          { id: 'locked', title: 'Everything put away, gate locked' }
        ),
        { id: 'the-open-hours', title: 'The open hours', topic: 'spaces', kind: 'statement', purpose: 'Neighbors know when they will find the gate open, and members know when to open it.', text: 'The space is open to the public {open-hours}.', terms: [words('open-hours', 'When the space is open to the public', phrase(answers.text('open-hours')))] },
        permission(
          {
            id: 'using-the-space-at-a-time',
            title: 'Closing time and quiet hours',
            topic: 'spaces',
            purpose: 'The neighbors can sleep, and whoever locks up is not left waiting.',
            subject: 'Someone',
            action: 'be in the space, as they are, at that hour',
          },
          [
            ...(quietToo
              ? [
                  {
                    requirement: { id: 'quiet', condition: { match: 'any' as const, tests: [fails('making-noise'), lessThan('hour', quiet)] }, ...(later > 0 ? { unless: weekend } : {}), reason: later > 0 ? `Music and noise stop by ${quiet}:00 on a weeknight.` : `Music and noise stop by ${quiet}:00.` },
                    facts: [yesNo('making-noise', 'they are playing music or making noise', 'they are quiet')],
                    met: { 'making-noise': false },
                    yes: [{ id: 'music-before', title: 'A radio, an hour before it goes quiet', facts: { 'making-noise': true, hour: quiet - 1 } }],
                    no: [{ id: 'loud-late', title: 'A radio once it should be quiet, on a Tuesday', facts: { 'making-noise': true, hour: quiet } }],
                  },
                  ...(later > 0
                    ? [
                        {
                          requirement: { id: 'quiet-weekend', condition: { match: 'any' as const, tests: [fails('making-noise'), lessThan('hour', quiet + later)] }, unless: weeknight, reason: `Music and noise stop by ${quiet + later}:00 on a Friday or Saturday night.` },
                          facts: [],
                          met: {},
                          no: [{ id: 'loud-saturday', title: 'A band still playing once it should be quiet, on a Saturday', facts: { 'making-noise': true, 'weekend-night': true, hour: quiet + later } }],
                        },
                      ]
                    : []),
                ]
              : []),
            ...(membersOnly
              ? [
                  {
                    requirement: { id: 'members', condition: all(holds('is-member')), unless: all(holds('during-open-hours')), reason: 'Outside the open hours, only members.' },
                    facts: [isMember, yesNo('during-open-hours', 'it is during the open hours', 'it is outside them')],
                    met: { 'is-member': true, 'during-open-hours': false },
                    no: [{ id: 'a-passer-by', title: 'A passer-by, on a Monday morning', facts: { 'is-member': false } }],
                    yes: [{ id: 'a-neighbor', title: 'A neighbor, in the open hours', facts: { 'is-member': false, 'during-open-hours': true } }],
                  },
                ]
              : []),
            {
              requirement: {
                id: 'closed',
                condition: all(lessThan('hour', closed)),
                ...closing('weeknight'),
                reason: `${membersStay ? 'Apart from members, the space is empty' : 'The space is empty and locked'} by ${closed}:00${later > 0 ? ' on a weeknight' : ''}.`,
              },
              facts: [...(later > 0 ? [yesNo('weekend-night', 'it is a Friday or a Saturday night', 'it is not a Friday or a Saturday night')] : []), HOUR, ...(membersStay ? [isMember] : [])],
              met: { ...(later > 0 ? { 'weekend-night': false } : {}), hour: before, ...(membersStay ? { 'is-member': false } : {}) },
              ...(membersStay ? { yes: [{ id: 'member-late', title: 'A member watering after closing', facts: { 'is-member': true, hour: closed } }] } : {}),
              no: [{ id: 'after-closing', title: 'Still there after closing on a Wednesday', facts: { hour: closed } }],
            },
            ...(later > 0
              ? [
                  {
                    requirement: {
                      id: 'closed-weekend',
                      condition: all(lessThan('hour', closed + later)),
                      ...closing('weekend'),
                      reason: `${membersStay ? 'Apart from members, the space is empty' : 'The space is empty and locked'} by ${closed + later}:00 on a Friday or Saturday night.`,
                    },
                    facts: [],
                    met: {},
                    no: [{ id: 'after-closing-saturday', title: 'Still there after closing on a Saturday', facts: { 'weekend-night': true, hour: closed + later } }],
                  },
                ]
              : []),
            // Empty through the night, until the morning: an hour after midnight is before closing too.
            ...(opens > 0
              ? [
                  {
                    requirement: { id: 'morning', condition: all(atLeast('hour', opens)), reason: `No one is there between closing and ${opens}:00 in the morning.` },
                    facts: [],
                    met: {},
                    no: [{ id: 'small-hours', title: 'Still there an hour before morning', facts: { hour: opens - 1 } }],
                  },
                ]
              : []),
          ],
          { id: 'afternoon', title: 'Weeding on a Sunday afternoon' }
        ),
      ],
    }
  },
})

const PROJECTS: Starter = asked({
  id: 'projects',
  stage: 'running',
  title: 'Proposing a project',
  description: 'Anything beyond the space’s everyday upkeep, from a new bench to a deck, starts as a written proposal, has someone who sees it through, and is paid for before work starts.',
  topic: 'spaces',
  chapter: 'Projects',
  questions: [
    { id: 'approver', kind: 'text', who: true, label: 'Who approves a project?', value: 'the special projects committee' },
    { id: 'funded', kind: 'choice', label: 'Must it be paid for before work starts?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
  ],
  fill(answers) {
    const approver = phrase(answers.text('approver'))
    const upkeep = all(holds('regular-upkeep'))
    const funded = answers.choice('funded') === 'yes'
    return {
      procedures: [
        {
          id: 'proposing-a-project',
          title: 'Proposing a project',
          purpose: 'So a project is thought through before anything is dug up, and somebody sees it through.',
          trigger: 'A member has an idea for the space beyond its everyday upkeep',
          outcome: 'The project is approved, with a steward and the money for it, or the member knows why not',
          steps: [
            {
              id: 'write',
              actor: 'The member',
              action:
                'writes a proposal: what it is, a sketch, why it helps, what could go wrong and how they will deal with it, the upkeep it adds, what it costs and where the money comes from, the tools, the space it takes and what it changes, how long it takes, who stewards it, the alternatives, and the details a stand-in would need',
              policies: [],
            },
            { id: 'review', actor: capitalize(approver), action: 'reviews it with the member, and asks for anything missing', policies: [{ policy: 'a-complete-project-proposal', otherwise: 'Ask for what is missing.' }] },
            { id: 'decide', actor: capitalize(approver), action: 'decides', policies: [{ policy: 'taking-on-a-project', otherwise: 'Say what is missing.' }] },
            { id: 'steward', actor: 'The steward', action: 'leads the work, and makes only small changes to the plan', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'a-complete-project-proposal', title: 'A complete project proposal', topic: 'spaces', purpose: 'A project that is fully thought through avoids confusion and conflict, and never stops halfway.', subject: 'A project proposal', verb: 'is', action: 'complete' },
          // Its parts in four groups, each answered whole: what it is, why, what it takes, and how.
          PROPOSAL_GROUPS.map(([group, title, parts]) => {
            const answered = PROPOSAL.filter(([id]) => parts.includes(id))
            return {
              requirement: { id: group, condition: all(...answered.map(([id]) => holds(`answers-${id}`))), reason: answered.map(([, , reason]) => reason).join(' ') },
              facts: answered.map(([id, part]) => yesNo(`answers-${id}`, `it answers ${part}`, `it leaves out ${part}`)),
              met: Object.fromEntries(answered.map(([id]) => [`answers-${id}`, true])),
              no: [{ id: `no-${group}`, title, facts: { [`answers-${answered[0][0]}`]: false } }],
            }
          }),
          { id: 'every-part', title: 'Every part of the proposal answered' }
        ),
        permission(
          {
            id: 'taking-on-a-project',
            title: 'Taking on a project',
            topic: 'spaces',
            purpose: 'The space changes only in ways the group has thought about, and a project never stops halfway for want of money or of someone to lead it.',
            subject: 'A project',
            action: 'go ahead',
          },
          [
            {
              requirement: { id: 'proposal', condition: all(holds('proposal-complete')), unless: upkeep, reason: 'Write a proposal that answers every question first.' },
              facts: [yesNo('regular-upkeep', 'it is part of the space’s everyday upkeep', 'it is beyond the space’s everyday upkeep'), yesNo('proposal-complete', 'its written proposal answers every question', 'its proposal is missing something')],
              met: { 'regular-upkeep': false, 'proposal-complete': true },
              yes: [{ id: 'sweeping', title: 'Sweeping the paths', facts: { 'regular-upkeep': true, 'proposal-complete': false, 'steward-named': false, ...(funded ? { funded: false } : {}), 'project-approved': false } }],
              no: [{ id: 'just-an-idea', title: 'A deck, with only a sketch', facts: { 'proposal-complete': false } }],
            },
            {
              requirement: { id: 'steward', condition: all(holds('steward-named')), unless: upkeep, reason: 'Someone has to see it through.' },
              facts: [yesNo('steward-named', 'someone is named to see it through', 'nobody is named to see it through')],
              met: { 'steward-named': true },
              no: [{ id: 'no-steward', title: 'Nobody to lead it', facts: { 'steward-named': false } }],
            },
            ...(funded
              ? [
                  {
                    requirement: { id: 'funded', condition: all(holds('funded')), unless: upkeep, reason: 'It is paid for before work starts.' },
                    facts: [yesNo('funded', 'the money for it is there', 'the money for it is not there yet')],
                    met: { funded: true },
                    no: [{ id: 'unfunded', title: 'Waiting on a grant', facts: { funded: false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'approved', condition: all(holds('project-approved')), unless: upkeep, reason: `${capitalize(approver)} approves it first.` },
              facts: [yesNo('project-approved', `${approver} approved it`, `${approver} has not approved it`)],
              met: { 'project-approved': true },
              no: [{ id: 'unapproved', title: 'Started before anyone said yes', facts: { 'project-approved': false } }],
            },
          ],
          { id: 'a-bench', title: 'A new bench, proposed, funded and approved' }
        ),
      ],
    }
  },
})

const WHO_KEEPS_THE_AGENDA: Id = 'who-keeps-the-agenda'

/** Whose the agenda is to put in order, besides whoever runs the meeting and whoever takes its minutes: see policies/ordering-the-agenda.rego. */
const keeperOfTheAgenda = (who: string): ChoicePolicy => ({
  id: WHO_KEEPS_THE_AGENDA,
  title: 'Who keeps the agenda',
  topic: 'meetings',
  kind: 'choice',
  purpose: 'Whoever wants something on it knows whom to ask, and somebody sees to it that a meeting takes things up in an order that works.',
  notes: 'They take what is asked for, and put it in order. Whoever runs the meeting, or takes its minutes, can do it as well.',
  lead: 'The agenda of a members’ meeting is kept by',
  facts: [],
  outcomes: [{ id: 'whoever', label: who }],
  cases: [],
  otherwise: 'whoever',
  examples: [answer('a-new-shed', 'A member wants the meeting to talk about a new shed', 'whoever', {})],
})

const AGENDA: Starter = asked({
  id: 'setting-the-agenda',
  stage: 'meeting',
  title: 'Setting the agenda',
  description: 'How something gets on the agenda of the next meeting: asked for ahead of time, or added at the meeting if it cannot wait and the members agree.',
  topic: 'meetings',
  chapter: 'Meetings',
  // A group that took this up before it said who keeps it by a policy of its own has all of it still.
  besides: [WHO_KEEPS_THE_AGENDA],
  questions: [
    { id: 'ahead', kind: 'number', label: 'How long before the meeting is the agenda set?', unit: 'days', min: 1, max: 60, value: 14 },
    {
      id: 'keeper',
      kind: 'text',
      who: true,
      some: true,
      saidBy: AGENDA_KEPT,
      held: ['Secretary'],
      label: 'Who keeps the agenda?',
      note: 'Whoever wants something on it asks them, and they put it in order. Whoever runs the meeting can as well.',
      value: 'the secretary',
    },
  ],
  fill(answers) {
    const ahead = answers.number('ahead')
    const keeper = phrase(answers.text('keeper'))
    return {
      procedures: [],
      policies: [
        permission(
          {
            id: 'adding-to-the-agenda',
            title: 'Adding to the agenda',
            topic: 'meetings',
            purpose: 'Members know beforehand what will be decided, and something that cannot wait still can be.',
            subject: 'An item',
            action: 'go on a meeting’s agenda',
          },
          [
            {
              requirement: {
                id: 'in-time',
                condition: all(atLeast('days-before-meeting', ahead)),
                unless: all(holds('urgent'), holds('members-agreed')),
                reason: `Ask ${keeper} at least ${days(ahead)} before the meeting. Something urgent can be added at the meeting, if the members agree.`,
              },
              facts: [
                duration('days-before-meeting', 'the time between asking and the meeting', 'days'),
                yesNo('urgent', 'it cannot wait for the next meeting', 'it can wait'),
                yesNo('members-agreed', 'the members at the meeting agreed to add it', 'the members did not agree to add it'),
              ],
              met: { 'days-before-meeting': ahead, urgent: false, 'members-agreed': false },
              yes: [{ id: 'urgent', title: 'A burst pipe, raised at the meeting', facts: { 'days-before-meeting': 0, urgent: true, 'members-agreed': true } }],
              no: [{ id: 'late', title: ahead > 1 ? 'Asked too close to the meeting' : 'Asked on the day', facts: { 'days-before-meeting': ahead - 1 } }],
            },
          ],
          { id: 'asked-early', title: 'Asked a month ahead' }
        ),
        keeperOfTheAgenda(keeper),
      ],
      bylaws: { article: 'Meetings', sections: [{ id: 'adding-to-the-agenda', title: 'Adding to the agenda', policy: 'adding-to-the-agenda' }] },
    }
  },
})

export const SHARING_STARTERS: readonly Starter[] = [SHARED_RESOURCE, MEMBERS_SHARE, DISCIPLINE, HOURS, PROJECTS]
export const JOINING_STARTERS: readonly Starter[] = [TRIAL]
export const AGENDA_STARTERS: readonly Starter[] = [AGENDA]
