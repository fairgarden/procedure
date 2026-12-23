import { capitalize, days, options, permission, phrase, sentence, type Part } from '../basics/write.ts'
import type { Id, Policy, Procedure, Schedule } from '../model.ts'
import type { Answers, Question } from '../questions.ts'
import type { Starter, Written } from '../starters.ts'
import { asked } from './asked.ts'
import { IN_GOOD_STANDING, TIME_SINCE_JOINED } from './facts.ts'
import { all, count, holds } from './helpers.ts'
import { enoughOf, must, noMoreThan, procedure, step } from './rule.ts'
import { SEASONS } from './shared.ts'
import { days as daysOf, numberOf, oneOf, routine, sum } from './terms.ts'

/**
 * What a group puts on for people: live music, crafts, workdays, workshops,
 * and somebody to ask for whoever is new. Each is a program: a chapter of its
 * own, which the committee that runs it looks after, with what it is, who may
 * lead or help, and how one is held. See `programs.ts`.
 *
 * Most are held again and again, and are asked about the same way, as is one
 * that a group makes up for itself.
 */

/** What a program held again and again starts from, before anybody has answered anything. */
export interface Held {
  id: Id
  /** The chapter it is: "Live Music". */
  title: string
  /** What it is, for whoever is thinking of coming. */
  about: string
  /** One of them, as it goes in a sentence: "a concert". */
  one: string
  /** Whose work it most often is, likeliest first. */
  suits: readonly string[]
  often: Often
  season: Season
}

export const HOW_OFTEN = { week: 'Every week', 'two-weeks': 'Every two weeks', month: 'Every month', quarter: 'Every three months', year: 'Once a year', planned: 'Whenever one is planned' } as const
export type Often = keyof typeof HOW_OFTEN
const EVERY: Readonly<Record<Exclude<Often, 'planned'>, Schedule>> = { week: { every: 1, unit: 'week' }, 'two-weeks': { every: 2, unit: 'week' }, month: { every: 1, unit: 'month' }, quarter: { every: 3, unit: 'month' }, year: { every: 1, unit: 'year' } }

type Season = keyof typeof SEASONS

/** Whoever leads, where no committee does: said in the group's own words as it is written. */
const LEAD = 'the executive committee'

const aboutIt = (about: string): Question => ({ id: 'about', kind: 'text', lines: 3, ...(about ? {} : { needed: true as const }), label: 'What is it, for somebody who has never heard of it?', example: 'Free concerts, by musicians from the neighborhood.', value: about, most: 1000 })
const keptBy = (suits: readonly string[]): Question => ({ id: 'keeper', kind: 'text', who: true, suits, label: 'Who runs it?', note: 'A committee plans it, and approves every change to what is written about it.', value: LEAD })

export const questionsAbout = ({ about, suits, often, season }: Pick<Held, 'about' | 'suits' | 'often' | 'season'>): readonly Question[] => [
  aboutIt(about),
  keptBy(suits),
  { id: 'often', kind: 'choice', label: 'How often is there one?', options: options(HOW_OFTEN), value: often },
  { id: 'season', kind: 'choice', label: 'In which months?', when: { question: 'often', is: ['week', 'two-weeks', 'month'] }, options: options({ all: 'All year', summer: 'From May to October', longer: 'From April to November' }), value: season },
  { id: 'open', kind: 'choice', label: 'Who is it for?', options: options({ anyone: 'Anyone who wants to come', guests: 'Members, and anyone they bring', members: 'Members only' }), value: 'anyone' },
  { id: 'helpers', kind: 'choice', label: 'Who can lead one, or help at it?', options: options({ anyone: 'Anyone who is asked, member or not', members: 'Members only' }), value: 'anyone' },
  { id: 'member-there', kind: 'choice', more: true, when: { question: 'helpers', is: ['anyone'] }, label: 'Is a member there the whole time, when somebody else leads it?', options: options({ yes: 'Yes', no: 'No' }), value: 'yes' },
  { id: 'told', kind: 'number', more: true, label: 'How long beforehand are people told of one?', unit: 'days', min: 1, max: 180, value: 14 },
  { id: 'fee', kind: 'number', money: true, more: true, label: 'What does it cost to come?', note: 'With 0, it is free.', min: 0, max: 1000, value: 0 },
]

/** What a single one is called, of a program that does not say. */
export const sessionOf = (title: string): string => `a session of ${title}`

/** A program written from the answers to those. `one` is what a single one is called: what is written says that rather than what the program is called, which can change. */
export const heldAgain = ({ id, title, one }: Pick<Held, 'id' | 'title' | 'one'>, answers: Answers): Written => {
  const keeper = phrase(answers.text('keeper'))
  const often = answers.choice('often') as Often
  const months = ['week', 'two-weeks', 'month'].includes(often) ? SEASONS[answers.choice('season') as Season] : undefined
  const schedule = often === 'planned' ? undefined : { ...EVERY[often], ...(months ? { months: [...months] } : {}) }
  const fee = answers.number('fee')
  const told = answers.number('told')
  const members = answers.choice('helpers') === 'members'
  const [when, leading, holding, held]: Id[] = [`coming-to-${id}`, `leading-${id}`, `holding-${id}`, `${id}-held`]
  const parts: Part[] = [
    must('asked', ['asked-to', `${keeper} asked them to, or said yes to them`, `${keeper} did not say yes to them`], `${capitalize(keeper)} says who leads and who helps.`, ['nobody-asked', 'Turned up to help, and nobody had asked them']),
    ...(members ? [must('member', ['is-member', 'they are a member', 'they are not a member'], 'Only members lead it or help at it.', ['not-a-member', 'A friend who is no member'])] : []),
    must('rules', ['knows-the-rules', 'they have gone over the rules of the place with somebody', 'nobody has gone over the rules of the place with them'], 'Whoever leads or helps knows the rules first.', ['no-rules', 'Nobody has gone over the rules with them']),
    ...(!members && answers.choice('member-there') === 'yes'
      ? [must('member-there', ['member-is-there', 'a member is there the whole time', 'no member is there the whole time'], 'A member is there from setting up to cleaning up.', ['no-member-there', 'No member can be there that day'])]
      : []),
  ]
  const policies: Policy[] = [
    {
      id: when,
      title: `When there is ${one}, and who can come`,
      topic: 'programs',
      kind: 'statement',
      purpose: 'So anybody can say when it is on, who can come, and what it costs.',
      text: `There is ${one} ${schedule ? `{${held}}` : 'whenever one is planned'}, for {for}. People are told of it at least {told} beforehand. ${fee > 0 ? 'Coming to one costs {fee}.' : 'It is free.'} ${capitalize(keeper)} runs it.`,
      terms: [
        oneOf('for', 'Who it is for', answers.choice('open') as 'anyone' | 'guests' | 'members', { anyone: 'anyone who wants to come', guests: 'members, and anyone they bring', members: 'members' }),
        ...(schedule ? [routine(held, `Holding ${one}`, schedule, keeper)] : []),
        daysOf('told', 'How long beforehand people are told', told),
        ...(fee > 0 ? [sum('fee', 'What it costs to come', fee)] : []),
      ],
    },
    permission(
      { id: leading, title: `Who may lead or help at ${one}`, topic: 'programs', purpose: 'People from outside are welcome to help, and whoever comes is in good hands.', subject: 'Somebody', action: `lead ${one}, or help at it` },
      parts,
      { id: 'all-there', title: members ? 'A member who was asked to' : 'A musician, a teacher or a neighbor who was asked to' }
    ),
  ]
  const steps: Procedure['steps'] = [
    step('plan', capitalize(keeper), 'picks the day, and asks somebody to lead it'),
    step('helpers', capitalize(keeper), 'goes over the rules with whoever leads it or helps', [leading, 'Ask somebody else, or see to what is missing first.']),
    step('tell', capitalize(keeper), `tells people where and when it is, and ${fee > 0 ? 'what it costs' : 'that it is free'}, at least ${days(told)} beforehand`, [when]),
    step('hold', 'Whoever leads it', 'is there from setting up to cleaning up'),
    step('note', 'Whoever leads it', `tells ${keeper} how many came, and what to do another way the next time`),
  ]
  const how = procedure(holding, `Holding ${one}`, 'So each one is ready when people come, and the next is a little better.', 'One is planned', 'It is over, the place is clean, and what was learned is written down', steps)
  const { trigger, ...again } = how
  return {
    program: { title, keeper, about: sentence(answers.text('about')) },
    procedures: [schedule ? { ...again, carriesOut: { policy: when, term: held } } : { ...again, trigger }],
    policies,
  }
}

const program = (description: string, held: Held): Starter =>
  asked({
    id: `${held.id}-program`,
    stage: 'running',
    title: `${held.title}, as a program`,
    description,
    topic: 'programs',
    chapter: held.title,
    questions: questionsAbout(held),
    fill: (answers) => heldAgain(held, answers),
  })

const EVENTS = ['Events Committee', 'Programs Committee'] as const
const GROUNDS = ['Operations and Maintenance Committee', 'Garden Committee', 'Programs Committee'] as const

const LIVE_MUSIC = program('Concerts again and again, by people from the group or from outside: how often, who may play, and what is ready before anybody comes.', {
  id: 'live-music',
  title: 'Live Music',
  about: 'Free concerts, by musicians from the neighborhood.',
  one: 'a concert',
  suits: EVENTS,
  often: 'month',
  season: 'summer',
})

const CRAFTS = program('Making things together: who leads an afternoon, who can come, and what it costs.', {
  id: 'arts-and-crafts',
  title: 'Arts and Crafts',
  about: 'Afternoons of making things together, for children and adults. No experience is needed, and everything to make them with is there.',
  one: 'a craft afternoon',
  suits: EVENTS,
  often: 'month',
  season: 'all',
})

const GARDENING = program('Workdays in what is shared, for anybody who wants to garden: when they are, who leads one, and what is ready for them.', {
  id: 'community-gardening',
  title: 'Community Gardening',
  about: 'Workdays in the beds that everybody shares, for anybody who wants to garden, with a plot of their own or without. Tools and gloves are there.',
  one: 'a workday',
  suits: GROUNDS,
  often: 'week',
  season: 'summer',
})

const WORKSHOPS = program('Workshops and classes, taught by whoever here or nearby knows how: how often, who may teach, and who can come.', {
  id: 'workshops',
  title: 'Workshops and Classes',
  about: 'Workshops for children and adults, taught by people who know how: growing food, cooking it, mending things.',
  one: 'a workshop',
  suits: [...GROUNDS, ...EVENTS],
  often: 'month',
  season: 'all',
})

/** Somebody to ask, for whoever is new: held for each of them rather than again and again. */
const MENTORS: Starter = asked({
  id: 'mentorship-program',
  stage: 'running',
  title: 'Mentorship, as a program',
  description: 'Everybody who joins has somebody to ask who has been here a while: who can be one, for how long, and how the two are brought together.',
  topic: 'programs',
  chapter: 'Mentorship',
  questions: [
    aboutIt('Everybody who joins has a mentor: a member who has been here a while, shows them around, and is there to ask.'),
    keptBy(['Membership Committee', 'Programs Committee']),
    { id: 'months', kind: 'number', label: 'For how long does somebody have a mentor?', unit: 'months', min: 1, max: 24, value: 3 },
    { id: 'joined', kind: 'number', label: 'How long has a mentor been a member, at least?', unit: 'months', note: 'With 0, it does not matter.', min: 0, max: 60, value: 12 },
    { id: 'within', kind: 'number', more: true, label: 'How soon after joining does somebody meet theirs?', unit: 'days', min: 1, max: 90, value: 14 },
    { id: 'most', kind: 'number', more: true, label: 'How many can one person be a mentor to at a time?', unit: 'people', min: 1, max: 20, value: 2 },
  ],
  fill(answers) {
    const keeper = phrase(answers.text('keeper'))
    const [months, joined, within] = [answers.number('months'), answers.number('joined'), answers.number('within')]
    return {
      program: { title: 'Mentorship', keeper, about: sentence(answers.text('about')) },
      procedures: [
        procedure('finding-somebody-a-mentor', 'Finding somebody a mentor', 'So nobody who joins is left to work it out alone.', 'Somebody joins', 'They know the place, and the people in it', [
          step('ask', capitalize(keeper), 'asks whoever joined what they would like to do here, and whether they want a mentor'),
          step('pair', capitalize(keeper), 'asks a member to be theirs', ['being-a-mentor', 'Ask another member.']),
          step('meet', 'The mentor', `meets them within ${days(within)} of joining, and shows them around`, ['having-a-mentor']),
          step('go-on', 'The mentor', `is there to ask for their first ${months === 1 ? 'month' : `${months} months`}, and brings them along to a meeting`),
          step('how', capitalize(keeper), 'asks them both how it went, and finds another mentor where it did not go well'),
        ]),
      ],
      policies: [
        {
          id: 'having-a-mentor',
          title: 'Who has a mentor, and for how long',
          topic: 'programs',
          kind: 'statement',
          purpose: 'So anybody who joins knows that there is somebody to ask, and for how long.',
          text: `Everybody who joins can have a mentor. They meet within {meet-within} of joining, and the mentor is there to ask for {with-a-mentor}. ${capitalize(keeper)} brings them together.`,
          terms: [daysOf('meet-within', 'How soon they meet', within), numberOf('with-a-mentor', 'How long somebody has a mentor', months, 'months')],
        },
        permission(
          { id: 'being-a-mentor', title: 'Who can be a mentor', topic: 'programs', purpose: 'Whoever is new hears how things are done from somebody who knows, and has time for them.', subject: 'A member', action: 'be a mentor' },
          [
            { requirement: { id: 'good-standing', condition: all(holds(IN_GOOD_STANDING.id)) }, facts: [IN_GOOD_STANDING], met: { [IN_GOOD_STANDING.id]: true }, no: [{ id: 'lapsed', title: 'Not in good standing', facts: { [IN_GOOD_STANDING.id]: false } }] },
            ...(joined > 0 ? [enoughOf('long-enough', TIME_SINCE_JOINED, joined, `They have been a member for at least ${joined === 1 ? 'a month' : `${joined} months`}.`, ['too-new', 'Joined not long ago themselves'])] : []),
            noMoreThan('has-time', count('already-mentoring', 'the number of people they are a mentor to already'), answers.number('most') - 1, `One person is a mentor to ${answers.number('most')} at most.`, ['has-enough', 'Has as many as they can look after']),
          ],
          { id: 'all-there', title: 'Somebody who has been here a while, and has the time' }
        ),
      ],
    }
  },
})

export const OUR_PROGRAM_STARTERS: readonly Starter[] = [LIVE_MUSIC, CRAFTS, GARDENING, WORKSHOPS, MENTORS]
