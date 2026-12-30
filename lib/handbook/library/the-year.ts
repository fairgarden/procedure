import { capitalize, MONTH_NAMES, options, phrase } from '../basics/write.ts'
import type { Answers } from '../basics.ts'
import { authorityIn } from '../authority.ts'
import { awayIn, budgetIsTheMembers, electionInBylaws, electionMonth, lookingAfter, meetsOf } from '../between-meetings.ts'
import { bodyExists, boardName, hasExecutive } from '../bodies.ts'
import { fiscalYearOf } from '../budget.ts'
import { APART, isApart, meetingBefore, monthsApart, settledIn, WAYS_OUT, type Apart, type Coming, type Taken, type WayBack, type WayOut } from '../coming-up.ts'
import { committeeNamed } from '../committee-names.ts'
import { collectedSince, paidYearlyIn } from '../dues-ways.ts'
import { listInEnglish } from '../english.ts'
import { monthsMetBy } from '../meeting-days.ts'
import { idFrom, MONTHS, type AgendaLine, type Handbook, type Id, type MeetingBody, type Month, type Said, type Schedule } from '../model.ts'
import { saidFor, type Column, type Lacking, type Option, type Question } from '../questions.ts'
import { monthsFrom } from '../regular-days.ts'
import { reportDatesAbove } from '../report-dates.ts'
import type { Known, Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { routine } from './terms.ts'

/**
 * What the year puts before a meeting by itself: the few things nearly every
 * organization has, each in the month it usually comes, and whatever else a
 * group has every year. What is asked of one of those is asked of anything
 * else that comes round as well (`stewardship.ts`).
 */

const NO_MONTH = 'any'
/** At no meeting, or before none. */
const NOT_THERE = 'no'
/** What becomes of it in a month without a meeting is theirs to say: until they have, it is where they put it, and the page of the year says what to do. */
const NOT_SAID = ''

const AT_A_MEETING = ['membership', 'board', 'executive', 'committee']

/** As a form has them before anybody's months are known. */
const WAYS: Readonly<Record<WayOut, string>> = { taken: 'The executive committee takes it in that month', later: 'It waits for their next meeting', earlier: 'It comes up at the last meeting before that' }
/** Of what another body has for the members, once they do meet in its month: only offered then. */
const BACK: readonly Option[] = [
  { value: 'back' satisfies WayBack, label: 'The members have it again', again: true },
  { value: 'kept' satisfies WayBack, label: 'It stays with whoever has it', again: true },
]

/** What is asked of anything that comes round: its month, and the meeting it comes before, if it does. */
export const COMING_BEFORE: readonly Column[] = [
  { id: 'month', label: 'In which month?', options: options({ [NO_MONTH]: 'No month in particular', ...MONTH_NAMES }), when: { column: 'often', is: Object.keys(APART) } },
  {
    id: 'before',
    label: 'Does it come before a meeting?',
    options: options({ [NOT_THERE]: 'No', membership: 'The members’', board: 'The board’s', executive: 'The executive committee’s', committee: 'A committee’s', task: 'It is work for a committee' }),
    bodies: true,
  },
  {
    id: 'done',
    label: 'What is done with it there?',
    options: options({ report: 'Somebody reports on it', motion: 'They vote on it', discussion: 'They talk about it', nominations: 'They nominate people', election: 'They elect people' }),
    when: { column: 'before', is: AT_A_MEETING },
  },
  { id: 'committee', label: 'Which committee?', who: 'committees', when: { column: 'before', is: ['committee', 'task'] } },
  {
    id: 'then',
    label: 'What if they don’t meet in that month?',
    options: [...options({ [NOT_SAID]: 'Say which', ...WAYS }), ...BACK],
    when: { column: 'before', is: AT_A_MEETING },
    unheld: true,
  },
]

/** The same of what is in the year: that is before some meeting, or a committee's to do. */
const IN_THE_YEAR: readonly Column[] = COMING_BEFORE.map((column) => (column.id === 'before' ? { ...column, label: 'Whose meeting is it for?', options: column.options?.filter(({ value }) => value !== NOT_THERE) } : column))

type Row = Readonly<Record<string, string>>

/**
 * What a list of what comes round leaves unsaid, by its place in that: a
 * committee's meeting, and not whose, so there is no telling whose agenda it
 * is on; or a meeting of a body that there is none of any more, so somebody
 * has to say whose it is now.
 */
export const lackingIn = (handbook: Pick<Handbook, 'organization' | 'committees'>, question: Id, rows: readonly Row[]): Lacking[] =>
  rows.flatMap(({ before, committee }, row): Lacking[] => {
    if (before === 'committee' && !committee) return [{ question, row, column: 'committee', why: 'committee' }]
    return bodiesThere(handbook, before) ? [] : [{ question, row, column: 'before', why: 'gone' }]
  })

/** A committee somebody typed, by its id: one there isn't yet is named all the same, and the draft says so. */
const committeeOf = ({ committees = {} }: Known, name: string | undefined): `committee:${Id}` | undefined => (name ? `committee:${committeeNamed({ committees }, name) ?? idFrom(name.replace(/^the /i, ''))}` : undefined)

/** Whoever brings it, where they hold a position or are a committee. */
const bringing = ({ organization, positions = {}, committees = {} }: Known, who: string | undefined): AgendaLine['from'] => {
  const found = who && organization ? authorityIn({ organization, positions, committees }, who) : undefined
  return found?.startsWith('position:') || found?.startsWith('committee:') ? (found as AgendaLine['from']) : undefined
}

/** What one thing that comes round brings before a meeting, as those were answered: nothing, or a line of its agenda. */
const broughtBy = (known: Known, id: Id, title: string, { before, done, committee }: Row, who?: string): AgendaLine[] => {
  const theirs = committeeOf(known, committee)
  if (before === 'task') return [{ id, title, as: 'task', body: 'membership', ...(theirs ? { to: theirs } : {}) }]
  const body = before === 'committee' ? theirs : before
  if (!body || !AT_A_MEETING.includes(before)) return []
  const from = bringing(known, who)
  return [{ id, title, as: done as AgendaLine['as'], body: body as MeetingBody, ...(from ? { from } : {}) }]
}

const DONE: Readonly<Record<string, string>> = { report: 'reported on at', motion: 'voted on at', discussion: 'talked about at', nominations: 'taken at', election: 'held at' }
/** Whom it is done to, or by, in the months in which somebody else has it: "in January to the executive committee". */
const TO: Readonly<Record<string, string>> = { report: 'to', motion: 'by', discussion: 'by' }
/** The same where there is no month in which the members have it: "reported on in January to the executive committee". */
const HAS_IT: Readonly<Record<string, string>> = { report: 'reported on', motion: 'voted on', discussion: 'talked about' }

/**
 * A body as the words have it. "The executive committee" is whoever acts for
 * the members, and is called what it is called there in the draft (see
 * `inTheirWords`): the board, where it is the only one. A board with an
 * executive committee beside it goes by its own name.
 */
const bodyOf = ({ organization, committees = {} }: Known, body: MeetingBody, typed?: string): string => {
  if (body === 'membership') return 'the members'
  if (body === 'board') return organization && hasExecutive(organization) ? `the ${boardName(organization)}` : 'the executive committee'
  if (body === 'executive') return 'the executive committee'
  const id = body.slice('committee:'.length)
  // One there isn't yet is called what somebody typed.
  return `the ${(Object.hasOwn(committees, id) ? committees[id].name : (typed ?? id)).replace(/^the /i, '')}`
}

/**
 * What the lines of one thing do, in words, as after how often it is: ", voted
 * on at the members' meeting". They are written from the lines and nothing
 * else, so what somebody reads and what a meeting is told are always of the
 * same body.
 */
const inWords = (known: Known, [first, ...others]: readonly AgendaLine[], typed?: string): string => {
  if (!first) return ''
  if (first.as === 'task') return `, work for ${first.to ? bodyOf(known, first.to as MeetingBody, typed) : 'a committee, which the members choose'}`
  const at = first.body === 'membership' ? 'the members’ meeting' : `a meeting of ${bodyOf(known, first.body, typed)}`
  const held = `, ${DONE[first.as]} ${at}`
  if (others.length === 0) return first.for ? `${held}, between the members’ meetings` : held
  const each = (lines: readonly AgendaLine[]) => listInEnglish(lines.map((line) => `{${line.id}} ${TO[line.as]} ${bodyOf(known, line.body, typed)}`), 'and')
  return first.body === 'membership' ? `${held}, and ${each(others)}` : `, ${HAS_IT[first.as]} ${each([first, ...others])}`
}

/** One thing in the year, as it is written: when, and what it brings before a meeting. */
export interface ComingUp {
  id: Id
  title: string
  schedule: Schedule
  agenda: AgendaLine[]
  words: string
}

/** As much of the documents as say when somebody meets: nothing yet, as the questions are written the usual way. */
const whole = (known: Known): Pick<Handbook, 'organization' | 'committees' | 'policies' | 'origins'> | undefined => {
  const { organization, committees, policies, origins } = known
  return organization && committees && origins ? { organization, committees, policies, origins } : undefined
}

/** A name for one more line of something, that nothing else has. */
const between = (id: Id, taken: Id[]): Id => {
  const name = idFrom(`${id}-between`, taken)
  taken.push(name)
  return name
}

/**
 * One thing that comes round, in the months that it is really at a meeting.
 * Where nobody meets in some of those that were picked, whoever acts for the
 * members has a line of its own for them, `for` the members, or the months are
 * the ones it was moved to.
 */
export const comingUp = (known: Known, { id, title, often, schedule, row, who, motion, taken, ...limits }: { id: Id; title: string; often: string; /** Of one that has no month in particular. */ schedule: Schedule; row: Row; /** Who brings it. */ who?: string; motion?: string; /** The names there are already, of the lines beside it too. */ taken: Id[] } & Pick<Coming, 'ways' | 'set' | 'theirs'>): ComingUp => {
  const { month, committee } = row
  const [line] = broughtBy(known, id, title, row, who).map((brought): AgendaLine => ({ ...brought, ...(motion ? { motion } : {}) }))
  const as = (its: Schedule, ...agenda: AgendaLine[]): ComingUp => ({ id, title, schedule: its, agenda, words: inWords(known, agenda, committee) })
  const documents = whole(known)
  const isHeld = documents !== undefined && line !== undefined && line.as !== 'task'
  const meets = isHeld ? meetsOf(documents, line.body, true) : undefined
  const away = isHeld && line.body === 'membership' ? awayIn(documents, title, row.then === 'kept') : []
  const settled = month && month !== NO_MONTH ? settledIn({ often, month, done: row.done, away, ...(meets ? { meets } : {}), ...limits }, row.then) : undefined
  if (!settled) return as({ ...schedule }, ...(line ? [line] : []))
  const { months, taken: others = [] } = settled
  const its: Schedule = { every: 1, unit: 'year', months }
  if (!line || others.length === 0) return as(its, ...(line ? [line] : []))
  const has = ({ body, because }: Taken): AgendaLine => ({ ...line, body, ...(because ? { for: 'membership' } : {}) })
  const theirs = months.filter((each) => !others.some((other) => other.months.includes(each)))
  // The one that has all of it needs no months of its own.
  if (theirs.length === 0 && others.length === 1) return as(its, has(others[0]))
  const lines = others.map((other, index): AgendaLine => ({ ...has(other), id: theirs.length === 0 && index === 0 ? id : between(id, taken), months: other.months }))
  return as(its, ...(theirs.length === 0 ? [] : [{ ...line, months: theirs }]), ...lines)
}

/**
 * One as the documents have it, where only the answer about something else is
 * another one: whatever has changed since it was written, as the months in
 * which somebody meets, is said of it, and changes nothing by itself.
 */
export const asItIs = (known: Known, policy: Id, { id, title, committee, taken }: { id: Id; title: string; /** As somebody typed it. */ committee?: string; taken: Id[] }): ComingUp | undefined => {
  const written = Object.hasOwn(known.policies, policy) ? known.policies[policy].terms?.find((term) => term.id === id) : undefined
  if (written?.type !== 'schedule') return undefined
  // Its own words for it, which the name of a body in them is put into again: see `buildStarter`.
  const agenda = (written.agenda ?? []).map((line): AgendaLine => ({ ...line, title }))
  taken.push(...agenda.map((line) => line.id))
  return { id, title, schedule: written.value, agenda, words: inWords(known, agenda, committee) }
}

/** What nearly every organization has in its year, and what can become of it in a month in which they don't meet: first what stands there. */
interface Usual {
  what: string
  often: Apart
  as: AgendaLine['as']
  ways: readonly WayOut[]
}
const USUAL = {
  // Before the year that it is for.
  budget: { what: 'The budget for the coming year', often: 'year', as: 'motion', ways: ['earlier', 'taken'] },
  // Due to somebody by a date.
  money: { what: 'The treasurer’s report', often: 'quarter', as: 'report', ways: ['taken', 'later'] },
  // Before the election.
  nominations: { what: 'Nominations for the officers', often: 'year', as: 'nominations', ways: ['earlier'] },
  election: { what: 'The election of the officers', often: 'year', as: 'election', ways: ['earlier', 'later'] },
  reports: { what: 'The yearly reports of the officers and the committees', often: 'year', as: 'report', ways: ['later', 'taken'] },
  dues: { what: 'Renewing the dues', often: 'year', as: 'report', ways: ['later', 'taken'] },
  // Before it runs out.
  insurance: { what: 'Renewing the insurance', often: 'year', as: 'motion', ways: ['earlier', 'taken'] },
} as const satisfies Record<string, Usual>
type UsualId = keyof typeof USUAL
/** What they vote on, which is the same every year. */
const MOTIONS: Partial<Record<UsualId, string>> = { budget: 'That the budget for the coming year be adopted as presented.', insurance: 'That the insurance be renewed for the coming year.' }
const BROUGHT_BY_THE_TREASURER: readonly UsualId[] = ['budget', 'money', 'dues']

const thenOf = (id: UsualId): Id => `${id}-then`

/** The month of one of them, and what becomes of it where they don't meet then. */
const at = (id: UsualId, label: string, value: Month, note: string): Question[] => [
  {
    id,
    kind: 'choice',
    label,
    note,
    options: options({ [NOT_THERE]: 'At no meeting', ...MONTH_NAMES }),
    value,
    comesUp: { title: USUAL[id].what, before: id === 'insurance' ? 'acting' : 'membership', often: USUAL[id].often, done: USUAL[id].as, ...(id === 'nominations' || id === 'reports' ? {} : { is: id }) },
  },
  {
    id: thenOf(id),
    kind: 'choice',
    // Asked by its own month: see `unheldIn`. This is what it is called anywhere else, as among what a motion can set.
    label: `${USUAL[id].what}: what if ${id === 'insurance' ? 'there is no meeting' : 'the members don’t meet'} in that month?`,
    options: [...WAYS_OUT.filter((way) => (USUAL[id].ways as readonly WayOut[]).includes(way)).map((way) => ({ value: way, label: WAYS[way] })), ...((USUAL[id].ways as readonly WayOut[]).includes('taken') && id !== 'insurance' ? BACK : [])],
    value: USUAL[id].ways[0],
    unheld: { of: id },
  },
]

const SAID_AS = 'example-what-the-year-brings'
/** The policy it writes. */
const YEAR = 'the-year'

const isMonth = (said: unknown): said is Month => MONTHS.includes(said as Month)

/** Whether a budget for the coming year is nearer to the start that has been than to the one to come. In the very month, it is in time where the year starts later in that than on its first day. */
export const isAfterItsStart = (month: Month, { month: starts, day }: { month: Month; day: number }): boolean => (MONTHS.indexOf(month) - MONTHS.indexOf(starts) + 12) % 12 < 6 && !(month === starts && day > 1)

/** The nearest month before another in which they meet. */
const metBefore = (month: Month, met: readonly Month[]): Month => meetingBefore(met, month) ?? month

/** And the first from it on. */
const metFrom = (month: Month, met: readonly Month[]): Month => {
  const from = MONTHS.indexOf(month)
  return [...MONTHS.slice(from), ...MONTHS.slice(0, from)].find((each) => met.includes(each)) ?? month
}

/**
 * When each comes up in a group's year, by what its documents say already:
 * the budget at the last meeting before its fiscal year starts, the
 * nominations at the one before the election, and the money after each quarter
 * of the year, or when a sponsor wants a report on it. Only until the group
 * has answered: from then on, it is theirs, but for the month that the bylaws
 * elect in, and a budget that would come after its year has begun.
 */
const yearSaid = (handbook: Handbook): Said => {
  const met = monthsMetBy(handbook, 'membership') ?? MONTHS
  const said = saidFor(handbook, SAID_AS)
  if (said) {
    const [set, year] = [electionInBylaws(handbook), fiscalYearOf(handbook)]
    const isElsewhere = (id: UsualId, month: Month | undefined) => month !== undefined && said[id] !== month && said[id] !== NOT_THERE && said[id] !== undefined
    return {
      ...(isElsewhere('election', set) ? { election: set!, ...(said.nominations !== set && isElsewhere('nominations', metBefore(set!, met)) ? { nominations: metBefore(set!, met) } : {}) } : {}),
      ...(year && isMonth(said.budget) && isAfterItsStart(said.budget, year) ? { budget: metBefore(year.month, met) } : {}),
    }
  }
  const theirs = monthsMetBy(handbook, lookingAfter(handbook)) ?? met
  const starts = fiscalYearOf(handbook)?.month ?? 'january'
  const election = electionMonth(handbook) ?? metBefore(starts, met)
  const dues = paidYearlyIn(handbook) ?? collectedSince(handbook)?.toLowerCase()
  // The first month of the year, or one of the two after it, whichever has most of the four at a meeting.
  const quarters = monthsFrom(starts, MONTHS[(MONTHS.indexOf(starts) + 2) % MONTHS.length]).map((first) => ({ first, held: monthsApart('quarter', first).filter((month) => met.includes(month)).length }))
  // But where a sponsor wants reports, from the first month of the year that has all of those: one without a meeting is for whoever acts between them.
  const wanted = reportDatesAbove(handbook).flatMap(({ months }) => months)
  const asSponsored = wanted.length > 0 ? quarters.find(({ first }) => wanted.every((month) => monthsApart('quarter', first).includes(month))) : undefined
  const money = (asSponsored ?? quarters.reduce((best, each) => (each.held > best.held ? each : best))).first
  return {
    budget: metBefore(starts, met),
    money,
    nominations: metBefore(election, met),
    election,
    reports: election,
    // A board that decides alone has nobody who pays any.
    dues: MONTHS.includes(dues as Month) ? dues! : handbook.organization.boardRun ? NOT_THERE : metFrom(starts, met),
    insurance: metBefore(starts, theirs),
  }
}

const usualIn = (answers: Answers, known: Known, taken: Id[]): ComingUp[] =>
  (Object.keys(USUAL) as UsualId[]).flatMap((id): ComingUp[] => {
    const month = answers.choice(id)
    const { what, often, as, ways } = USUAL[id]
    const is = answers.isUntouched?.(id) && answers.isUntouched(thenOf(id)) ? asItIs(known, YEAR, { id, title: what, taken }) : undefined
    if (is) return [is]
    if (month === NOT_THERE) return []
    const { bylaws, pnp, policies } = known
    const said = bylaws && pnp ? { bylaws, pnp, policies } : undefined
    return [
      comingUp(known, {
        id,
        title: what,
        often,
        schedule: { every: 1, unit: 'year' },
        row: { before: id === 'insurance' ? lookingAfter(known) : 'membership', done: as, month, then: answers.choice(thenOf(id)) },
        who: BROUGHT_BY_THE_TREASURER.includes(id) ? 'the treasurer' : undefined,
        motion: MOTIONS[id],
        taken,
        ways,
        set: id === 'election' && said ? electionInBylaws(said) : undefined,
        theirs: id === 'budget' && said !== undefined && budgetIsTheMembers(said),
      }),
    ]
  })

const TIMES: Readonly<Record<string, Schedule>> = { month: { every: 1, unit: 'month' }, quarter: { every: 3, unit: 'month' }, 'half-year': { every: 6, unit: 'month' }, year: { every: 1, unit: 'year' } }

const othersIn = (answers: Answers, known: Known, taken: Id[]): ComingUp[] =>
  answers.rows('others').map((row) => {
    const title = capitalize(phrase(row.what))
    const id = idFrom(title, taken, 'other')
    taken.push(id)
    const is = answers.isUntouched?.('others') ? asItIs(known, YEAR, { id, title, committee: row.committee, taken }) : undefined
    return is ?? comingUp(known, { id, title, often: row.often, schedule: TIMES[row.often], row, taken })
  })

/** From January on, and what is every month before that. */
const byMonth = (one: ComingUp, other: ComingUp): number => {
  const first = ({ schedule: { unit, months } }: ComingUp) => (months ? MONTHS.indexOf(months[0]) : unit === 'month' ? -1 : MONTHS.length)
  return first(one) - first(other)
}

/** The bodies a group has, of those that an answer can name. */
export const bodiesThere = (handbook: Pick<Handbook, 'organization' | 'committees'>, value: string): boolean => !['board', 'executive'].includes(value) || bodyExists(handbook, value as 'board' | 'executive')

const THE_YEAR: Starter = asked({
  id: 'what-the-year-brings',
  stage: 'meeting',
  title: 'The year',
  description: 'What comes up every year without anybody having to remember it: the budget, the election, the treasurer’s reports, the dues, and the insurance, each in its month.',
  topic: 'meetings',
  chapter: 'Meetings',
  questions: [
    ...at('budget', 'When is the budget for the coming year voted on?', 'december', 'At the last meeting before the year it is for begins, so that nothing is spent without one.'),
    ...at('money', 'From which month does the treasurer report on the money, every three months?', 'january', 'What came in and went out, and what there is.'),
    ...at('nominations', 'When are people nominated as officers?', 'december', 'The meeting before the election, so everybody has time to think.'),
    ...at('election', 'When are the officers elected?', 'january', 'At the annual meeting.'),
    ...at('reports', 'When do the officers and the committees report on their year?', 'january', 'At the annual meeting.'),
    ...at('dues', 'When are the dues renewed?', 'january', 'Everybody hears what they are, and by when.'),
    ...at('insurance', 'When is the insurance renewed?', 'december', 'The executive committee votes on it, before it runs out.'),
    {
      id: 'others',
      kind: 'rows',
      label: 'What else comes round every year?',
      note: 'Leave it empty if there is nothing.',
      columns: [{ id: 'what', label: 'What' }, { id: 'often', label: 'How often', options: options({ year: 'Every year', 'half-year': 'Every six months', quarter: 'Every three months', month: 'Every month' }) }, ...IN_THE_YEAR],
      value: [],
      most: 30,
    },
  ],
  reads: yearSaid,
  lacks: (answers, handbook) => lackingIn(handbook, 'others', answers.rows('others')),
  fill(answers, handbook) {
    // Every name is taken, of what is in this group's year or not, so that each keeps its own whatever else is.
    const taken: Id[] = Object.keys(USUAL)
    const all = [...usualIn(answers, handbook, taken), ...othersIn(answers, handbook, taken)].sort(byMonth)
    if (all.length === 0) return { procedures: [], policies: [] }
    return {
      procedures: [],
      policies: [
        {
          id: YEAR,
          title: 'The year',
          topic: 'meetings',
          kind: 'statement',
          purpose: 'So what has to be decided every year comes up in time, whoever is in office, and nobody has to remember it.',
          text: `Each of these comes up when its month does. Whoever keeps the agenda of a meeting puts on it what is for that meeting, without being asked:\n${all.map(({ id, title, words }) => `- ${title}: {${id}}${words}`).join('\n')}`,
          terms: all.map(({ id, title, schedule, agenda }) => routine(id, title, schedule, undefined, agenda)),
        },
      ],
    }
  },
})

export const YEAR_STARTERS: readonly Starter[] = [THE_YEAR]
