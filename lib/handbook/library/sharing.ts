import { capitalize, days, options, permission, phrase } from '../basics/write.ts'
import type { ChoicePolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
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
    { id: 'what', kind: 'text', label: 'What does the group share out?', value: 'a plot' },
    { id: 'who', kind: 'choice', label: 'Who can have one?', options: options({ full: 'Full members', members: 'Any member in good standing' }), value: 'full' },
    { id: 'one', kind: 'choice', label: 'Can someone have more than one?', options: options({ one: 'One each', more: 'More than one' }), value: 'one' },
    { id: 'approver', kind: 'text', label: 'Who approves each one?', value: 'the executive committee' },
    { id: 'notice', kind: 'number', label: 'How long after written notice does a neglected one go back?', unit: 'days', min: 1, max: 90, value: 10 },
  ],
  fill(answers) {
    const what = phrase(answers.text('what'))
    const it = what.replace(/^an? /, 'the ')
    const approver = phrase(answers.text('approver'))
    const notice = answers.number('notice')
    const full = answers.choice('who') === 'full'
    const one = answers.choice('one') === 'one'
    return {
      procedures: [
        {
          id: 'taking-back-a-resource',
          title: `Taking back ${what}`,
          purpose: 'So what the group shares goes to someone who will look after it, and nobody loses theirs without a warning.',
          trigger: `${capitalize(it)} is not being looked after`,
          outcome: `${capitalize(it)} is looked after again, or is with the next person waiting`,
          steps: [
            { id: 'notice', actor: capitalize(approver), action: `tells whoever has it, in writing, what is wrong and that it goes back in ${days(notice)} unless that changes`, policies: [] },
            { id: 'look-again', actor: capitalize(approver), action: `looks again once ${days(notice)} have passed`, policies: [{ policy: 'keeping-a-shared-resource', otherwise: 'It stays with them.' }] },
            { id: 'next', actor: capitalize(approver), action: 'offers it to the next person on the waiting list', policies: [{ policy: 'assigning-a-shared-resource', otherwise: 'Offer it to the one after.' }] },
          ],
        },
      ],
      policies: [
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
            {
              requirement: { id: 'eligible', condition: all(holds('eligible-for-it')), reason: full ? `Only full members are given ${what}.` : `Only members in good standing are given ${what}.` },
              facts: [yesNo('eligible-for-it', full ? 'the member is a full member' : 'the member is in good standing', full ? 'the member is not a full member' : 'the member is not in good standing')],
              met: { 'eligible-for-it': true },
              no: [{ id: 'too-new', title: full ? 'A member who joined this spring' : 'A member whose dues are not paid', facts: { 'eligible-for-it': false } }],
            },
            ...(one
              ? [
                  {
                    requirement: { id: 'one-each', condition: all(fails('holds-one-already')), reason: `Each member has one ${what.replace(/^an? /, '')} at most.` },
                    facts: [yesNo('holds-one-already', `the member has ${what} already`, `the member has none yet`)],
                    met: { 'holds-one-already': false },
                    no: [{ id: 'second', title: 'A second one, for a friend', facts: { 'holds-one-already': true } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'in-turn', condition: all(holds('next-in-line')), reason: 'They go in the order people asked: the next name on the waiting list.' },
              facts: [yesNo('next-in-line', 'the member is next on the waiting list', 'someone is ahead of the member on the waiting list')],
              met: { 'next-in-line': true },
              no: [{ id: 'skipping', title: 'Given to whoever asked last', facts: { 'next-in-line': false } }],
            },
            {
              requirement: { id: 'approved', condition: all(holds('resource-approved')), reason: `${capitalize(approver)} approves each one.` },
              facts: [yesNo('resource-approved', `${approver} approved it`, `${approver} has not approved it`)],
              met: { 'resource-approved': true },
              no: [{ id: 'handed-over', title: 'Handed over by the last one to have it', facts: { 'resource-approved': false } }],
            },
          ],
          { id: 'next-on-the-list', title: 'The next name on the list, approved' }
        ),
        permission(
          {
            id: 'keeping-a-shared-resource',
            title: `Keeping ${what}`,
            topic: 'spaces',
            purpose: 'Whoever has one looks after it, and is told in writing, with time to put it right, before it goes to someone else.',
            subject: `Whoever has ${what}`,
            action: 'keep it',
          },
          [
            {
              requirement: {
                id: 'looked-after',
                condition: { match: 'any', tests: [holds('kept-up'), fails('notified-in-writing'), atMost('days-since-notice', notice)] },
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
    { id: 'open', kind: 'number', label: 'How many hours a year does each member keep the space open?', unit: 'hours', min: 0, max: 500, value: 25 },
    { id: 'work', kind: 'number', label: 'How many hours a year of other work?', unit: 'hours', min: 0, max: 500, value: 15 },
    { id: 'meetings', kind: 'number', label: 'What share of the members’ meetings do they come to?', unit: '%', min: 0, max: 100, value: 50 },
    { id: 'committee', kind: 'choice', label: 'Is each member on a committee?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
  ],
  fill(answers) {
    const open = answers.number('open')
    const work = answers.number('work')
    const meetings = answers.number('meetings')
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
            { id: 'check', actor: 'The membership committee', action: 'checks each member is doing their share', policies: [{ policy: 'a-members-share', otherwise: 'Remind them what is left to do, and by when.' }] },
          ],
        },
      ],
      policies: [
        permission(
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
        ),
      ],
    }
  },
})

const TRIAL: Starter = asked({
  id: 'joining-on-trial',
  stage: 'growing',
  title: 'Trying membership out, with a sponsor',
  description: 'A newcomer joins on trial, with a member to show them how things are done, and becomes a member once they have put in some hours and the members agree.',
  topic: 'membership',
  chapter: 'Joining',
  questions: [
    { id: 'months', kind: 'number', label: 'How long is the trial at least?', unit: 'months', min: 0, max: 24, value: 1 },
    { id: 'hours', kind: 'number', label: 'How many hours do they give first?', unit: 'hours', min: 0, max: 200, value: 8 },
    { id: 'trained', kind: 'choice', label: 'Do they go through training first?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'who', kind: 'choice', label: 'Who agrees to them as members?', options: options({ members: 'The members, at a meeting', committee: 'The membership committee' }), value: 'members' },
  ],
  fill(answers) {
    const months = answers.number('months')
    const hours = answers.number('hours')
    const members = answers.choice('who') === 'members'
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
            { id: 'sponsor', actor: 'The membership committee', action: 'gives them a sponsor: a member who shows them how things are done', policies: [] },
            { id: 'hours', actor: 'The newcomer', action: `gives ${hours} hours, and logs them${answers.choice('trained') === 'yes' ? ', and goes through training' : ''}`, policies: [] },
            { id: 'report', actor: 'The sponsor', action: 'tells the membership committee they are ready', policies: [] },
            { id: 'decide', actor: members ? 'The members' : 'The membership committee', action: 'decide whether they become a member', policies: [{ policy: 'finishing-a-trial', otherwise: 'Say what is still to do.' }] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'finishing-a-trial',
            title: 'Finishing a trial membership',
            topic: 'membership',
            purpose: 'Members are people the group has seen do the work, and a sponsor vouches for.',
            subject: 'Someone on a trial membership',
            action: 'become a member',
          },
          [
            ...(months > 0
              ? [
                  {
                    requirement: { id: 'long-enough', condition: all(atLeast('months-on-trial', months)), reason: `The trial lasts at least ${months === 1 ? 'a month' : `${months} months`}.` },
                    facts: [duration('months-on-trial', 'the time since the trial began', 'months')],
                    met: { 'months-on-trial': months },
                    no: [{ id: 'too-soon', title: 'Asking the week they applied', facts: { 'months-on-trial': 0 } }],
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
            {
              requirement: { id: 'sponsor', condition: all(holds('sponsor-reported')), reason: 'Their sponsor says they are ready.' },
              facts: [yesNo('sponsor-reported', 'their sponsor says they are ready', 'their sponsor has not said they are ready')],
              met: { 'sponsor-reported': true },
              no: [{ id: 'not-vouched', title: 'Their sponsor is not sure yet', facts: { 'sponsor-reported': false } }],
            },
            {
              requirement: { id: 'agreed', condition: all(holds('members-approved')), reason: `${capitalize(by)} agree to them.` },
              facts: [yesNo('members-approved', `${by} agreed`, `${by} have not agreed`)],
              met: { 'members-approved': true },
              no: [{ id: 'voted-down', title: 'Voted down', facts: { 'members-approved': false } }],
            },
          ],
          { id: 'ready', title: 'Hours in, sponsor sure, members agree' }
        ),
      ],
      bylaws: { article: 'Membership', sections: [{ id: 'finishing-a-trial', title: 'Finishing a trial membership', policy: 'finishing-a-trial' }] },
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

const DISCIPLINE: Starter = asked({
  id: 'steps-of-discipline',
  stage: 'running',
  title: 'Steps of discipline',
  description: 'What happens when a member breaks a rule: a warning, a warning in writing, then a fine for something minor or a suspension for something serious.',
  topic: 'conduct',
  chapter: 'Getting along',
  questions: [
    { id: 'fine', kind: 'number', label: 'How much is a fine, in the group’s money?', min: 0, max: 1000, value: 20 },
    { id: 'weeks', kind: 'number', label: 'How long is a first suspension?', unit: 'weeks', min: 1, max: 52, value: 2 },
  ],
  fill(answers) {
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
            { id: 'decide', actor: 'The chair', action: 'takes the next step', policies: [{ policy: 'the-next-step' }] },
            { id: 'tell', actor: 'The chair', action: 'tells the member, and writes it down', policies: [] },
          ],
        },
      ],
      policies: [discipline(answers.number('fine'), answers.number('weeks'))],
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
    { id: 'quiet', kind: 'number', label: 'When does it go quiet on a weeknight?', unit: 'o’clock, on a 24-hour clock', min: 12, max: 24, value: 19 },
    { id: 'closed', kind: 'number', label: 'When is it empty and locked on a weeknight?', unit: 'o’clock, on a 24-hour clock', min: 12, max: 24, value: 21 },
    { id: 'later', kind: 'number', label: 'How much later on Friday and Saturday?', unit: 'hours', min: 0, max: 4, value: 1 },
  ],
  fill(answers) {
    const quiet = answers.number('quiet')
    const closed = answers.number('closed')
    const later = answers.number('later')
    const weeknight = all(fails('weekend-night'))
    const weekend = all(holds('weekend-night'))
    // Quiet before closing, or closing is the quiet.
    const quietToo = quiet < closed
    const before = Math.min(quiet, closed) - 1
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
            { id: 'leave', actor: 'Whoever is opening', action: 'asks everyone to leave before closing time', policies: [] },
            { id: 'lock', actor: 'Whoever is opening', action: 'puts everything away, and locks the gate', policies: [] },
          ],
        },
      ],
      policies: [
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
                    requirement: { id: 'quiet', condition: { match: 'any' as const, tests: [fails('making-noise'), lessThan('hour', quiet)] }, unless: weekend, reason: `Music and noise stop by ${quiet}:00 on a weeknight.` },
                    facts: [yesNo('making-noise', 'they are playing music or making noise', 'they are quiet')],
                    met: { 'making-noise': false },
                    yes: [{ id: 'music-before', title: 'A radio, an hour before it goes quiet', facts: { 'making-noise': true, hour: quiet - 1 } }],
                    no: [{ id: 'loud-late', title: 'A radio once it should be quiet, on a Tuesday', facts: { 'making-noise': true, hour: quiet } }],
                  },
                  {
                    requirement: { id: 'quiet-weekend', condition: { match: 'any' as const, tests: [fails('making-noise'), lessThan('hour', quiet + later)] }, unless: weeknight, reason: `Music and noise stop by ${quiet + later}:00 on a Friday or Saturday night.` },
                    facts: [],
                    met: {},
                    no: [{ id: 'loud-saturday', title: 'A band still playing once it should be quiet, on a Saturday', facts: { 'making-noise': true, 'weekend-night': true, hour: quiet + later } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'closed', condition: all(lessThan('hour', closed)), unless: weekend, reason: `The space is empty and locked by ${closed}:00 on a weeknight.` },
              facts: [yesNo('weekend-night', 'it is a Friday or a Saturday night', 'it is not a Friday or a Saturday night'), count('hour', 'the time, on a 24-hour clock: 19.5 is half past seven in the evening')],
              met: { 'weekend-night': false, hour: before },
              no: [{ id: 'after-closing', title: 'Still there after closing on a Wednesday', facts: { hour: closed } }],
            },
            {
              requirement: { id: 'closed-weekend', condition: all(lessThan('hour', closed + later)), unless: weeknight, reason: `The space is empty and locked by ${closed + later}:00 on a Friday or Saturday night.` },
              facts: [],
              met: {},
              no: [{ id: 'after-closing-saturday', title: 'Still there after closing on a Saturday', facts: { 'weekend-night': true, hour: closed + later } }],
            },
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
    { id: 'approver', kind: 'text', label: 'Who approves a project?', value: 'the special projects committee' },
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
            { id: 'review', actor: capitalize(approver), action: 'reviews it with the member, and asks for anything missing', policies: [] },
            { id: 'decide', actor: capitalize(approver), action: 'decides', policies: [{ policy: 'taking-on-a-project', otherwise: 'Say what is missing.' }] },
            { id: 'steward', actor: 'The steward', action: 'leads the work, and makes only small changes to the plan', policies: [] },
          ],
        },
      ],
      policies: [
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

const AGENDA: Starter = asked({
  id: 'setting-the-agenda',
  stage: 'meeting',
  title: 'Setting the agenda',
  description: 'How something gets on the agenda of the next meeting: asked for ahead of time, or added at the meeting if it cannot wait and the members agree.',
  topic: 'meetings',
  chapter: 'Meetings',
  questions: [
    { id: 'ahead', kind: 'number', label: 'How long before the meeting is the agenda set?', unit: 'days', min: 0, max: 60, value: 14 },
    { id: 'keeper', kind: 'text', label: 'Who keeps the agenda?', value: 'the chair' },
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
              no: [{ id: 'late', title: 'Asked the day before', facts: { 'days-before-meeting': 1 } }],
            },
          ],
          { id: 'asked-early', title: 'Asked a month ahead' }
        ),
      ],
      bylaws: { article: 'Meetings', sections: [{ id: 'adding-to-the-agenda', title: 'Adding to the agenda', policy: 'adding-to-the-agenda' }] },
    }
  },
})

export const SHARING_STARTERS: readonly Starter[] = [SHARED_RESOURCE, MEMBERS_SHARE, DISCIPLINE, HOURS, PROJECTS]
export const JOINING_STARTERS: readonly Starter[] = [TRIAL]
export const AGENDA_STARTERS: readonly Starter[] = [AGENDA]
