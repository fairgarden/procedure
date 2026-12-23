import { capitalize, days, options, orAlways, permission, phrase, sentence, type Part } from '../basics/write.ts'
import type { PermissionPolicy, Procedure } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { days as daysTerm, oneOf } from './terms.ts'
import { all, among, atLeast, atMost, duration, holds, no, yes, yesNo } from './helpers.ts'
import { FEE_PAID, KIND_OF_MEMBER } from './facts.ts'

/**
 * Growing: teaching each other, trusting new people with the place, and what
 * to do when there is no more room.
 */

export const DOING_A_TASK_ALONE: PermissionPolicy = {
  id: 'doing-a-task-alone',
  title: 'Doing a task on your own',
  topic: 'volunteers',
  kind: 'permission',
  purpose:
    'People learn by watching, then doing. Being shown once, then doing it once with someone watching, keeps people safe, keeps the tools working, and gives new volunteers confidence.',
  subject: 'A volunteer',
  action: 'do a task on their own',
  facts: [
    yesNo('was-shown', 'someone has shown the volunteer how to do the task', 'nobody has shown the volunteer how to do the task yet'),
    yesNo('practiced', 'the volunteer has done the task once while someone watched', 'the volunteer has not yet done the task while someone watched'),
  ],
  requirements: [
    { id: 'shown', condition: all(holds('was-shown')), reason: 'Ask someone who knows the task to show you first.' },
    { id: 'practiced-once', condition: all(holds('practiced')), reason: 'Do it once with someone watching first.' },
  ],
  examples: [
    yes('shown-and-tried', 'Shown how to prune, then pruned a row while someone watched', { 'was-shown': true, practiced: true }),
    no('watched-only', 'Watched once, and has not tried yet', 'practiced-once', { 'was-shown': true, practiced: false }),
    no('taught-themselves', 'Learned it from a video, and tried it with someone watching', 'shown', { 'was-shown': false, practiced: true }),
  ],
}

export const TEACHING_A_TUTORIAL: PermissionPolicy = {
  id: 'teaching-a-tutorial',
  title: 'Teaching a tutorial',
  topic: 'volunteers',
  kind: 'permission',
  purpose:
    'Anyone who has had a tutorial can teach it, so what the group knows spreads and does not rest on one person. The members endorse each tutorial once, so everyone is taught the same safe way.',
  subject: 'A member',
  action: 'teach a tutorial',
  facts: [
    yesNo('had-tutorial', 'the member has had the tutorial themselves', 'the member has not had the tutorial themselves'),
    yesNo('tutorial-endorsed', 'the members have endorsed the tutorial', 'the members have not endorsed the tutorial yet'),
  ],
  requirements: [
    { id: 'had-it', condition: all(holds('had-tutorial')), reason: 'Take the tutorial yourself first; then you can teach it.' },
    { id: 'endorsed', condition: all(holds('tutorial-endorsed')), reason: 'Bring the tutorial to a members’ meeting for the members to endorse first.' },
  ],
  examples: [
    yes('took-it-last-spring', 'Took the pruning tutorial last spring', { 'had-tutorial': true, 'tutorial-endorsed': true }),
    no('knows-it-already', 'Knows the job well, but never took the tutorial', 'had-it', { 'had-tutorial': false, 'tutorial-endorsed': true }),
    no('new-tutorial', 'A new tutorial the members have not seen yet', 'endorsed', { 'had-tutorial': true, 'tutorial-endorsed': false }),
  ],
}

export const LEARNING_A_TASK: Procedure = {
  id: 'learning-a-task',
  title: 'Learning a task',
  purpose: 'So every task is learned the same safe way, and everyone who learns it can pass it on.',
  trigger: 'A volunteer wants to do something they have not done here before',
  outcome: 'They can do it on their own, and can teach it to the next person',
  steps: [
    { id: 'show', actor: 'A member who knows the task', action: 'shows how it is done, and why, from start to finish', policies: [] },
    { id: 'practice', actor: 'The volunteer', action: 'does it once while that member watches, and asks anything', policies: [] },
    {
      id: 'ready',
      actor: 'The member who showed them',
      action: 'says whether the volunteer is ready to do it alone',
      policies: [{ policy: 'doing-a-task-alone', otherwise: 'Show it again, or practice once more, until both of you are happy.' }],
    },
    {
      id: 'teach',
      actor: 'The volunteer',
      action: 'signs up to teach the tutorial next time, if they would like to',
      details: 'A new tutorial is written down on a page or two, and endorsed by the members at a meeting, before anyone teaches it. Those who teach it are its working group, and keep it up to date.',
      policies: [{ policy: 'teaching-a-tutorial', otherwise: 'Take the tutorial first, or ask the members to endorse it at the next meeting.' }],
    },
  ],
}

const KEYS: Starter = asked({
  id: 'keys',
  stage: 'growing',
  title: 'A key of one’s own',
  description: 'The step between volunteer and member: who may have a key to come and go on their own, and how they get one.',
  topic: 'spaces',
  chapter: 'Keys and places',
  questions: [
    { id: 'hours', kind: 'number', label: 'How many hours does someone volunteer before they can have a key?', unit: 'hours', note: 'With 0, nobody has to volunteer first.', min: 0, max: 200, value: 8 },
    {
      id: 'first',
      kind: 'several',
      label: 'What else is needed?',
      options: options({
        orientation: 'They have been to an orientation',
        vouched: 'Someone who has a key vouches for them',
        member: 'They are a member, or someone the group agrees may have one',
        joined: 'They have done everything joining takes',
        fee: 'Their fee is paid',
      }),
      value: ['orientation', 'vouched'],
    },
    { id: 'rules', kind: 'text', lines: 3, optional: true, label: 'What do they agree to?', note: 'Leave it empty where nobody agrees to key rules.', value: 'Lock up when you leave, never lend the key, and say so at once if it is lost.' },
    { id: 'keeper', more: true, kind: 'text', who: true, label: 'Who keeps the list of keys?', value: 'the secretary' },
  ],
  fill(answers) {
    const hours = answers.number('hours')
    const first = answers.several('first')
    const keeper = capitalize(phrase(answers.text('keeper')))
    const rules = answers.text('rules')
    const parts: Part[] = [
      ...(hours > 0
        ? [
            {
              requirement: { id: 'hours', condition: all(atLeast('volunteer-hours', hours)), reason: 'Come a few more times first, so people get to know you.' },
              facts: [duration('volunteer-hours', 'the time the volunteer has given', 'hours')],
              met: { 'volunteer-hours': hours + 12 },
              yes: [{ id: 'just-enough', title: 'Just enough hours so far', facts: { 'volunteer-hours': hours } }],
              no: [{ id: 'an-hour-short', title: 'An hour short', facts: { 'volunteer-hours': hours - 1 } }],
            },
          ]
        : []),
      ...(first.includes('orientation')
        ? [
            {
              requirement: { id: 'oriented', condition: all(holds('volunteer-oriented')), reason: 'Come to an orientation first.' },
              facts: [yesNo('volunteer-oriented', 'the volunteer has been to an orientation', 'the volunteer has not been to an orientation')],
              met: { 'volunteer-oriented': true },
              no: [{ id: 'missed-orientation', title: 'Missed the orientation', facts: { 'volunteer-oriented': false } }],
            },
          ]
        : []),
      ...(first.includes('vouched')
        ? [
            {
              requirement: { id: 'vouched', condition: all(holds('vouched-for')), reason: 'Ask a key holder you have worked with to vouch for you.' },
              facts: [yesNo('vouched-for', 'a key holder has vouched for the volunteer', 'no key holder has vouched for the volunteer')],
              met: { 'vouched-for': true },
              no: [{ id: 'nobody-vouches', title: 'Nobody has worked with them enough to vouch', facts: { 'vouched-for': false } }],
            },
          ]
        : []),
      ...(first.includes('member')
        ? [
            {
              requirement: { id: 'member', condition: all(among('kind', 'member')), unless: all(holds('group-agreed')), reason: 'Keys are for members, and anyone else the group agrees to.' },
              facts: [KIND_OF_MEMBER, yesNo('group-agreed', 'the group agreed they may have one', 'the group has not agreed')],
              met: { kind: 'member', 'group-agreed': false },
              no: [{ id: 'a-volunteer', title: 'A volunteer, not agreed to', facts: { kind: 'volunteer' } }],
              yes: [{ id: 'agreed', title: 'A volunteer the group agreed to', facts: { kind: 'volunteer', 'group-agreed': true } }],
            },
          ]
        : []),
      ...(first.includes('joined')
        ? [
            {
              requirement: { id: 'joined', condition: all(holds('requirements-completed')), reason: 'Only once everything joining takes is done.' },
              facts: [yesNo('requirements-completed', 'they have done everything joining takes', 'something is left to do')],
              met: { 'requirements-completed': true },
              no: [{ id: 'half-joined', title: 'Halfway through joining', facts: { 'requirements-completed': false } }],
            },
          ]
        : []),
      ...(first.includes('fee')
        ? [
            {
              requirement: { id: 'fee', condition: all(holds('fee-paid')), reason: 'Only once the fee is paid.' },
              facts: [FEE_PAID],
              met: { 'fee-paid': true },
              no: [{ id: 'unpaid', title: 'Everything done but the fee', facts: { 'fee-paid': false } }],
            },
          ]
        : []),
      ...(rules
        ? [
            {
              requirement: { id: 'key-rules', condition: all(holds('agreed-key-rules')), reason: 'Go through the key rules, and agree to them.' },
              facts: [yesNo('agreed-key-rules', 'the volunteer has agreed to the key rules', 'the volunteer has not agreed to the key rules')],
              met: { 'agreed-key-rules': true },
              no: [{ id: 'rules-not-read', title: 'Has not been through the key rules yet', facts: { 'agreed-key-rules': false } }],
            },
          ]
        : []),
    ]
    return {
      procedures: [
        {
          id: 'handing-out-a-key',
          title: 'Handing out a key',
          purpose: 'So keys go to people the group knows and trusts, and the group always knows who has one.',
          trigger: 'A volunteer would like to come and go on their own',
          outcome: 'They have a key, and their name is on the key list',
          steps: [
            {
              id: 'ask',
              actor: 'The volunteer',
              action: first.includes('vouched') ? 'asks a key holder they have worked with to vouch for them' : 'asks for a key',
              policies: [],
            },
            ...(rules ? [{ id: 'rules', actor: 'A key holder', action: 'goes through the key rules with them', details: sentence(rules), policies: [] }] : []),
            {
              id: 'check',
              actor: keeper,
              action: 'checks the volunteer may have a key',
              policies: [{ policy: 'getting-a-key', otherwise: 'Not yet: say what is missing. Most people get there in a month or two.' }],
            },
            { id: 'hand-over', actor: keeper, action: 'adds them to the key list, and gives them a key or the code', policies: [] },
            { id: 'leaving', actor: keeper, action: 'changes the code, or gets the key back, when a key holder leaves', policies: [] },
          ],
        },
      ],
      policies: [
        orAlways(permission(
          {
            id: 'getting-a-key',
            title: 'Getting a key',
            topic: 'spaces',
            purpose: 'A key is the step between volunteering and belonging: it says the group trusts someone with the place when nobody else is there.',
            subject: 'A volunteer',
            action: 'have a key',
          },
          parts,
          { id: 'every-saturday', title: 'Comes every Saturday, two months in' }
        )),
      ],
    }
  },
})

const PASSING = {
  end: 'Someone who turns a place down, or does not answer in time, moves to the end of the list.',
  off: 'Someone who turns a place down, or does not answer in time, comes off the list, and is welcome to join it again.',
  once: 'Someone who turns a place down, or does not answer in time, moves to the end of the list once; the second time, they come off it, and are welcome to join it again.',
} as const

const WAITING: Starter = asked({
  id: 'waiting-list',
  stage: 'growing',
  title: 'When you are full',
  description: 'A waiting list, the order places are offered in, and how long an offer stays open.',
  topic: 'spaces',
  chapter: 'Keys and places',
  questions: [
    { id: 'open', kind: 'number', label: 'How long does someone have to take a place they are offered?', unit: 'days', min: 1, max: 90, value: 14 },
    {
      id: 'passing',
      kind: 'choice',
      label: 'What happens when they turn it down, or do not answer?',
      options: options({ once: 'They move to the end of the list the first time, and come off it the second', end: 'They move to the end of the list', off: 'They come off the list' }),
      value: 'once',
    },
    { id: 'keeper', more: true, kind: 'text', who: true, label: 'Who keeps the list?', value: 'the secretary' },
  ],
  fill(answers) {
    const open = answers.number('open')
    const passing = answers.choice('passing') as keyof typeof PASSING
    const keeper = capitalize(phrase(answers.text('keeper')))
    return {
      procedures: [
        {
          id: 'offering-a-place',
          title: 'Offering a place',
          purpose: 'So places are offered fairly, in order, and none sits empty for long.',
          trigger: 'A place comes free',
          outcome: 'The place is taken by whoever had waited longest and still wanted it',
          steps: [
            { id: 'offer', actor: keeper, action: 'offers the place to the person at the top of the waiting list, in writing, with the date the offer ends', policies: [] },
            { id: 'answer', actor: 'The person offered it', action: `says yes or no within ${days(open)}`, policies: [] },
            {
              id: 'check',
              actor: keeper,
              action: 'checks the place can be taken',
              policies: [{ policy: 'taking-a-place', otherwise: `Offer it to the next person on the list, and ${passing === 'off' ? 'take this person off it' : 'move this person to the end of it'}.` }],
            },
            { id: 'welcome', actor: keeper, action: 'welcomes them, and updates the waiting list', policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'the-waiting-list',
          title: 'The waiting list',
          topic: 'spaces',
          kind: 'statement',
          purpose: 'So a place that comes free goes to whoever has waited longest, and everyone can see that it did.',
          text: 'When every place is taken, anyone can join the waiting list. Places are offered in the order people joined it, and an offer stays open for {open}. {passing}',
          terms: [daysTerm('open', 'How long an offer stays open', open), oneOf('passing', 'What happens when somebody turns a place down', passing, PASSING)],
        },
        permission(
          {
            id: 'taking-a-place',
            title: 'Taking an offered place',
            topic: 'spaces',
            purpose: 'An offer cannot stay open forever while others wait.',
            subject: 'Someone on the waiting list',
            action: 'take a place they were offered',
          },
          [
            {
              requirement: { id: 'in-time', condition: all(atMost('days-since-offer', open)), reason: 'The offer ran out, and the place goes to the next person.' },
              facts: [duration('days-since-offer', 'the time since the place was offered', 'days')],
              met: { 'days-since-offer': 1 },
              yes: [{ id: 'last-day', title: 'Says yes on the last day', facts: { 'days-since-offer': open } }],
              no: [{ id: 'too-late', title: 'Answers a week too late', facts: { 'days-since-offer': open + 7 } }],
            },
            {
              requirement: { id: 'in-turn', condition: all(holds('next-on-list')), reason: 'The place was offered out of turn. It goes to whoever was next on the list.' },
              facts: [yesNo('next-on-list', 'the person was next on the waiting list when the place was offered', 'the person was not next on the waiting list when the place was offered')],
              met: { 'next-on-list': true },
              no: [{ id: 'out-of-turn', title: 'Was offered a place out of turn', facts: { 'next-on-list': false } }],
            },
          ],
          { id: 'next-day', title: 'Says yes the next day' }
        ),
      ],
    }
  },
})

export const GROWING_STARTERS: Starter[] = [
  {
    id: 'training',
    stage: 'growing',
    title: 'Training before doing',
    description:
      'Every task is shown, then practiced once with someone watching. Anyone who has had a tutorial can teach it, once the members have endorsed it.',
    topic: 'volunteers',
    chapter: 'Learning and teaching',
    procedures: [LEARNING_A_TASK],
    policies: [DOING_A_TASK_ALONE, TEACHING_A_TUTORIAL],
  },
  KEYS,
  WAITING,
]
