import { always, capitalize, clause, days, options, permission, phrase, sentence, type Part } from './basics/write.ts'
import { IN_GOOD_STANDING } from './library/facts.ts'
import { all, atLeast, duration, holds, yesNo } from './library/helpers.ts'
import { heldAgain, questionsAbout, sessionOf } from './library/our-programs.ts'
import { oneOf } from './library/terms.ts'
import { idFrom, type Handbook, type Id, type Policy, type Step } from './model.ts'
import type { Answers, Question } from './questions.ts'
import { put, type Written } from './starters.ts'

/**
 * For what nobody has an example of. Most of what a group writes down has one
 * of a few shapes: somebody asks for something and somebody says yes, a job
 * that is done again and again, or a rule to keep to. Each of these is filled
 * in like a form, as often as it is wanted, and writes an ordinary procedure
 * or policy with it.
 */
export interface Blank {
  id: Id
  title: string
  description: string
  chapter: string
  questions: readonly Question[]
  fill(answers: Answers, handbook: Pick<Handbook, 'policies' | 'procedures'>): Written
}

const REQUEST: Blank = {
  id: 'request',
  title: 'Somebody asks for something',
  description: 'Who can have it or do it, what has to be true first, and who says yes: using the kitchen, taking a day off, starting a project.',
  chapter: 'Asking for something',
  questions: [
    { id: 'want', kind: 'text', needed: true, label: 'What do they want to do?', note: 'It goes after “may”: A member may use the kitchen.', example: 'use the kitchen', value: '' },
    { id: 'who', kind: 'choice', label: 'Who can ask?', options: options({ standing: 'Members in good standing', member: 'Any member', anyone: 'Anyone' }), value: 'member' },
    {
      id: 'first',
      kind: 'rows',
      label: 'What has to be true first?',
      note: 'One thing on each line, such as “they have been shown how to use the oven”. Leave it empty if there is nothing.',
      columns: [{ id: 'what', label: 'It has to be true that' }],
      value: [],
      most: 8,
    },
    { id: 'decides', kind: 'choice', label: 'Does somebody have to say yes?', options: options({ yes: 'Yes', no: 'No: whoever has done all that may go ahead' }), value: 'yes' },
    { id: 'decider', kind: 'text', who: true, label: 'Who?', when: { question: 'decides', is: ['yes'] }, value: 'the executive committee' },
    { id: 'ahead', more: true, kind: 'number', label: 'How long beforehand do they ask?', unit: 'days', note: 'With 0, it does not matter.', min: 0, max: 365, value: 0 },
    { id: 'within', more: true, kind: 'number', label: 'How soon do they get an answer?', unit: 'days', min: 1, max: 90, value: 7 },
  ],
  fill(answers, { policies, procedures }) {
    const want = clause(answers.text('want'))
    const who = answers.choice('who')
    const decider = answers.choice('decides') === 'yes' ? phrase(answers.text('decider')) : undefined
    const ahead = answers.number('ahead')
    const subject = who === 'anyone' ? 'Somebody' : 'A member'
    const taken = [IN_GOOD_STANDING.id, 'asked-ahead', 'was-agreed']
    const parts: Part[] = [
      ...(who === 'standing'
        ? [
            {
              requirement: { id: 'good-standing', condition: all(holds(IN_GOOD_STANDING.id)) },
              facts: [IN_GOOD_STANDING],
              met: { [IN_GOOD_STANDING.id]: true },
              no: [{ id: 'lapsed', title: 'Not in good standing this year', facts: { [IN_GOOD_STANDING.id]: false } }],
            },
          ]
        : []),
      ...answers.rows('first').map(({ what }, index): Part => {
        const so = clause(what).slice(0, 170)
        const fact = idFrom(so.slice(0, 40), taken, 'thing')
        taken.push(fact)
        return {
          requirement: { id: `first-${index + 1}`, condition: all(holds(fact)) },
          facts: [yesNo(fact, so, `it is not so that ${so}`)],
          met: { [fact]: true },
          no: [{ id: `without-${index + 1}`, title: `Everything but this: ${so}`.slice(0, 200), facts: { [fact]: false } }],
        }
      }),
      ...(ahead > 0
        ? [
            {
              requirement: { id: 'in-time', condition: all(atLeast('asked-ahead', ahead)) },
              facts: [duration('asked-ahead', 'the time between asking and the day itself', 'days')],
              met: { 'asked-ahead': ahead + 7 },
              yes: [{ id: 'just-in-time', title: 'Asked on the last day they could', facts: { 'asked-ahead': ahead } }],
              no: [{ id: 'too-late', title: 'Asked a day too late', facts: { 'asked-ahead': ahead - 1 } }],
            },
          ]
        : []),
      ...(decider
        ? [
            {
              requirement: { id: 'agreed', condition: all(holds('was-agreed')), reason: `${capitalize(decider)} did not say yes.`.slice(0, 400) },
              facts: [yesNo('was-agreed', `${decider} said yes`.slice(0, 200), `${decider} did not say yes`.slice(0, 200))],
              met: { 'was-agreed': true },
              no: [{ id: 'turned-down', title: 'Asked, and was turned down', facts: { 'was-agreed': false } }],
            },
          ]
        : []),
    ]
    const title = `Who may ${want}`.slice(0, 200)
    const id = idFrom(title, Object.keys(policies), 'request')
    const policy: Policy =
      parts.length === 0
        ? always({ id, title, topic: 'other', notes: 'Nobody has to be asked first.', subject: who === 'anyone' ? 'Anyone' : 'Any member', action: want })
        : permission({ id, title, topic: 'other', subject, action: want }, parts, { id: 'all-there', title: 'Somebody who has everything it takes' })
    const otherwise = 'Tell them why, and what would change it.'
    const asking = `Asking to ${want}`.slice(0, 200)
    const steps: Step[] = decider
      ? [
          { id: 'ask', actor: 'Whoever wants to', action: `asks ${decider}${ahead > 0 ? `, at least ${days(ahead)} beforehand` : ''}`.slice(0, 400), policies: [] },
          {
            id: 'answer',
            actor: capitalize(decider),
            action: `says yes or no within ${days(answers.number('within'))}`,
            policies: [policy.kind === 'permission' ? { policy: id, otherwise } : { policy: id }],
          },
        ]
      : [{ id: 'check', actor: 'Whoever wants to', action: 'makes sure that they may, and goes ahead', policies: [policy.kind === 'permission' ? { policy: id, otherwise: 'They do not go ahead until it is so.' } : { policy: id }] }]
    return {
      procedures: [{ id: idFrom(asking, Object.keys(procedures), 'asking'), title: asking, trigger: `${subject} wants to ${want}`.slice(0, 400), outcome: 'They know whether they may, and why', steps }],
      policies: [policy],
    }
  },
}

const JOB: Blank = {
  id: 'job',
  title: 'A job that gets done again and again',
  description: 'What somebody does, step by step: opening up, watering, sending the newsletter, closing the till.',
  chapter: 'Jobs',
  questions: [
    { id: 'name', kind: 'text', needed: true, label: 'What is the job?', example: 'Opening up', value: '' },
    { id: 'when', kind: 'text', optional: true, label: 'When is it done?', example: 'Every Saturday at nine', value: '' },
    { id: 'who', kind: 'text', who: true, label: 'Who does it?', value: 'whoever is on duty' },
    {
      id: 'steps',
      kind: 'rows',
      label: 'What do they do, in order?',
      note: 'Think of the last time. Say who only where it is somebody else. A line left empty is left out.',
      columns: [
        { id: 'what', label: 'What happens' },
        { id: 'who', label: 'Who, if it is somebody else', who: true },
      ],
      value: [],
      most: 20,
    },
    { id: 'wrong', kind: 'text', optional: true, lines: 2, label: 'What do they do if something goes wrong?', example: 'Call the president, and lock the gate', value: '' },
  ],
  fill(answers, { procedures }) {
    const title = capitalize(answers.text('name'))
    const who = capitalize(phrase(answers.text('who')))
    const wrong = answers.text('wrong')
    const written = answers.rows('steps')
    return {
      procedures: [
        {
          id: idFrom(title, Object.keys(procedures), 'job'),
          title,
          ...(answers.text('when') ? { trigger: capitalize(answers.text('when')) } : {}),
          steps: [
            ...(written.length > 0 ? written : [{ what: 'does it' }]).map((step, index) => ({
              id: `step-${index + 1}`,
              actor: (step.who ? capitalize(phrase(step.who)) : who).slice(0, 200),
              action: clause(step.what),
              policies: [],
            })),
            ...(wrong ? [{ id: 'wrong', actor: 'Whoever notices that something is wrong', action: clause(wrong).replace(/\s*\n\s*/g, ' ').slice(0, 400), policies: [] }] : []),
          ],
        },
      ],
      policies: [],
    }
  },
}

const RULE: Blank = {
  id: 'rule',
  title: 'A rule that everyone keeps to',
  description: 'In your own words: quiet hours, dogs, parking, who closes the gate.',
  chapter: 'House rules',
  questions: [
    { id: 'name', kind: 'text', needed: true, label: 'What is it about?', example: 'Dogs', value: '' },
    { id: 'text', kind: 'text', needed: true, lines: 4, label: 'What is the rule?', example: 'Dogs are welcome on a lead, and not in the vegetable beds.', value: '' },
    { id: 'why', kind: 'text', optional: true, lines: 2, label: 'Why is there one?', example: 'So that everybody can enjoy the place.', value: '' },
    {
      id: 'breaking',
      kind: 'choice',
      label: 'What happens when someone does not keep to it?',
      options: options({ unsaid: 'It does not say', talk: 'Someone talks with them first, and then it is handled as a complaint' }),
      value: 'unsaid',
    },
  ],
  fill(answers, { policies }) {
    const title = capitalize(answers.text('name'))
    return {
      procedures: [],
      policies: [
        {
          id: idFrom(title, Object.keys(policies), 'rule'),
          title,
          topic: 'conduct',
          kind: 'statement',
          ...(answers.text('why') ? { purpose: sentence(answers.text('why')).slice(0, 2000) } : {}),
          text: `${sentence(answers.text('text'))}\n\n{breaking}`,
          terms: [
            oneOf('breaking', 'What happens when somebody does not keep to it', answers.choice('breaking') as 'unsaid' | 'talk', {
              unsaid: '',
              talk: 'Someone who does not keep to it is talked with first. If it goes on, it is handled as a complaint.',
            }),
          ],
        },
      ],
    }
  },
}

/** What a single one is called where nobody says: every program has sessions. */
const A_SESSION = 'a session'

/** As much of a program's own id as goes into the ids of what it writes: short enough to be a part of each. */
export const PROGRAM_ID_LENGTH = 44

export const OWN_PROGRAM: Blank = {
  id: 'program',
  title: 'A program of your own',
  description: 'Something you put on for people, again and again: a class, a film night, a repair café. What it is, who can come, who may help, and how one is held.',
  chapter: 'Programs',
  questions: [
    { id: 'name', kind: 'text', needed: true, label: 'What is it called?', example: 'Repair Café', value: '', most: 100 },
    { id: 'one', kind: 'text', label: 'What is one of them called?', example: 'a repair evening', value: A_SESSION, most: 100 },
    ...questionsAbout({ about: '', suits: ['Programs Committee', 'Events Committee'], often: 'month', season: 'all' }),
  ],
  fill(answers, { policies, procedures }) {
    const title = capitalize(answers.text('name'))
    const one = phrase(answers.text('one'))
    const taken = new Set([...Object.keys(policies), ...Object.keys(procedures)])
    // Every id it has comes from this one, so none of them is anybody else's. It is short enough to be a part of each.
    const base = idFrom(idFrom(title, [], 'our-own').slice(0, PROGRAM_ID_LENGTH))
    let id = base
    for (let n = 2; [`coming-to-${id}`, `leading-${id}`, `holding-${id}`].some((each) => taken.has(each)); n++) id = `${base}-${n}`
    return heldAgain({ id, title, one: one === A_SESSION ? sessionOf(title) : one }, answers)
  },
}

export const BLANKS: readonly Blank[] = [REQUEST, JOB, RULE, OWN_PROGRAM]

/** Changes `handbook`: write what one is filled in with. Answers what it wrote. */
export const writeBlank = (handbook: Handbook, blank: Blank, answers: Answers): Written => {
  const written = blank.fill(answers, handbook)
  put(handbook, blank, written, [])
  return written
}

/** Fill one in. Answers where what it wrote is, under `drafts/…`. */
export const addBlank = (handbook: Handbook, blank: Blank, answers: Answers): string => {
  const written = writeBlank(handbook, blank, answers)
  return written.procedures[0] ? `procedures/${written.procedures[0].id}` : `policies/${written.policies[0].id}`
}
