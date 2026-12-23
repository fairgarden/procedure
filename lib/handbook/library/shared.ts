import { capitalize, days, options, permission, phrase } from '../basics/write.ts'
import { MONTHS, type ChoiceExample, type ChoicePolicy, type Month } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { IN_GOOD_STANDING } from './facts.ts'
import { all, among, answer, atMost, choice, count, holds, yesNo } from './helpers.ts'
import { routine } from './terms.ts'

/** What a group shares: its space, its tools, and its notice board. */

/** The months from one to another, both included. */
const monthsFrom = (first: Month, last: Month): Month[] => MONTHS.slice(MONTHS.indexOf(first), MONTHS.indexOf(last) + 1)

/** The months something is done in, as most who grow things have them. */
export const SEASONS = { summer: monthsFrom('may', 'october'), longer: monthsFrom('april', 'november'), all: undefined } as const

/**
 * What has to be done again and again: how often is the policy's to say, and
 * how is each procedure's, so a committee can write the one while the members
 * keep the other. The app works out from the policy when each is due.
 */
const SPACE: Starter = asked({
  id: 'the-space',
  stage: 'running',
  title: 'Looking after the space',
  description: 'How often the beds are watered and the paths swept, who sees that each is done, and how it is done.',
  topic: 'spaces',
  chapter: 'Looking after the space',
  questions: [
    { id: 'watering', kind: 'number', label: 'How often are the beds watered?', note: 'Every so many days.', unit: 'days', min: 1, max: 30, value: 1 },
    {
      id: 'season',
      kind: 'choice',
      label: 'In which months?',
      options: options({ summer: 'From May to October', longer: 'From April to November', all: 'All year' }),
      value: 'summer',
    },
    { id: 'sweeping', kind: 'number', label: 'How often are the paths swept?', note: 'Every so many days.', unit: 'days', min: 1, max: 60, value: 3 },
    {
      id: 'who',
      kind: 'text',
      label: 'Who sees that each is done?',
      note: 'They ask members in turn, and find someone else when the one asked cannot.',
      value: 'the secretary',
    },
  ],
  fill(answers) {
    const months = SEASONS[answers.choice('season') as keyof typeof SEASONS]
    const who = phrase(answers.text('who'))
    const schedule = (every: number) => ({ every, unit: 'day' as const })
    return {
      procedures: [
        {
          id: 'watering-the-beds',
          title: 'Watering the beds',
          purpose: 'So every bed has water when it needs it, and nobody has to guess whether it was done.',
          carriesOut: { policy: 'looking-after-the-space', term: 'watering' },
          outcome: 'Every bed is watered, and the log says when',
          steps: [
            { id: 'water', actor: 'The member whose turn it is', action: 'waters every bed at the roots, the seedlings first', policies: [] },
            { id: 'log', actor: 'The member whose turn it is', action: 'writes the date in the log, and anything that looked wrong', policies: [] },
          ],
        },
        {
          id: 'sweeping-the-paths',
          title: 'Sweeping the paths',
          purpose: 'So the paths are safe to walk on, and the space looks cared for.',
          carriesOut: { policy: 'looking-after-the-space', term: 'sweeping' },
          outcome: 'The paths are clear, and the log says when',
          steps: [
            { id: 'sweep', actor: 'The member whose turn it is', action: 'sweeps the paths, and puts what they sweep up in the compost or the bin', policies: [] },
            { id: 'log', actor: 'The member whose turn it is', action: 'writes the date in the log, and anything that needs fixing', policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'looking-after-the-space',
          title: 'Looking after the space',
          topic: 'spaces',
          kind: 'statement',
          purpose: 'So the beds and paths are cared for on time, and someone always knows whose turn it is.',
          text: `The beds are watered {watering}, and the paths swept {sweeping}. ${capitalize(who)} sees that each is done, asking members in turn.`,
          terms: [
            routine('watering', 'Watering the beds', { ...schedule(answers.number('watering')), ...(months ? { months: [...months] } : {}) }, who),
            routine('sweeping', 'Sweeping the paths', schedule(answers.number('sweeping')), who),
          ],
        },
      ],
    }
  },
})

const TOOL_KIND = choice('tool-kind', 'the kind of tool', { 'hand-tool': 'a hand tool', 'power-tool': 'a power tool', ladder: 'a ladder' })

const TOOLS: Starter = asked({
  id: 'tools',
  stage: 'running',
  title: 'Borrowing tools',
  description: 'Lending the group’s tools: how many one person can have at once, for how long, and who is shown how to use them first.',
  topic: 'other',
  chapter: 'Tools',
  questions: [
    { id: 'most', kind: 'number', label: 'How many tools can someone have at once?', min: 1, max: 50, value: 3 },
    { id: 'back', kind: 'number', label: 'How long can they keep one?', unit: 'days', min: 1, max: 365, value: 7 },
    {
      id: 'shown',
      kind: 'choice',
      label: 'Does someone show them how to use it first?',
      options: options({ risky: 'For power tools and ladders', all: 'For every tool', none: 'No' }),
      value: 'risky',
    },
    { id: 'holder', more: true, kind: 'text', who: true, label: 'Who lends them out?', value: 'a key holder' },
    { id: 'ask-first', more: true, kind: 'choice', label: 'Does a member ask before borrowing one?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const askFirst = answers.choice('ask-first') === 'yes'
    const most = answers.number('most')
    const shown = answers.choice('shown')
    const holder = phrase(answers.text('holder'))
    // "a key holder" the first time, and "the key holder" from then on.
    const again = holder.replace(/^an? /, 'the ')
    return {
      procedures: [
        {
          id: 'lending-a-tool',
          title: 'Lending a tool',
          purpose: 'So tools go out to people who can use them safely, and come back.',
          trigger: 'A member wants to borrow a tool',
          outcome: 'The tool is back, clean, and anything broken has been noted',
          steps: [
            { id: 'ask', actor: 'The member', action: `asks ${holder}, or writes their name, the tool and the date in the tool book`, policies: [] },
            {
              id: 'check',
              actor: capitalize(again),
              action: 'checks the member may borrow it',
              policies: [{ policy: 'borrowing-a-tool', otherwise: 'Say why, and what would put it right.' }],
            },
            { id: 'return', actor: 'The member', action: `brings it back clean within ${days(answers.number('back'))}, and says if anything broke`, policies: [] },
            { id: 'check-in', actor: capitalize(again), action: 'checks it back in, and puts anything broken aside with a note', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'borrowing-a-tool',
            title: 'Borrowing a tool',
            topic: 'other',
            purpose: 'Shared tools only work if they come back, and nobody gets hurt using them.',
            subject: 'A member',
            action: 'borrow a tool',
          },
          [
            ...(askFirst
              ? [
                  {
                    requirement: { id: 'asked', condition: all(holds('cleared')), reason: 'They ask first.' },
                    facts: [yesNo('cleared', 'they asked first, and were told yes', 'they did not ask')],
                    met: { cleared: true },
                    no: [{ id: 'just-took-it', title: 'Took the saw without asking', facts: { cleared: false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'good-standing', condition: all(holds('in-good-standing')), reason: 'Tools are for members in good standing.' },
              facts: [IN_GOOD_STANDING],
              met: { 'in-good-standing': true },
              no: [{ id: 'lapsed', title: 'Not in good standing this year', facts: { 'in-good-standing': false } }],
            },
            {
              requirement: { id: 'few-out', condition: all(atMost('tools-out', most - 1)), reason: 'Bring back a tool you have out first.' },
              facts: [count('tools-out', 'the number of tools the member has out already')],
              met: { 'tools-out': 0 },
              yes: most > 1 ? [{ id: 'one-more', title: 'The last one they can have at once', facts: { 'tools-out': most - 1 } }] : [],
              no: [{ id: 'too-many', title: 'As many out already as anyone can have', facts: { 'tools-out': most } }],
            },
            ...(shown === 'none'
              ? []
              : [
                  {
                    requirement: {
                      id: 'trained',
                      condition: all(holds('shown-how')),
                      ...(shown === 'risky' ? { unless: all(among('tool-kind', 'hand-tool')) } : {}),
                      reason: 'Ask somebody to show you how to use it safely first. It takes ten minutes.',
                    },
                    facts: [yesNo('shown-how', 'the member has been shown how to use the tool safely', 'the member has not been shown how to use the tool safely'), ...(shown === 'risky' ? [TOOL_KIND] : [])],
                    met: { 'shown-how': true, ...(shown === 'risky' ? { 'tool-kind': 'power-tool' } : {}) },
                    yes: shown === 'risky' ? [{ id: 'spade', title: 'A spade for the weekend, without a lesson', facts: { 'shown-how': false, 'tool-kind': 'hand-tool' } }] : [],
                    no: [{ id: 'untrained', title: 'A ladder, and never shown how to use it', facts: { 'shown-how': false, ...(shown === 'risky' ? { 'tool-kind': 'ladder' } : {}) } }],
                  },
                ]),
          ],
          { id: 'hedge-trimmer', title: 'A hedge trimmer, with nothing else out' }
        ),
      ],
    }
  },
})

const NOTICE_KINDS = { plain: 'a plain sheet of paper', colored: 'a colored sheet', large: 'a poster bigger than a sheet of paper', laminated: 'a laminated or permanent sign' }

const NOTICES: Starter = asked({
  id: 'notices',
  stage: 'running',
  title: 'Putting up notices',
  description: 'Anyone may put up a plain sheet; the more official a notice looks, the more people have to agree to it.',
  topic: 'communications',
  chapter: 'Notices',
  questions: [
    {
      id: 'big',
      kind: 'choice',
      label: 'Who can put up something colored, or bigger than a sheet of paper?',
      options: options({ 'any-member': 'Any member', committee: 'A committee', administrator: 'An administrator' }),
      value: 'committee',
    },
    {
      id: 'official',
      kind: 'choice',
      label: 'Who can put up a sign that is laminated, or there to stay?',
      note: 'People read those as more official than a sheet of paper.',
      options: options({ 'any-member': 'Any member', committee: 'A committee', administrator: 'An administrator' }),
      value: 'administrator',
    },
    { id: 'up', more: true, kind: 'number', label: 'When does a notice with no date on it come down?', unit: 'days', min: 1, max: 365, value: 30 },
  ],
  fill(answers) {
    const [big, official] = [answers.choice('big'), answers.choice('official')]
    const shown: ChoiceExample[] = [
      answer('bake-sale', 'A plain flyer for a bake sale', 'any-member', { 'notice-kind': 'plain' }),
      answer('work-day', 'A bright yellow sheet about the work day', big, { 'notice-kind': 'colored' }),
      answer('harvest-fair', 'A big poster for the harvest fair', big, { 'notice-kind': 'large' }),
      answer('watering-times', 'A laminated sign about watering times', official, { 'notice-kind': 'laminated' }),
    ]
    const described = {
      id: 'who-may-post',
      title: 'Who can put up a notice',
      topic: 'communications' as const,
      purpose: 'The more official a notice looks, the more people believe it. So the more people agree to it first, while anyone can still put up a plain sheet.',
    }
    const labels: Record<string, string> = { administrator: 'an administrator', committee: 'a committee', 'any-member': 'any member' }
    const alike = big === 'any-member' && official === 'any-member'
    const policy: ChoicePolicy = {
      ...described,
      ...(alike ? {} : { notes: 'An administrator is whoever looks after the space: the officers, or someone they name.' }),
      kind: 'choice',
      lead: 'A notice can be put up by',
      outcomes: Object.entries(labels).filter(([id]) => id === 'any-member' || id === big || id === official).map(([id, label]) => ({ id, label })),
      cases: [
        ...(official === 'any-member' ? [] : [{ id: 'official-looking', condition: all(among('notice-kind', 'laminated')), outcome: official }]),
        ...(big === 'any-member' ? [] : [{ id: 'eye-catching', condition: all(among('notice-kind', 'colored', 'large')), outcome: big }]),
      ],
      otherwise: 'any-member',
      facts: alike ? [] : [choice('notice-kind', 'the kind of notice', NOTICE_KINDS)],
      examples: alike ? [] : shown,
    }
    return {
      procedures: [
        {
          id: 'putting-up-a-notice',
          title: 'Putting up a notice',
          purpose: 'So the notice board stays useful: current, signed, and no more official-looking than it should be.',
          trigger: 'Someone has something to tell everyone who passes the notice board',
          outcome: 'The notice is up, and comes down when it is out of date',
          steps: [
            { id: 'sign', actor: 'Whoever wants to post a notice', action: 'writes their name and the date on it', policies: [] },
            { id: 'who', actor: 'The person posting it', action: 'checks who can put it up', policies: [{ policy: 'who-may-post' }] },
            { id: 'post', actor: 'Whoever can put it up', action: 'puts it up, or says why not, within a week', policies: [] },
            { id: 'take-down', actor: 'Anyone', action: `takes down a notice once its date has passed, or after ${days(answers.number('up'))}`, policies: [] },
          ],
        },
      ],
      policies: [policy],
    }
  },
})

export const SHARED_STARTERS: readonly Starter[] = [SPACE, TOOLS, NOTICES]
