import { capitalize, days, options, orAlways, permission, phrase } from '../basics/write.ts'
import { formFrom, type GivenPart, type GivenQuestion } from '../form.ts'
import { idFrom, type ChoicePolicy, type Fact, type Id, type StatementPolicy } from '../model.ts'
import { POSITIONS_KEPT } from '../standards.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, among, answer, choice, holds, yesNo } from './helpers.ts'
import { must, procedure, step } from './rule.ts'

/**
 * What the services a group uses go by: who looks after each of them, what
 * Members asks somebody who wants to join, and who may write to people. Each service shows its own part and
 * can put a change to it together; what is written, and who agrees to it, is
 * settled here like anything else.
 */

/** Each service there is to look after, by what a program calls it. */
const APPS = { members: 'Members, where people join', id: 'the accounts, where people sign in', procedure: 'these documents', delivery: 'Delivery, where email and mail go out' } as const
const WHICH_APP: Fact = { id: 'which-app', type: 'choice', label: 'the app', choices: [...Object.entries(APPS).map(([id, label]) => ({ id, label })), { id: 'another', label: 'something else' }] }

const WHO_WRITES_POSITIONS: Id = 'who-writes-down-who-holds-a-position'

/** Who writes down in the accounts who was elected, appointed or came forward, where no meeting tells it there: see policies/position-keeping.rego. */
const keeperOfPositions = (who: string): ChoicePolicy => ({
  id: WHO_WRITES_POSITIONS,
  title: 'Who writes down who holds which position',
  topic: 'records',
  kind: 'choice',
  purpose: 'What somebody can do in our apps goes by the position they hold, so it is written down as soon as that changes.',
  notes: 'They write down who was elected, appointed or came forward, and who has left. What a meeting decides is written down from there, where it was held in Meetings. An officer can do it as well.',
  lead: 'Who holds which position is written down by',
  facts: [],
  outcomes: [{ id: 'whoever', label: phrase(who) }],
  cases: [],
  otherwise: 'whoever',
  examples: [answer('a-new-treasurer', 'The members elect a new treasurer', 'whoever', {})],
})

const LOOKED_AFTER: Starter = asked({
  id: 'looking-after-our-apps',
  stage: 'running',
  title: 'Who looks after our apps',
  description: 'Which committee, or which officer, looks after each app the group uses. Whoever does can change what it goes by from the app itself, and the change is agreed to like any other. And who writes down who holds which position.',
  topic: 'other',
  chapter: 'These documents',
  // A group that took this up before it said who does that has all of it still.
  besides: [WHO_WRITES_POSITIONS],
  questions: [
    { id: 'members', kind: 'text', who: true, label: 'Who looks after Members, where people join?', note: 'A membership committee, where there is one. An officer always can as well.', value: 'the secretary' },
    { id: 'id', kind: 'text', who: true, label: 'Who looks after the accounts, where people sign in?', value: 'the secretary' },
    { id: 'procedure', kind: 'text', who: true, label: 'Who looks after these documents?', value: 'the secretary' },
    { id: 'delivery', kind: 'text', who: true, label: 'Who looks after Delivery, where email and mail go out?', note: 'They print what goes by mail, and read what people write back. A delivery committee, where there is one.', value: 'the secretary' },
    {
      id: 'positions',
      kind: 'text',
      who: true,
      some: true,
      saidBy: POSITIONS_KEPT,
      held: ['Secretary'],
      label: 'Who writes down who holds which position?',
      note: 'In the accounts, once somebody is elected, appointed or comes forward. Where a meeting is held in Meetings, it does that by itself. An officer always can as well.',
      value: 'the secretary',
    },
    { id: 'another', kind: 'text', who: true, more: true, label: 'Who looks after any other app?', value: 'the secretary' },
  ],
  fill(answers) {
    const outcomes: ChoicePolicy['outcomes'] = []
    // The same people, said once.
    const outcomeOf = (who: string) => {
      const label = phrase(who)
      const known = outcomes.find((outcome) => outcome.label.toLowerCase() === label.toLowerCase())
      if (known) return known.id
      const id = idFrom(label.replace(/^the /i, ''), outcomes.map((outcome) => outcome.id))
      outcomes.push({ id, label })
      return id
    }
    const own = Object.keys(APPS).map((app) => ({ app, outcome: outcomeOf(answers.text(app)) }))
    const otherwise = outcomeOf(answers.text('another'))
    const cases = outcomes.flatMap(({ id }) => {
      const apps = own.filter(({ outcome }) => outcome === id && id !== otherwise).map(({ app }) => app)
      return apps.length > 0 ? [{ id: `looks-after-${apps[0]}`, condition: { match: 'all' as const, tests: [{ fact: WHICH_APP.id, among: apps }] }, outcome: id }] : []
    })
    return {
      procedures: [],
      policies: [
        {
          id: 'who-looks-after-each-app',
          title: 'Who looks after our apps',
          topic: 'other',
          kind: 'choice',
          purpose: 'Somebody keeps what an app says true, and everybody knows who to ask.',
          notes: 'They can put a change together in the app itself. Whoever these documents say has to agree to it still does. An officer can do the same for any of them.',
          lead: 'An app that the group uses is looked after by',
          facts: cases.length > 0 ? [WHICH_APP] : [],
          outcomes,
          cases,
          otherwise,
          examples:
            cases.length > 0
              ? [...own, { app: 'another', outcome: otherwise }].map(({ app, outcome }) => ({ id: `looking-after-${app}`, title: APPS[app as keyof typeof APPS] ?? 'Any other app', facts: { [WHICH_APP.id]: app }, expect: { outcome } }))
              : [{ id: 'any-app', title: 'Any app', facts: {}, expect: { outcome: otherwise } }],
        },
        keeperOfPositions(answers.text('positions')),
      ],
    }
  },
})

/* What Members asks. */

export const MEMBERSHIP_APPLICATION = 'membership-application'
/** What writes it, for a group that has none. */
export const WRITING_THE_APPLICATION = 'what-applicants-are-asked'

/** Each thing on a list with one on each line. */
const linesOf = (text: string) => text.split('\n').map((line) => line.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean)

const ABOUT: Record<string, GivenQuestion[]> = {
  phone: [{ id: 'phone', asks: 'What is your phone number?', answer: 'phone', required: false }],
  address: [{ id: 'address', asks: 'What is your address?', answer: 'address', required: false }],
  referred: [
    { id: 'was-referred', asks: 'Did a member tell you about us?', answer: 'yes-no', required: false },
    { id: 'referred-by', asks: 'Who was it?', answer: 'line', required: false, when: { question: 'was-referred', is: ['yes'] } },
  ],
  why: [{ id: 'why-join', asks: 'Why do you want to be a member?', answer: 'paragraph', required: true }],
  before: [{ id: 'done-before', asks: 'Have you been part of a group like this one before?', answer: 'paragraph', required: false, help: 'It is alright if you have not.' }],
  community: [{ id: 'community', asks: 'What does “community” mean to you?', answer: 'paragraph', required: false }],
}
const REACHING = ['phone', 'address', 'referred']

const APPLICATION: Starter = asked({
  id: WRITING_THE_APPLICATION,
  stage: 'running',
  title: 'What somebody who wants to join is asked',
  description: 'The questions on your application, and what somebody agrees to by handing it in. Members shows it to whoever asks to join, and gives the answers to whoever looks them over.',
  topic: 'membership',
  chapter: 'Membership',
  questions: [
    { id: 'words', kind: 'text', optional: true, lines: 3, label: 'What do they read first?', value: 'Thank you for wanting to join. Somebody reads what you write, and answers you.' },
    {
      id: 'about',
      kind: 'several',
      label: 'What do you want to know about them?',
      note: 'Their name and email address come with their account.',
      options: options({
        phone: 'Their phone number',
        address: 'Where they live',
        referred: 'Whether a member told them about you, and who',
        why: 'Why they want to be a member',
        before: 'Whether they have been part of something like it before',
        community: 'What “community” means to them',
      }),
      value: ['phone', 'referred', 'why', 'before'],
    },
    { id: 'interests', kind: 'text', optional: true, lines: 5, label: 'What can they say they would like to help with?', note: 'One on each line. Left empty, they are not asked.', value: 'Welcoming people\nEvents\nOffice work\nThe accounts\nRepairs and building' },
    { id: 'agrees', kind: 'text', optional: true, lines: 4, label: 'What do they have to agree to?', note: 'One on each line. Somebody who does not agree to all of them cannot hand it in.', value: 'I have read the bylaws, and will keep to them\nI understand that members come to the regular meetings' },
    { id: 'or-else', kind: 'text', optional: true, lines: 2, label: 'What can somebody do who cannot agree to that?', example: 'If you cannot come to the meetings, you are still welcome at our events.', value: '' },
    { id: 'others', kind: 'text', more: true, optional: true, lines: 4, label: 'What else do you want to ask?', note: 'One question on each line. They answer in their own words, or leave it empty. In Members you can change each one, and ask others.', value: '' },
  ],
  fill(answers) {
    const about = answers.several('about')
    const chosen = (which: (key: string) => boolean) => Object.keys(ABOUT).flatMap((key) => (about.includes(key) && which(key) ? ABOUT[key].map((question): GivenPart => ({ question })) : []))
    const interests = linesOf(answers.text('interests'))
    const agrees = linesOf(answers.text('agrees'))
    const under = (heading: string, words: string | undefined, parts: GivenPart[]): GivenPart[] => (parts.length > 0 ? [{ heading }, ...(words ? [{ words }] : []), ...parts] : [])
    const written = formFrom([
      ...(answers.text('words').trim() ? [{ words: answers.text('words') }] : []),
      ...under('Reaching you', undefined, chosen((key) => REACHING.includes(key))),
      ...under('What brings you here', undefined, [
        ...chosen((key) => !REACHING.includes(key)),
        ...linesOf(answers.text('others')).map((asks): GivenPart => ({ question: { asks, answer: 'paragraph', required: false } })),
      ]),
      ...under('What you could help with', 'It is alright to say no to all of it.', interests.length > 0 ? [{ question: { id: 'helps-with', asks: 'What would you like to help with?', answer: 'several', required: false, options: interests.map((label) => ({ label })) } }] : []),
      ...under('What members agree to', answers.text('or-else').trim() || undefined, agrees.map((asks): GivenPart => ({ question: { asks, answer: 'agree', required: true } }))),
    ])
    const application: StatementPolicy = {
      id: MEMBERSHIP_APPLICATION,
      title: 'The membership application',
      topic: 'membership',
      kind: 'statement',
      purpose: 'Everybody who wants to join is asked the same things, and knows what they agree to.',
      notes: 'What somebody writes is read by whoever looks over applications, and by nobody else.',
      ...written,
    }
    return { procedures: [], policies: [application] }
  },
})

/* Writing to people. */

/** Who may have something sent to somebody. */
const WRITERS = {
  mail: ['Any service we use by email, and only our own by mail', 'Paper costs money, and shows somebody where a person lives.'],
  ours: 'Only our own services',
  any: 'Any service we use',
} satisfies Record<string, string | [string, string]>
/** How something reaches somebody: what id says when it asks. */
const WAYS = { email: 'email', mail: 'mail', 'certified-mail': 'certified mail', 'in-person': 'hand' }
const OURS = yesNo('service-is-ours', 'the service is one of our own', 'somebody else runs the service')

const WRITING: Starter = asked({
  id: 'writing-to-people',
  stage: 'running',
  title: 'Writing to people',
  description: 'Which services may have an email or a letter sent to somebody, what goes by certified mail, and who reads what people write back. No service is ever told where somebody is.',
  topic: 'records',
  chapter: 'Records',
  questions: [
    { id: 'writes', kind: 'choice', label: 'Which services may have something sent to people?', note: 'Nobody is asked first, so it is said here.', options: options(WRITERS), value: 'mail' },
    { id: 'certified', kind: 'choice', label: 'What goes by certified mail?', note: 'It shows that something arrived, and on which day, and costs more.', options: options({ deadline: 'What starts a deadline, or can cost somebody their place', law: 'Only what the law or the bylaws say' }), value: 'deadline' },
    { id: 'reads', kind: 'text', who: true, label: 'Who reads what people write back?', note: 'Every email can be answered.', value: 'the secretary' },
    { id: 'within', kind: 'number', label: 'How soon do they answer?', unit: 'days', min: 1, max: 30, value: 5 },
  ],
  fill(answers) {
    const [writes, certified, reads] = [answers.choice('writes'), answers.choice('certified'), capitalize(phrase(answers.text('reads')))]
    const what = choice('what-is-sent', 'what is sent', {
      news: 'news, or a reminder',
      notice: 'something they have to know, such as a notice of a meeting',
      deadline: 'something that starts a deadline, or can cost somebody their place',
      'by-law': 'something that the law or the bylaws say goes by certified mail',
    })
    const ways: ChoicePolicy = {
      id: 'how-something-is-sent',
      title: 'How something is sent',
      topic: 'records',
      kind: 'choice',
      purpose: 'What somebody has to know should reach them, and the rest should come as they like it.',
      lead: 'What we send somebody goes by',
      facts: [what],
      outcomes: [
        { id: 'as-they-chose', label: 'email or mail, as they chose' },
        { id: 'until-it-arrives', label: 'email, and by mail where that does not arrive' },
        { id: 'certified', label: 'certified mail' },
      ],
      cases: [
        { id: 'news', condition: all(among(what.id, 'news')), outcome: 'as-they-chose' },
        { id: 'to-be-sure', condition: all(among(what.id, ...(certified === 'deadline' ? ['deadline', 'by-law'] : ['by-law']))), outcome: 'certified' },
      ],
      otherwise: 'until-it-arrives',
      examples: [
        answer('a-newsletter', 'A newsletter', 'as-they-chose', { [what.id]: 'news' }),
        answer('a-meeting', 'A notice of a meeting', 'until-it-arrives', { [what.id]: 'notice' }),
        answer('a-warning', 'A warning that says until when something has to be put right', certified === 'deadline' ? 'certified' : 'until-it-arrives', { [what.id]: 'deadline' }),
        answer('as-the-law-says', 'A notice that the law says to send by certified mail', 'certified', { [what.id]: 'by-law' }),
      ],
    }
    return {
      procedures: [
        procedure('writing-to-somebody', 'Writing to somebody', 'So what people have to know reaches them, and what they answer reaches us.', 'Somebody has something to tell people', 'It arrived, and whoever wrote back has an answer', [
          step('write', 'Whoever has something to say', 'writes it in one of the services we use, and says who it is for', ['having-something-sent', 'Write it in one of our own.']),
          step('send', 'Whoever has something to say', 'has it sent', ['how-something-is-sent']),
          step('answer', reads, `reads what people write back, and answers within ${days(answers.number('within'))} or passes it on to whoever can`),
          step('look', reads, 'looks at what did not arrive, sends it another way, and asks for the right address'),
        ]),
      ],
      policies: [
        orAlways(
          permission(
            { id: 'having-something-sent', title: 'Having something sent to somebody', topic: 'records', purpose: 'Where somebody can be reached is theirs, and nobody asked them first.', notes: 'The service is not told where they are. Whoever delivers it asks for that each time, and does not keep it.', subject: 'A service', action: 'have something sent to somebody' },
            writes === 'any'
              ? []
              : writes === 'ours'
                ? [must('is-ours', [OURS.id, 'the service is one of our own', 'somebody else runs the service'], 'The service is one of our own.', ['a-game', 'A game that people sign in to with us'])]
                : [
                    {
                      requirement: { id: 'by-email-or-ours', condition: { match: 'any', tests: [among('how-it-goes', 'email'), holds(OURS.id)] }, reason: 'It goes by email, or the service is one of our own.' },
                      facts: [choice('how-it-goes', 'the way it is sent', WAYS), OURS],
                      met: { 'how-it-goes': 'email', [OURS.id]: false },
                      yes: [{ id: 'our-own-letter', title: 'A letter, from a service of our own', facts: { 'how-it-goes': 'mail', [OURS.id]: true } }],
                      no: [{ id: 'their-letter', title: 'A letter, from somebody else’s service', facts: { 'how-it-goes': 'mail' } }],
                    },
                  ],
            { id: 'an-email', title: 'An email about something they signed up for' }
          )
        ),
        ways,
      ],
    }
  },
})

export const APP_RUNNING_STARTERS: readonly Starter[] = [APPLICATION, LOOKED_AFTER, WRITING]
