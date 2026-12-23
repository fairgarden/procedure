import { always, capitalize, days, options, orAlways, permission, phrase, sentence, type Part } from '../basics/write.ts'
import { idFrom } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { listOf, oneOf } from './terms.ts'
import { all, atLeast, count, duration, holds, yesNo } from './helpers.ts'

/** Looking after each other: children, accidents, how people treat each other, and saying when something is badly wrong. */

const CHECK_THE_LAW = 'The law often says what a group must do around children: checks on the adults, who may be alone with a child, and what has to be reported. Check what applies where you are.'

const CHILDREN: Starter = asked({
  id: 'children-and-safety',
  stage: 'running',
  title: 'Children and safety',
  description: 'Who looks after the children whenever some take part, and what to do when someone is hurt.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [
    { id: 'alone', kind: 'number', label: 'From what age can a child come without a parent or guardian?', unit: 'years', note: 'With 18, a parent or guardian always comes too. With 0, the group sets no age.', min: 0, max: 18, value: 12 },
    { id: 'adults', kind: 'number', label: 'How many adults look after the children, at the least?', note: 'With two, nobody is ever alone with a child. With 0, the group sets no number.', min: 0, max: 20, value: 2 },
    { id: 'permission', more: true, kind: 'choice', label: 'Does a parent or guardian say the child may take part first?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
    { id: 'reviewer', more: true, kind: 'text', who: true, label: 'After an accident, who finds out what caused it?', value: 'the president' },
    { id: 'reviewed', more: true, kind: 'number', label: 'Within how long?', unit: 'days', min: 1, max: 90, value: 7 },
    { id: 'supervised', more: true, kind: 'choice', label: 'Is a child always supervised by an adult?', options: options({ yes: 'Yes', no: 'No' }), value: 'no' },
  ],
  fill(answers) {
    const supervised = answers.choice('supervised') === 'yes'
    const age = answers.number('alone')
    const adults = answers.number('adults')
    const permitted = answers.choice('permission') === 'yes'
    return {
      procedures: [
        {
          id: 'children-at-an-activity',
          title: 'Bringing children to an activity',
          purpose: 'So children can join in, and every one of them goes home with the right adult.',
          trigger: 'An activity is planned that children might come to',
          outcome: 'Every child was looked after, and went home with a parent or guardian, or with their say-so',
          steps: [
            { id: 'say', actor: 'The member running the activity', action: age > 0 ? 'says on the notice whether children are welcome, and from what age' : 'says on the notice whether children are welcome', policies: [] },
            { id: 'sign-in', actor: 'A parent or guardian', action: 'signs the child in, with a number to reach them', policies: [] },
            {
              id: 'check',
              actor: 'The member running the activity',
              action: 'checks the child may take part',
              policies: [{ policy: 'children-at-activities', otherwise: 'The child cannot take part this time. Tell the parent or guardian why, and how it could work next time.' }],
            },
            { id: 'look-after', actor: 'The adults in charge', action: adults > 1 ? 'stay with the children, in sight of each other, and are never alone with one child' : 'stay with the children', policies: [] },
            { id: 'sign-out', actor: 'A parent or guardian', action: 'signs the child out', policies: [] },
          ],
        },
        {
          id: 'when-someone-is-hurt',
          title: 'When someone is hurt',
          purpose: 'So someone who is hurt is looked after first, the right people are told, and it does not happen again.',
          trigger: 'Someone is hurt, or nearly is, at the group or at one of its activities',
          outcome: 'They were looked after, the right people know, and whatever caused it has been put right',
          steps: [
            { id: 'help', actor: 'Whoever is there', action: 'looks after the person first, and calls for help if in any doubt', policies: [] },
            { id: 'tell', actor: 'The adult in charge', action: 'tells a parent or guardian the same day, if a child was hurt', policies: [] },
            { id: 'write', actor: 'The adult in charge', action: 'writes down what happened while it is fresh: when, where, who, and what was done', policies: [] },
            { id: 'review', actor: capitalize(phrase(answers.text('reviewer'))), action: `goes over what happened within ${days(answers.number('reviewed'))}, with whoever was there, and fixes what caused it`, policies: [] },
          ],
        },
      ],
      policies: [
        orAlways(permission(
          {
            id: 'children-at-activities',
            title: 'Children at activities',
            topic: 'safety',
            purpose: 'Children are welcome, and should be safe: always with enough adults around, and the younger ones with someone who knows them.',
            notes: CHECK_THE_LAW,
            subject: 'A child',
            action: 'take part in an activity',
          },
          [
            ...(supervised
              ? [
                  {
                    requirement: { id: 'supervised', condition: all(holds('adult-supervising')), reason: 'An adult supervises them the whole time.' },
                    facts: [yesNo('adult-supervising', 'an adult is supervising them', 'nobody is supervising them')],
                    met: { 'adult-supervising': true },
                    no: [{ id: 'on-their-own', title: 'Playing by the beds, nobody watching', facts: { 'adult-supervising': false } }],
                  },
                ]
              : []),
            ...(permitted
              ? [
                  {
                    requirement: { id: 'permission', condition: all(holds('guardian-permission')) },
                    facts: [yesNo('guardian-permission', 'a parent or guardian has said the child may take part', 'no parent or guardian has said the child may take part')],
                    met: { 'guardian-permission': true },
                    no: [{ id: 'no-form', title: 'Came along with friends, and nobody at home knows', facts: { 'guardian-permission': false } }],
                  },
                ]
              : []),
            ...(adults > 0
              ? [
                  {
                    requirement: { id: 'enough-adults', condition: all(atLeast('adults-in-charge', adults)) },
                    facts: [count('adults-in-charge', 'the number of adults looking after the children')],
                    met: { 'adults-in-charge': adults },
                    no: [{ id: 'one-too-few', title: 'One adult too few', facts: { 'adults-in-charge': adults - 1 } }],
                  },
                ]
              : []),
            ...(age > 0
              ? [
                  {
                    requirement: { id: 'age', condition: all(atLeast('child-age', age)), unless: all(holds('guardian-present')) },
                    facts: [duration('child-age', "the child's age", 'years'), yesNo('guardian-present', 'a parent or guardian of the child is there', 'no parent or guardian of the child is there')],
                    met: { 'child-age': age, 'guardian-present': false },
                    yes: [{ id: 'with-dad', title: 'A younger child who came with her dad', facts: { 'child-age': Math.max(0, Math.min(5, age - 1)), 'guardian-present': true } }],
                    no: [{ id: 'dropped-off', title: 'A child a year too young, dropped off for the afternoon', facts: { 'child-age': age - 1 } }],
                  },
                ]
              : []),
          ],
          { id: 'old-enough', title: 'A child just old enough to come alone, with a signed form' }
        )),
      ],
    }
  },
})

const EXPECTED = {
  respect: 'Treat everyone with respect, whoever they are and whatever they think.',
  'no-harm': 'No harassment, threats or violence, in person or online.',
  place: 'Look after the place, and whatever the group shares.',
  photos: 'Ask before taking or sharing a picture of somebody.',
  sober: 'Nobody works with tools, or looks after children, after drinking or taking anything that slows them down.',
  quiet: 'What somebody says in confidence stays there, unless someone could be hurt.',
} as const

const CONDUCT: Starter = asked({
  id: 'treating-each-other',
  stage: 'running',
  title: 'How we treat each other',
  description: 'A short code of conduct: what everybody can expect of everybody else, and what happens when someone does not keep to it.',
  topic: 'conduct',
  chapter: 'Getting along',
  questions: [
    {
      id: 'expected',
      kind: 'several',
      label: 'What do you ask of everyone?',
      options: options({ ...EXPECTED }),
      value: ['respect', 'no-harm', 'place'],
    },
    { id: 'own', kind: 'text', optional: true, lines: 3, label: 'Anything else?', example: 'Dogs stay on a lead.', value: '' },
    {
      id: 'breaking',
      kind: 'choice',
      label: 'What happens when someone does not?',
      options: options({
        talk: ['Someone talks with them first', 'If it goes on, it is handled as a complaint.'],
        leave: ['Whoever is in charge can ask them to leave for the day', 'And then it is handled as a complaint.'],
      }),
      value: 'talk',
    },
  ],
  fill(answers) {
    const own = answers.text('own').split('\n').map((each) => each.trim()).filter(Boolean).map(sentence)
    const asks = answers.several('expected').map((value) => ({ id: value, label: EXPECTED[value as keyof typeof EXPECTED] as string }))
    for (const label of own) asks.push({ id: idFrom(label.slice(0, 40), asks.map(({ id }) => id), 'asked'), label })
    if (asks.length === 0) asks.push({ id: 'kindness', label: 'Treat others the way you would like to be treated.' })
    return {
      procedures: [],
      policies: [
        {
          id: 'how-we-treat-each-other',
          title: 'How we treat each other',
          topic: 'conduct',
          kind: 'statement',
          purpose: 'People stay where they feel welcome and safe. Saying what is expected beforehand is kinder than explaining it to somebody afterwards.',
          text: 'This is for everyone who takes part: members, volunteers and visitors. {expected}\n\n{breaking}',
          terms: [
            listOf('expected', 'What is asked of everyone', asks),
            oneOf('breaking', 'What happens when somebody does not keep to it', answers.choice('breaking') as 'talk' | 'leave', {
              talk: 'When someone does not keep to this, somebody talks with them first. If it goes on, or it was serious, it is handled as a complaint.',
              leave: 'When someone does not keep to this, whoever is in charge can ask them to leave for the day. After that it is handled as a complaint.',
            }),
          ],
        },
      ],
    }
  },
})

const SERIOUS: Starter = asked({
  id: 'something-serious',
  stage: 'running',
  title: 'Reporting something serious',
  description: 'For when somebody thinks that money is missing, the law is being broken, or someone is in danger: who to tell, and that nobody is punished for it.',
  topic: 'conduct',
  chapter: 'Getting along',
  questions: [
    { id: 'first', kind: 'text', who: true, label: 'Who do they tell?', value: 'the president' },
    { id: 'other', kind: 'text', label: 'And if it is about that person?', value: 'any other officer' },
    { id: 'within', kind: 'number', label: 'How soon does somebody look into it?', unit: 'days', min: 1, max: 60, value: 7 },
    {
      id: 'unnamed',
      more: true,
      kind: 'choice',
      label: 'Can they do it without giving their name?',
      options: options({ yes: 'Yes, in a letter or a message', no: 'No, but their name is kept to as few people as possible' }),
      value: 'yes',
    },
  ],
  fill(answers) {
    const [first, other] = [phrase(answers.text('first')), phrase(answers.text('other'))]
    return {
      procedures: [
        {
          id: 'reporting-something-serious',
          title: 'Reporting something serious',
          purpose: 'So somebody who sees something badly wrong knows who to tell, and that it will be looked into.',
          trigger: 'Somebody thinks that money is missing, the law is being broken, or someone is in danger',
          outcome: 'It was looked into, whatever was wrong is being put right, and whoever spoke up was told',
          steps: [
            { id: 'urgent', actor: 'Whoever sees it', action: 'calls for help first, if someone is in danger now', policies: [] },
            {
              id: 'tell',
              actor: 'Whoever sees it',
              action: `tells ${first} what they saw; or ${other}, if it is about that person`,
              ...(answers.choice('unnamed') === 'yes' ? { details: 'It can be in a letter or a message with no name on it.' } : { details: 'Their name is kept to as few people as possible.' }),
              policies: [],
            },
            { id: 'look', actor: 'Whoever was told', action: `looks into it within ${days(answers.number('within'))}, with somebody who has no part in it`, policies: [{ policy: 'speaking-up', otherwise: 'Somebody who made it up knowingly is handled as a complaint.' }] },
            { id: 'act', actor: 'The executive committee', action: 'decides what has to happen, without anybody it is about, and tells the authorities where the law says so', policies: [] },
            { id: 'answer', actor: 'Whoever was told', action: 'tells the person who spoke up what was done, as far as they can', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          {
            id: 'speaking-up',
            title: 'Nobody is punished for speaking up',
            topic: 'conduct',
            purpose: 'People only say that something is wrong where it is safe to.',
            notes:
              'Nobody loses their membership, their position or their place here, or is treated worse, for it, even if it turns out that they were mistaken. Treating somebody badly for it is itself something to report.\n\nThe law may protect somebody who speaks up, and say what has to be reported and to whom. Check what applies where you are.',
            subject: 'Somebody who says that something is wrong',
            verb: 'is',
            action: 'protected from being punished for it',
          },
          [
            {
              requirement: { id: 'good-faith', condition: all(holds('in-good-faith')), reason: 'They knew that it was not true. That is handled as a complaint.' },
              facts: [yesNo('in-good-faith', 'they believed that it was true', 'they knew that it was not true')],
              met: { 'in-good-faith': true },
              no: [{ id: 'made-up', title: 'Made it up to get back at somebody', facts: { 'in-good-faith': false } }],
            },
          ],
          { id: 'mistaken', title: 'Thought that money was missing, and it was not' }
        ),
      ],
    }
  },
})

const VOLUNTEERS: Starter = asked({
  id: 'new-volunteers',
  stage: 'running',
  title: 'Welcoming a volunteer',
  description: 'What happens between somebody offering to help and them helping: who meets them, what they are asked for, and who looks after them on the first day.',
  topic: 'volunteers',
  chapter: 'Volunteers',
  questions: [
    { id: 'age', kind: 'number', label: 'From what age can someone volunteer on their own?', unit: 'years', note: 'Someone younger comes with a parent or guardian. With 0, anyone can come alone.', min: 0, max: 21, value: 16 },
    {
      id: 'before',
      kind: 'several',
      label: 'What is needed before they start?',
      options: options({ contact: 'Someone to call in an emergency', form: 'A signed form', check: 'A background check, for work with children or money' }),
      value: ['contact'],
    },
    { id: 'greeter', kind: 'text', who: true, label: 'Who answers them, and shows them around?', value: 'the volunteer coordinator' },
    { id: 'within', more: true, kind: 'number', label: 'How soon do they hear back?', unit: 'days', min: 1, max: 60, value: 7 },
  ],
  fill(answers) {
    const age = answers.number('age')
    const before = answers.several('before')
    const greeter = phrase(answers.text('greeter'))
    const parts: Part[] = [
      ...(age > 0
        ? [
            {
              requirement: { id: 'old-enough', condition: all(atLeast('volunteer-age', age)), unless: all(holds('guardian-comes')), reason: 'Come along with a parent or guardian.' },
              facts: [duration('volunteer-age', "the volunteer's age", 'years'), yesNo('guardian-comes', 'a parent or guardian comes with them', 'no parent or guardian comes with them')],
              met: { 'volunteer-age': age + 14, 'guardian-comes': false },
              yes: [
                { id: 'just-old-enough', title: 'Just old enough to come alone', facts: { 'volunteer-age': age } },
                { id: 'with-her-mother', title: 'A year too young, and comes with her mother', facts: { 'volunteer-age': age - 1, 'guardian-comes': true } },
              ],
              no: [{ id: 'too-young', title: 'A year too young, and on their own', facts: { 'volunteer-age': age - 1 } }],
            },
          ]
        : []),
      ...(before.includes('contact')
        ? [
            {
              requirement: { id: 'contact', condition: all(holds('emergency-contact')), reason: 'Tell us who to call in an emergency.' },
              facts: [yesNo('emergency-contact', 'the volunteer has said who to call in an emergency', 'the volunteer has not said who to call in an emergency')],
              met: { 'emergency-contact': true },
              no: [{ id: 'no-contact', title: 'Nobody to call, if something happens', facts: { 'emergency-contact': false } }],
            },
          ]
        : []),
      ...(before.includes('form')
        ? [
            {
              requirement: { id: 'form', condition: all(holds('form-signed')), reason: 'Sign the volunteer form first.' },
              facts: [yesNo('form-signed', 'the volunteer has signed the form', 'the volunteer has not signed the form')],
              met: { 'form-signed': true },
              no: [{ id: 'form-at-home', title: 'Left the form at home', facts: { 'form-signed': false } }],
            },
          ]
        : []),
      ...(before.includes('check')
        ? [
            {
              requirement: { id: 'checked', condition: all(holds('check-done')), unless: all({ fact: 'sensitive-work', is: false }), reason: 'Work with children or money waits until the background check is back. There is plenty to do until then.' },
              facts: [
                yesNo('sensitive-work', 'the work is with children or money', 'the work is not with children or money'),
                yesNo('check-done', 'their background check has come back, with nothing to worry about', 'their background check has not come back'),
              ],
              met: { 'sensitive-work': true, 'check-done': true },
              yes: [{ id: 'weeding', title: 'Weeding, while the check is still out', facts: { 'sensitive-work': false, 'check-done': false } }],
              no: [{ id: 'too-soon', title: 'Minding the children, while the check is still out', facts: { 'check-done': false } }],
            },
          ]
        : []),
    ]
    const described = {
      id: 'starting-to-volunteer',
      title: 'Starting to volunteer',
      topic: 'volunteers' as const,
      purpose: 'Helping should be easy to start, and safe for everybody.',
      notes: 'The law may say what a volunteer can do, at what age, and who has to be checked first. Check what applies where you are.',
    }
    return {
      procedures: [
        {
          id: 'welcoming-a-volunteer',
          title: 'Welcoming a volunteer',
          purpose: 'So somebody who offers to help is answered, knows what to do, and wants to come back.',
          trigger: 'Somebody offers to help',
          outcome: 'They have had a good first day, and know when they are coming next',
          steps: [
            { id: 'answer', actor: capitalize(greeter), action: `answers within ${days(answers.number('within'))}, and asks what they would like to do and when they can come`, policies: [] },
            {
              id: 'ready',
              actor: capitalize(greeter),
              action: 'makes sure that they can start',
              policies: [{ policy: 'starting-to-volunteer', otherwise: 'Tell them what is missing, and help them with it.' }],
            },
            { id: 'first-day', actor: capitalize(greeter), action: 'shows them around, introduces them, and gives them something to do with somebody who knows it', policies: [] },
            { id: 'after', actor: capitalize(greeter), action: 'asks how it went, and when they would like to come again', policies: [] },
          ],
        },
      ],
      policies: [
        parts.length === 0
          ? always({ ...described, subject: 'Anyone who wants to help', action: 'start volunteering' })
          : permission({ ...described, subject: 'Somebody', action: 'start volunteering' }, parts, { id: 'all-ready', title: 'Somebody who has done everything asked' }),
      ],
    }
  },
})

export const SAFETY_STARTERS: readonly Starter[] = [CHILDREN, VOLUNTEERS, CONDUCT, SERIOUS]
