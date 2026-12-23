import { capitalize, MONTHS, options, permission, phrase, years } from '../basics/write.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, among, answer, choice, holds, yesNo } from './helpers.ts'

/** What a group writes down and keeps, and who speaks for it. */

const RECORDS: Starter = asked({
  id: 'records',
  stage: 'running',
  title: 'Keeping records',
  description: 'How long each kind of record is kept, and clearing out the rest once a year, as a decision the members make.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'accounts', kind: 'number', label: 'How long are accounts, receipts and accident reports kept?', unit: 'years', note: 'The law often has a say in this one. Many groups keep them for seven.', min: 1, max: 50, value: 7 },
    { id: 'leavers', kind: 'number', label: 'How long after someone leaves are their details kept?', unit: 'years', min: 1, max: 20, value: 1 },
    { id: 'messages', more: true, kind: 'number', label: 'How long are everyday messages and notes kept?', unit: 'years', min: 1, max: 20, value: 1 },
    { id: 'month', more: true, kind: 'choice', label: 'In which month are old records cleared out?', options: MONTHS.map((month) => ({ value: month.toLowerCase(), label: month })), value: 'december' },
    { id: 'keeper', more: true, kind: 'text', who: true, label: 'Who keeps the records?', value: 'the secretary' },
  ],
  fill(answers) {
    const keeper = capitalize(phrase(answers.text('keeper')))
    const month = MONTHS.find((name) => name.toLowerCase() === answers.choice('month'))!
    return {
      procedures: [
        {
          id: 'clearing-out-old-records',
          title: 'Clearing out old records',
          purpose: 'So the group keeps what it needs, lets go of what it should not hold on to, and decides which is which together.',
          trigger: `Once a year, in ${month}`,
          outcome: 'Old records are deleted as the members decided, and the minutes say what went',
          steps: [
            { id: 'list', actor: keeper, action: 'lists the records that have been kept as long as they need to be', policies: [{ policy: 'keeping-records' }] },
            { id: 'bring', actor: keeper, action: 'brings the list to the next members’ meeting', policies: [] },
            { id: 'decide', actor: 'The members', action: 'decide what to delete, what to keep longer, and what to give to a local archive', policies: [] },
            { id: 'delete', actor: keeper, action: 'deletes what was decided, and notes in the minutes what went', policies: [] },
          ],
        },
      ],
      policies: [
        {
          id: 'keeping-records',
          title: 'How long records are kept',
          topic: 'records',
          kind: 'choice',
          purpose: 'Keeping everything forever is a risk, and so is losing what the group needs. Each kind of record is kept as long as it is useful, or as the law asks, and deleting one is a decision, not a chore.',
          notes: 'The law often says how long accounts and reports of injuries must be kept, and how long personal details may be. Check what applies where you are.',
          lead: 'A record is kept for',
          outcomes: [
            { id: 'always', label: 'as long as the group exists' },
            { id: 'long-enough', label: years(answers.number('accounts')) },
            { id: 'after-leaving', label: `${years(answers.number('leavers'))} after the person leaves` },
            { id: 'a-while', label: `${years(answers.number('messages'))}, and no longer` },
          ],
          cases: [
            { id: 'meeting-minutes', condition: all(among('record-kind', 'minutes')), outcome: 'always' },
            { id: 'money-and-injuries', condition: all(among('record-kind', 'accounts', 'injuries')), outcome: 'long-enough' },
            { id: 'personal-details', condition: all(among('record-kind', 'member-entry')), outcome: 'after-leaving' },
          ],
          otherwise: 'a-while',
          facts: [
            choice('record-kind', 'the kind of record', {
              minutes: 'the minutes of a meeting',
              accounts: 'accounts and receipts',
              injuries: 'a report of someone being hurt',
              'member-entry': "a member's entry in the list of members",
              messages: 'everyday messages and notes',
            }),
          ],
          examples: [
            answer('march-minutes', 'The minutes of the March meeting', 'always', { 'record-kind': 'minutes' }),
            answer('last-years-receipts', "Last year's receipts", 'long-enough', { 'record-kind': 'accounts' }),
            answer('ladder-fall', 'A report of a fall from a ladder', 'long-enough', { 'record-kind': 'injuries' }),
            answer('moved-away', 'The entry of a member who moved away in June', 'after-leaving', { 'record-kind': 'member-entry' }),
            answer('snack-rota', 'Messages about who brings snacks', 'a-while', { 'record-kind': 'messages' }),
          ],
        },
      ],
    }
  },
})

const SPEAKING: Starter = asked({
  id: 'speaking-out',
  stage: 'running',
  title: 'Speaking for the group',
  description: 'Who speaks for the group in public, and what to do when a reporter or an official asks for a comment.',
  topic: 'communications',
  chapter: 'Speaking for the group',
  questions: [
    {
      id: 'speaker',
      kind: 'choice',
      label: 'Who can speak for the group?',
      options: options({ asked: 'Only someone the members or the executive committee asked to', officers: 'Any officer, or someone they ask to' }),
      value: 'asked',
    },
    {
      id: 'agreed',
      kind: 'choice',
      label: 'Can they say something the group has not decided yet?',
      options: options({ no: ['No: only plain facts, such as opening hours', 'They say that the group has not decided, and will get back to them.'], yes: 'Yes, if they think the group would agree' }),
      value: 'no',
    },
    { id: 'finds', more: true, kind: 'text', who: true, label: 'Who finds somebody to answer?', value: 'the president' },
  ],
  fill(answers) {
    const officers = answers.choice('speaker') === 'officers'
    const careful = answers.choice('agreed') === 'no'
    return {
      procedures: [
        {
          id: 'when-asked-for-a-comment',
          title: 'When a reporter or an official asks for a comment',
          purpose: 'So whoever asks gets an answer the group stands behind, and the members know what was said.',
          trigger: 'Someone from the press, the council or another group asks what the group thinks',
          outcome: 'They have an answer, and the members know what it was',
          steps: [
            { id: 'take-details', actor: 'Whoever is asked', action: 'takes their name and how to reach them, and says someone will get back to them', policies: [] },
            {
              id: 'find',
              actor: capitalize(phrase(answers.text('finds'))),
              action: 'finds somebody who can speak for the group on this',
              policies: [{ policy: 'speaking-for-the-group', otherwise: 'Say the group has not decided yet, and that it will be in touch.' }],
            },
            { id: 'answer', actor: 'The member speaking for the group', action: careful ? 'answers, keeping to what the group has agreed' : 'answers', policies: [] },
            { id: 'report', actor: 'The member speaking for the group', action: 'tells the next members’ meeting what was asked and what they said', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'speaking-for-the-group',
            title: 'Speaking for the group',
            topic: 'communications',
            purpose: 'What one member says in public can be taken as what the group thinks. So only some speak for it. Anyone can still share plain facts, and their own views as their own.',
            subject: 'A member',
            action: 'speak for the group in public',
          },
          [
            {
              requirement: { id: 'asked', condition: all(holds('asked-to-speak')), reason: 'Speak for yourself, and say that you are; or ask to be the one who speaks for the group.' },
              facts: [
                officers
                  ? yesNo('asked-to-speak', 'the member is an officer, or an officer asked them to speak for the group on this', 'the member is not an officer, and no officer asked them to speak for the group on this')
                  : yesNo('asked-to-speak', 'the members or the executive committee asked the member to speak for the group on this', 'nobody asked the member to speak for the group on this'),
              ],
              met: { 'asked-to-speak': true },
              no: [{ id: 'not-asked', title: 'Speaks up for the group at the council without being asked to', facts: { 'asked-to-speak': false } }],
            },
            ...(careful
              ? [
                  {
                    requirement: {
                      id: 'agreed',
                      condition: all(holds('group-agreed-view')),
                      unless: all(holds('only-facts')),
                      reason: 'The group has not decided what it thinks about this yet. Say so, and that someone will get back to them.',
                    },
                    facts: [
                      yesNo('group-agreed-view', 'the group has agreed what it thinks about this', 'the group has not agreed what it thinks about this'),
                      yesNo('only-facts', 'the member only shares plain facts, like opening hours', 'the member says more than plain facts'),
                    ],
                    met: { 'group-agreed-view': true, 'only-facts': false },
                    yes: [{ id: 'opening-hours', title: 'Tells a reporter the opening hours', facts: { 'group-agreed-view': false, 'only-facts': true } }],
                    no: [{ id: 'not-decided', title: 'The group has not made up its mind', facts: { 'group-agreed-view': false } }],
                  },
                ]
              : []),
          ],
          { id: 'council-lease', title: 'Asked by the members to speak to the council about the lease' }
        ),
      ],
    }
  },
})

export const RECORDS_STARTERS: readonly Starter[] = [RECORDS, SPEAKING]
