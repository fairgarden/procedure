import { capitalize, days, options, permission, phrase } from '../basics/write.ts'
import type { Step } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, atLeast, duration, holds, yesNo } from './helpers.ts'

/** Events, and lending out the place they are held in. */

const ENDORSERS = {
  committee: { by: 'a committee, or the members at a meeting,', actor: 'The events committee', none: 'A group with no events committee takes it to the members’ meeting instead.', ask: 'Ask the events committee, or the members’ meeting, to endorse it first.' },
  members: { by: 'the members', actor: 'The members', none: undefined, ask: 'Bring it to the members’ meeting first.' },
  executive: { by: 'the executive committee', actor: 'The executive committee', none: undefined, ask: 'Ask the executive committee to endorse it first.' },
} as const

const EVENTS: Starter = asked({
  id: 'events',
  stage: 'running',
  title: 'Holding an event',
  description: 'From an idea to the day itself: proposed, endorsed, approved, published, held, and looked back on.',
  topic: 'events',
  chapter: 'Events',
  questions: [
    {
      id: 'endorsed-by',
      kind: 'choice',
      label: 'Who says yes to an event?',
      options: options({ committee: 'An events committee, or the members', members: 'The members, at a meeting', executive: 'The executive committee' }),
      value: 'committee',
    },
    { id: 'ahead', kind: 'number', label: 'How long beforehand are people told?', unit: 'days', note: 'With 0, it can be the same day.', min: 0, max: 180, value: 14 },
    { id: 'takes', more: true, kind: 'several', label: 'What does every event take first?', options: options({ 'in-charge': 'A member who agrees to be in charge on the day', costs: 'Every cost approved' }), value: ['in-charge', 'costs'] },
    {
      id: 'look-back',
      more: true,
      kind: 'choice',
      label: 'Does somebody write down afterwards how it went?',
      options: options({ yes: 'Yes, a few lines for the next members’ meeting', no: 'No' }),
      value: 'yes',
    },
    { id: 'together', more: true, kind: 'several', label: 'What else does an event take?', options: options({ joint: 'It is a joint effort of the members', meeting: 'It is presented at a members’ meeting first' }), value: [] },
  ],
  fill(answers) {
    const together = answers.several('together')
    const endorser = ENDORSERS[answers.choice('endorsed-by') as keyof typeof ENDORSERS]
    const ahead = answers.number('ahead')
    const takes = answers.several('takes')
    const steps: Step[] = [
      { id: 'propose', actor: 'The member with the idea', action: 'writes a few lines: what, when, where, who it is for, and what it costs', policies: [] },
      { id: 'endorse', actor: endorser.actor, action: `${endorser.actor === 'The members' ? 'endorse' : 'endorses'} it, or ${endorser.actor === 'The members' ? 'say' : 'says'} what would make it work`, ...(endorser.none ? { details: endorser.none } : {}), policies: [] },
      {
        id: 'approve',
        actor: 'The member in charge',
        action: 'checks the event is ready to go ahead',
        policies: [{ policy: 'holding-an-event', otherwise: 'It does not go ahead yet. Fix what is missing, or pick a later date.' }],
      },
      { id: 'publish', actor: 'The member in charge', action: `tells every member, and puts it on the notice board${ahead > 0 ? `, at least ${days(ahead)} ahead` : ''}`, policies: [] },
      { id: 'hold', actor: 'The member in charge', action: 'is there on the day, from setting up to clearing away', policies: [] },
      ...(answers.choice('look-back') === 'yes'
        ? [{ id: 'look-back', actor: 'The member in charge', action: 'writes a few lines for the next members’ meeting: who came, what went well, and what to change', policies: [] }]
        : []),
    ]
    return {
      procedures: [
        {
          id: 'putting-on-an-event',
          title: 'Putting on an event',
          purpose: 'So events are planned, people hear about them in time, and each one teaches the group something for the next.',
          trigger: 'A member has an idea for an event',
          outcome: 'The event happened, and the group knows what to do better next time',
          steps,
        },
      ],
      policies: [
        permission(
          {
            id: 'holding-an-event',
            title: 'Holding an event',
            topic: 'events',
            purpose: 'Events are how most people first meet the group. Agreeing to it first, giving people time to hear about it, and having someone in charge on the day are what make one go well.',
            notes: 'An event open to the public may need a permit or insurance, and serving food has rules of its own. Check what applies where you are.',
            subject: 'Members',
            action: "hold an event in the group's name",
          },
          [
            ...(together.includes('joint')
              ? [
                  {
                    requirement: { id: 'joint', condition: all(holds('joint-effort')), reason: 'It is a joint effort of the members, and nobody’s own.' },
                    facts: [yesNo('joint-effort', 'it is a joint effort of the members', 'it is one member’s own')],
                    met: { 'joint-effort': true },
                    no: [{ id: 'one-members-birthday', title: 'One member’s birthday', facts: { 'joint-effort': false } }],
                  },
                ]
              : []),
            ...(together.includes('meeting')
              ? [
                  {
                    requirement: { id: 'presented', condition: all(holds('discussed-at-meeting')), reason: 'It is presented at a members’ meeting first.' },
                    facts: [yesNo('discussed-at-meeting', 'it was presented at a members’ meeting', 'it has not been')],
                    met: { 'discussed-at-meeting': true },
                    no: [{ id: 'never-presented', title: 'Never brought to a meeting', facts: { 'discussed-at-meeting': false } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'endorsed', condition: all(holds('event-endorsed')), reason: endorser.ask },
              facts: [yesNo('event-endorsed', `${endorser.by} endorsed the event`, 'nobody has endorsed the event yet')],
              met: { 'event-endorsed': true },
              no: [{ id: 'not-endorsed', title: 'A movie night nobody has endorsed yet', facts: { 'event-endorsed': false } }],
            },
            ...(ahead > 0
              ? [
                  {
                    requirement: { id: 'time', condition: all(atLeast('days-until-event', ahead)), reason: 'Leave time to tell people about it, so they can plan to come. Pick a later date.' },
                    facts: [duration('days-until-event', 'the time until the event', 'days')],
                    met: { 'days-until-event': ahead + 16 },
                    yes: [{ id: 'just-in-time', title: 'A seed swap, with just enough time to tell people', facts: { 'days-until-event': ahead } }],
                    no: [{ id: 'too-soon', title: 'A seed swap, a day too soon', facts: { 'days-until-event': ahead - 1 } }],
                  },
                ]
              : []),
            ...(takes.includes('in-charge')
              ? [
                  {
                    requirement: { id: 'in-charge', condition: all(holds('person-in-charge')), reason: 'Someone has to agree to be in charge on the day.' },
                    facts: [yesNo('person-in-charge', 'a member has agreed to be in charge on the day', 'no member has agreed to be in charge on the day')],
                    met: { 'person-in-charge': true },
                    no: [{ id: 'nobody-to-run-it', title: 'Everyone likes the idea, and nobody can run it', facts: { 'person-in-charge': false } }],
                  },
                ]
              : []),
            ...(takes.includes('costs')
              ? [
                  {
                    requirement: { id: 'costs', condition: all(holds('costs-approved')), reason: 'Get every cost approved first.' },
                    facts: [yesNo('costs-approved', 'every cost of the event has been approved', 'some cost of the event has not been approved')],
                    met: { 'costs-approved': true },
                    no: [{ id: 'band-unpaid', title: 'A band that nobody approved paying', facts: { 'costs-approved': false } }],
                  },
                ]
              : []),
          ],
          { id: 'harvest-supper', title: 'A harvest supper, with everything ready' }
        ),
      ],
    }
  },
})

const USING_THE_SPACE: Starter = asked({
  id: 'a-room-or-a-space',
  stage: 'running',
  title: 'Booking a room or a space',
  description: 'Who can use the group’s place for something of their own, how they ask, and how they leave it. Who books a place for the group’s own meetings is asked with how a meeting is held.',
  topic: 'spaces',
  chapter: 'Keys and places',
  questions: [
    { id: 'who', kind: 'choice', label: 'Who can book it?', options: options({ members: 'Members', anyone: 'Anyone, as long as a member is there' }), value: 'members' },
    { id: 'ahead', kind: 'number', label: 'How long beforehand do they ask?', unit: 'days', note: 'With 0, they can ask on the day.', min: 0, max: 180, value: 7 },
    { id: 'keeper', kind: 'text', who: true, label: 'Who keeps the calendar, and says yes?', value: 'the secretary' },
    { id: 'answer', more: true, kind: 'number', label: 'How soon do they get an answer?', unit: 'days', min: 1, max: 60, value: 3 },
  ],
  fill(answers) {
    const open = answers.choice('who') === 'anyone'
    const ahead = answers.number('ahead')
    const keeper = phrase(answers.text('keeper'))
    return {
      procedures: [
        {
          id: 'booking-the-space',
          title: 'Booking a room or a space',
          purpose: 'So the place gets used, two things are never booked at once, and it is left the way it was found.',
          trigger: 'Somebody would like to use the group’s place for something of their own',
          outcome: 'They had the place, and left it as they found it',
          steps: [
            { id: 'ask', actor: 'Whoever wants it', action: `asks ${keeper}, saying when, what for, and how many people`, policies: [] },
            {
              id: 'check',
              actor: capitalize(keeper),
              action: `checks the calendar, and answers within ${days(answers.number('answer'))}`,
              policies: [{ policy: 'using-the-space', otherwise: 'Say why, and offer another day if there is one.' }],
            },
            { id: 'use', actor: 'Whoever booked it', action: 'uses it, cleans up, and puts everything back', policies: [] },
            { id: 'tell', actor: 'Whoever booked it', action: `tells ${keeper} if anything was broken or used up`, policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'using-the-space',
            title: 'Using the space',
            topic: 'spaces',
            purpose: 'The place belongs to everyone in the group, so it is shared out fairly, and whoever uses it looks after it.',
            notes: 'Insurance may say who can use the place, and for what. Check what yours covers.',
            subject: open ? 'Somebody' : 'A member',
            action: 'book the space',
          },
          [
            {
              requirement: { id: 'free', condition: all(holds('space-free')), reason: 'Something else is booked then. Pick another time.' },
              facts: [yesNo('space-free', 'the space is free at that time', 'the space is not free at that time')],
              met: { 'space-free': true },
              no: [{ id: 'taken', title: 'The same evening as a work day', facts: { 'space-free': false } }],
            },
            ...(open
              ? [
                  {
                    requirement: { id: 'member-there', condition: all(holds('member-present')), reason: 'A member has to be there. Ask one to come, or ask the group to find one.' },
                    facts: [yesNo('member-present', 'a member will be there the whole time', 'no member will be there the whole time')],
                    met: { 'member-present': true },
                    no: [{ id: 'on-their-own', title: 'A group nobody here knows, on their own', facts: { 'member-present': false } }],
                  },
                ]
              : []),
            ...(ahead > 0
              ? [
                  {
                    requirement: { id: 'asked-ahead', condition: all(atLeast('days-ahead', ahead)), reason: 'It was asked for too late. Pick a later day.' },
                    facts: [duration('days-ahead', 'the time between asking and the day itself', 'days')],
                    met: { 'days-ahead': ahead + 7 },
                    yes: [{ id: 'just-ahead', title: 'Asked on the last day they could', facts: { 'days-ahead': ahead } }],
                    no: [{ id: 'too-late', title: 'Asked a day too late', facts: { 'days-ahead': ahead - 1 } }],
                  },
                ]
              : []),
            {
              requirement: { id: 'cleaning', condition: all(holds('will-clean-up')), reason: 'Whoever books it agrees to clean up afterwards.' },
              facts: [yesNo('will-clean-up', 'they have agreed to clean up afterwards', 'they have not agreed to clean up afterwards')],
              met: { 'will-clean-up': true },
              no: [{ id: 'no-cleaning', title: 'A birthday, and nobody will clean up', facts: { 'will-clean-up': false } }],
            },
          ],
          { id: 'birthday', title: 'A birthday lunch, two weeks away' }
        ),
      ],
    }
  },
})

export const EVENTS_STARTERS: readonly Starter[] = [EVENTS, USING_THE_SPACE]
