import { capitalize, days, options, permission, phrase } from '../basics/write.ts'
import type { ChoiceExample, ChoicePolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { IN_GOOD_STANDING } from './facts.ts'
import { all, among, answer, atMost, choice, count, holds, yesNo } from './helpers.ts'

/** What a group shares: its tools, and its notice board. */

const TOOL_KIND = choice('tool_kind', 'the kind of tool', { hand_tool: 'a hand tool', power_tool: 'a power tool', ladder: 'a ladder' })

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
    { id: 'holder', more: true, kind: 'text', label: 'Who lends them out?', value: 'a key holder' },
  ],
  fill(answers) {
    const most = answers.number('most')
    const shown = answers.choice('shown')
    const holder = phrase(answers.text('holder'))
    // "a key holder" the first time, and "the key holder" from then on.
    const again = holder.replace(/^an? /, 'the ')
    return {
      procedures: [
        {
          id: 'lending_a_tool',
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
              policies: [{ policy: 'borrowing_a_tool', otherwise: 'Say why, and what would put it right.' }],
            },
            { id: 'return', actor: 'The member', action: `brings it back clean within ${days(answers.number('back'))}, and says if anything broke`, policies: [] },
            { id: 'check_in', actor: capitalize(again), action: 'checks it back in, and puts anything broken aside with a note', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'borrowing_a_tool',
            title: 'Borrowing a tool',
            topic: 'other',
            purpose: 'Shared tools only work if they come back, and nobody gets hurt using them.',
            subject: 'A member',
            action: 'borrow a tool',
          },
          [
            {
              requirement: { id: 'good_standing', condition: all(holds('in_good_standing')), reason: 'Tools are for members in good standing.' },
              facts: [IN_GOOD_STANDING],
              met: { in_good_standing: true },
              no: [{ id: 'lapsed', title: 'Not in good standing this year', facts: { in_good_standing: false } }],
            },
            {
              requirement: { id: 'few_out', condition: all(atMost('tools_out', most - 1)), reason: 'Bring back a tool you have out first.' },
              facts: [count('tools_out', 'the number of tools the member has out already')],
              met: { tools_out: 0 },
              yes: most > 1 ? [{ id: 'one_more', title: 'The last one they can have at once', facts: { tools_out: most - 1 } }] : [],
              no: [{ id: 'too_many', title: 'As many out already as anyone can have', facts: { tools_out: most } }],
            },
            ...(shown === 'none'
              ? []
              : [
                  {
                    requirement: {
                      id: 'trained',
                      condition: all(holds('shown_how')),
                      ...(shown === 'risky' ? { unless: all(among('tool_kind', 'hand_tool')) } : {}),
                      reason: 'Ask somebody to show you how to use it safely first. It takes ten minutes.',
                    },
                    facts: [yesNo('shown_how', 'the member has been shown how to use the tool safely', 'the member has not been shown how to use the tool safely'), ...(shown === 'risky' ? [TOOL_KIND] : [])],
                    met: { shown_how: true, ...(shown === 'risky' ? { tool_kind: 'power_tool' } : {}) },
                    yes: shown === 'risky' ? [{ id: 'spade', title: 'A spade for the weekend, without a lesson', facts: { shown_how: false, tool_kind: 'hand_tool' } }] : [],
                    no: [{ id: 'untrained', title: 'A ladder, and never shown how to use it', facts: { shown_how: false, ...(shown === 'risky' ? { tool_kind: 'ladder' } : {}) } }],
                  },
                ]),
          ],
          { id: 'hedge_trimmer', title: 'A hedge trimmer, with nothing else out' }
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
      options: options({ any_member: 'Any member', committee: 'A committee', administrator: 'An administrator' }),
      value: 'committee',
    },
    {
      id: 'official',
      kind: 'choice',
      label: 'Who can put up a sign that is laminated, or there to stay?',
      note: 'People read those as more official than a sheet of paper.',
      options: options({ any_member: 'Any member', committee: 'A committee', administrator: 'An administrator' }),
      value: 'administrator',
    },
    { id: 'up', more: true, kind: 'number', label: 'When does a notice with no date on it come down?', unit: 'days', min: 1, max: 365, value: 30 },
  ],
  fill(answers) {
    const [big, official] = [answers.choice('big'), answers.choice('official')]
    const shown: ChoiceExample[] = [
      answer('bake_sale', 'A plain flyer for a bake sale', 'any_member', { notice_kind: 'plain' }),
      answer('work_day', 'A bright yellow sheet about the work day', big, { notice_kind: 'colored' }),
      answer('harvest_fair', 'A big poster for the harvest fair', big, { notice_kind: 'large' }),
      answer('watering_times', 'A laminated sign about watering times', official, { notice_kind: 'laminated' }),
    ]
    const described = {
      id: 'who_may_post',
      title: 'Who can put up a notice',
      topic: 'communications' as const,
      purpose: 'The more official a notice looks, the more people believe it. So the more people agree to it first, while anyone can still put up a plain sheet.',
    }
    const labels: Record<string, string> = { administrator: 'an administrator', committee: 'a committee', any_member: 'any member' }
    const alike = big === 'any_member' && official === 'any_member'
    const policy: ChoicePolicy = {
      ...described,
      ...(alike ? {} : { notes: 'An administrator is whoever looks after the space: the officers, or someone they name.' }),
      kind: 'choice',
      lead: 'A notice can be put up by',
      outcomes: Object.entries(labels).filter(([id]) => id === 'any_member' || id === big || id === official).map(([id, label]) => ({ id, label })),
      cases: [
        ...(official === 'any_member' ? [] : [{ id: 'official_looking', condition: all(among('notice_kind', 'laminated')), outcome: official }]),
        ...(big === 'any_member' ? [] : [{ id: 'eye_catching', condition: all(among('notice_kind', 'colored', 'large')), outcome: big }]),
      ],
      otherwise: 'any_member',
      facts: alike ? [] : [choice('notice_kind', 'the kind of notice', NOTICE_KINDS)],
      examples: alike ? [] : shown,
    }
    return {
      procedures: [
        {
          id: 'putting_up_a_notice',
          title: 'Putting up a notice',
          purpose: 'So the notice board stays useful: current, signed, and no more official-looking than it should be.',
          trigger: 'Someone has something to tell everyone who passes the notice board',
          outcome: 'The notice is up, and comes down when it is out of date',
          steps: [
            { id: 'sign', actor: 'Whoever wants to post a notice', action: 'writes their name and the date on it', policies: [] },
            { id: 'who', actor: 'The person posting it', action: 'checks who can put it up', policies: [{ policy: 'who_may_post' }] },
            { id: 'post', actor: 'Whoever can put it up', action: 'puts it up, or says why not, within a week', policies: [] },
            { id: 'take_down', actor: 'Anyone', action: `takes down a notice once its date has passed, or after ${days(answers.number('up'))}`, policies: [] },
          ],
        },
      ],
      policies: [policy],
    }
  },
})

export const SHARED_STARTERS: readonly Starter[] = [TOOLS, NOTICES]
