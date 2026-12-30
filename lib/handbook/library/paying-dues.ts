import { listInEnglish, MONTH_NAMES, options, phrase } from '../basics/write.ts'
import { monthInTheYear } from '../coming-up.ts'
import { COLLECTING, collectedSince, duesAlone, isAsAnswered, isInParts, JOINING_LATER, type ScheduleTerm, waysToPay, WHEN_THEY_ARE_PAID, yearsDues } from '../dues-ways.ts'
import { moneyInEnglish, scheduleInEnglish } from '../english.ts'
import { pathOf } from '../files.ts'
import { idFrom, MONTHS, type Handbook, type Id, type Month, type Said, type Schedule, type StatementPolicy, type Term } from '../model.ts'
import { saidFor, type Answers, type Question } from '../questions.ts'
import { isFixed } from '../repository.ts'
import type { Known } from '../starters.ts'
import { DUES_PAYMENT, standardNamed, standardsIn, WHAT_DUES_ARE } from '../standards.ts'
import { digestOfThing } from '../written.ts'
import { DUES } from './bylaws.ts'
import { routine } from './terms.ts'

/**
 * How the dues can be paid: once a year, in parts each month, or in parts over
 * the season. Asked where a group says how they are collected, and written as
 * one statement with a schedule for each way, which Members goes by: see
 * `dues-ways.ts`. Once a year alone is written too, where it is in a month an
 * app can read: without it, no app could tell that nothing is due before then.
 */

export const HOW_THEY_ARE_PAID: Id = standardNamed(DUES_PAYMENT)!.usual!

type Amount = Extract<Term, { type: 'money' }>

/** One way to pay: when, as a term of the statement, and what a part of it comes to where that is not the year's dues divided. */
interface Way {
  term: ScheduleTerm
  amount?: Amount
  /** When, in the group's words, where a program cannot tell: "the first week of spring". */
  said?: string
}

const YEARLY = { question: 'ways', is: ['yearly'] } as const
const MONTHLY = { question: 'ways', is: ['monthly'] } as const
const SEASON = { question: 'ways', is: ['season'] } as const
const PART = { kind: 'number', money: true, more: true, min: 0, max: 100_000, value: 0 } as const

/** What the dues come to for a year. */
const A_YEAR: Id = 'a-year'
export const YEAR_ASKED: Question = {
  id: A_YEAR,
  kind: 'number',
  money: true,
  label: 'What does each member pay for a year?',
  note: 'With 0, your documents name no amount. Where they already say what the dues are, in words of their own, what they say stays.',
  min: 0,
  max: 100_000,
  value: 0,
}

/** Asked first, with what each answer brings up. */
export const WAYS_ASKED: readonly Question[] = [
  {
    id: 'ways',
    kind: 'several',
    label: 'How can members pay?',
    note: 'With more than one way, each member picks theirs.',
    options: options({ yearly: 'Once a year', monthly: 'In equal parts, every month', season: 'In equal parts, over the season' }),
    value: ['yearly'],
  },
  { id: 'month', kind: 'text', label: 'Once a year: in which month?', value: 'March', when: YEARLY },
  { id: 'season-from', kind: 'choice', label: 'From which month are the parts of the season paid?', options: options(MONTH_NAMES), value: 'april', when: SEASON },
  { id: 'season-to', kind: 'choice', label: 'And until which month?', options: options(MONTH_NAMES), value: 'october', when: SEASON },
  { ...PART, id: 'monthly-amount', label: 'What is one part, every month?', note: 'With 0, it is the year’s dues divided by twelve.', when: MONTHLY, comesTo: { parts: MONTHS.length, year: A_YEAR } },
  { ...PART, id: 'season-amount', label: 'What is one part, over the season?', note: 'With 0, it is the year’s dues divided by the months of the season.', when: SEASON, comesTo: { parts: { from: 'season-from', to: 'season-to' }, year: A_YEAR } },
]

const ASKED = ['yearly', 'monthly', 'season'] as const
type Asked = (typeof ASKED)[number]
const LABELS: Record<Asked, string> = { yearly: 'Once a year', monthly: 'In parts, every month', season: 'In parts, over the season' }
const PARTS: Record<Asked, string> = { yearly: 'All at once', monthly: 'A part, every month', season: 'A part, over the season' }
/** A season of one month has no parts. */
const labelsOf = (kind: Asked, value: Schedule): { way: string; amount: string } =>
  kind === 'season' && !isInParts(value) ? { way: 'All at once, in the season', amount: PARTS.yearly } : { way: LABELS[kind], amount: PARTS[kind] }

/** From one month to another, as a calendar year has them: a season that runs on past December is the start of it and the end. */
const monthsBetween = (from: Month, to: Month): Month[] => {
  const [first, last] = [MONTHS.indexOf(from), MONTHS.indexOf(to)]
  return MONTHS.filter((_, at) => (first <= last ? at >= first && at <= last : at >= first || at <= last))
}

/** The first of some months and the last, where they run on: past December too, as from November to February. */
const endsOf = (months: readonly Month[]): [from: Month, to: Month] | undefined => {
  const at = (month: Month, by: number) => MONTHS[(MONTHS.indexOf(month) + by + MONTHS.length) % MONTHS.length]
  const [from, to] = [-1, 1].map((by) => months.filter((month) => !months.includes(at(month, by))))
  return from.length === 1 && to.length === 1 ? [from[0], to[0]] : undefined
}

/** The months of a schedule, where it is not in all of them. */
const someMonths = ({ months }: Schedule): readonly Month[] | undefined => (months && new Set(months).size < MONTHS.length ? months : undefined)

/** Whether an answer to its questions can say a way to pay exactly: once a year in one month, every month, or each month of some that run on. Any other is the group's own, whatever it is called. */
const CAN_SAY: Record<Asked, (value: Schedule) => boolean> = {
  yearly: ({ every, unit, months }) => every === 1 && unit === 'year' && (months === undefined || months.length === 1),
  monthly: (value) => value.every === 1 && value.unit === 'month' && someMonths(value) === undefined,
  season: (value) => value.every === 1 && value.unit === 'month' && endsOf(someMonths(value) ?? []) !== undefined,
}

/** Whether two are the same, in whatever order their months are named. */
const isSame = (one: Schedule, other: Schedule): boolean => {
  const said = (value: Schedule) => JSON.stringify([value.every, value.unit, value.unit === 'year' ? (value.months ?? null) && MONTHS.filter((month) => value.months!.includes(month)) : MONTHS.filter((month) => someMonths(value)?.includes(month) ?? true)])
  return said(one) === said(other)
}

/** The ways the documents have: those the questions can say, each by the question it answers, and the group's own. */
const theirsIn = (handbook: Pick<Handbook, 'policies'>) => {
  const { policy, ways = [] } = waysToPay(handbook) ?? {}
  const asked: Partial<Record<Asked, ScheduleTerm>> = {}
  for (const kind of ASKED) {
    const fitting = ways.filter(({ value }) => CAN_SAY[kind](value))
    const found = fitting.find(({ id }) => id === kind) ?? fitting[0]
    if (found) asked[kind] = found
  }
  const amountOf = (id: Id) => policy?.terms?.find((term): term is Amount => term.id === `${id}-amount` && term.type === 'money')
  return { asked, own: ways.filter((way) => !Object.values(asked).includes(way)), amountOf }
}

/** The month they are paid in once a year, as it was typed: "March", or "the first week of spring", with no "in" before it. */
export const monthSaid = (answers: Answers): string => phrase(answers.text('month').trim().replace(/^in\s+/i, ''))

/** Each way there is, as it was answered: once a year where nothing was. With any that the group added itself, as each quarter, which is not asked and stays. */
export const waysFrom = (answers: Answers, known: Pick<Handbook, 'policies'>): Way[] => {
  const { asked, own, amountOf } = theirsIn(known)
  const several = answers.several('ways') as Asked[]
  const picked: readonly Asked[] = several.length === 0 && own.length === 0 ? ['yearly'] : several
  const said = monthSaid(answers)
  const month = MONTHS.find((each) => each === said.toLowerCase())
  const season = monthsBetween(answers.choice('season-from') as Month, answers.choice('season-to') as Month)
  const when: Record<Asked, Schedule> = {
    yearly: { every: 1, unit: 'year', ...(month ? { months: [month] } : {}) },
    monthly: { every: 1, unit: 'month' },
    season: { every: 1, unit: 'month', ...(season.length < MONTHS.length ? { months: season } : {}) },
  }
  // What all of it comes to at once is not asked, and is less in some: it stays.
  const partOf = (kind: Asked): number => (kind === 'yearly' ? ((asked.yearly && amountOf(asked.yearly.id)?.value) ?? 0) : answers.number(`${kind}-amount`))
  // One that was there and is as it was stays, whatever else there is: a small plot can pay $5 every month, and a large one $10.
  const stays = (kind: Asked): boolean => asked[kind] !== undefined && isSame(asked[kind].value, when[kind])
  // Any other is said once: every month from January to December is each month, and one of their own can say it already. Unless it comes to something else.
  const isSaid = (kind: Asked, value: Schedule, amount: number): boolean => isSame(value, when[kind]) && (partOf(kind) === 0 || partOf(kind) === amount)
  const wanted = ASKED.filter((kind) => picked.includes(kind)).filter(
    (kind, at, all) => stays(kind) || !(all.slice(0, at).some((other) => isSaid(kind, when[other], partOf(other))) || own.some(({ id, value }) => isSaid(kind, value, amountOf(id)?.value ?? 0)))
  )
  const taken = [...own, ...wanted.flatMap((kind) => asked[kind] ?? [])].map(({ id }) => id)
  return [
    ...wanted.map((kind): Way => {
      const there = asked[kind]
      const id = there?.id ?? idFrom(kind, taken)
      // Called what the group calls it, for as long as it is when it was.
      const labels = labelsOf(kind, when[kind])
      const term = there && isSame(there.value, when[kind]) ? there : (routine(id, labels.way, when[kind]) as ScheduleTerm)
      const theirs = there && amountOf(id)
      const called = theirs && !Object.values(PARTS).includes(theirs.label) ? theirs.label : labels.amount
      const value = partOf(kind)
      return {
        term,
        ...(value > 0 ? { amount: { id: `${id}-amount`, label: called, type: 'money', value } } : {}),
        ...(kind === 'yearly' && !month ? { said } : {}),
      }
    }),
    ...own.map((term): Way => {
      const amount = amountOf(term.id)
      return { term, ...(amount ? { amount } : {}) }
    }),
  ]
}

const inParts = ({ term }: Way): boolean => isInParts(term.value)

/** Whether somebody pays once a year, and whether somebody pays in parts. */
export const kindsOf = (ways: readonly Way[]): { yearly: boolean; parts: boolean } => ({ yearly: ways.some((way) => !inParts(way)), parts: ways.some(inParts) })

/** When those who pay all at once do: "March", "March or May", or as the group says it. */
export const onceIn = (ways: readonly Way[], answers: Answers): string => {
  const once = ways.filter((way) => !inParts(way)).flatMap(({ term, said }) => said ?? (term.value.months ?? []).map((month) => MONTH_NAMES[month]))
  return once.length > 0 ? listInEnglish([...new Set(once)], 'or') : monthSaid(answers)
}

/** Whether there is anything to ask of each member, or to tell them, on how they pay: with one way, all at once, the month says it. */
export const takesAsking = (ways: readonly Way[]): boolean => ways.length > 1 || kindsOf(ways).parts || ways.some(({ amount }) => amount !== undefined)

/** Whether how they are paid is written: where an app can read something of it, and wherever the group has said so already. */
export const isWritten = (ways: readonly Way[], known: Pick<Handbook, 'policies'>): boolean => takesAsking(ways) || ways.some(({ term }) => term.value.months !== undefined) || standardsIn(known).has(DUES_PAYMENT)

/** Whether too little was said of how anybody can pay: nothing ticked, and no way of the group's own; or once a year, and no month, where the group's documents have one that cannot be read. */
export const saysNoWay = (answers: Answers, known: Pick<Handbook, 'policies'>): boolean => {
  const ways = answers.several('ways')
  return ways.length === 0 ? theirsIn(known).own.length === 0 : ways.includes('yearly') && monthSaid(answers) === ''
}

/** Said of when, as a label begins: "each quarter", "Every other month", "once a year". Not "Every member who can". */
const SAYS_WHEN = new RegExp(`^(?:(?:each|every)(?: (?:other|second|third|fourth|sixth|two|three|four|six|\\d+(?:st|nd|rd|th)?))?|(?:once|twice) (?:an?|each|every|per)) (?:years?|months?|quarters?|weeks?|seasons?|spring|summer|autumn|fall|winter|${MONTHS.join('|')})(?![\\p{L}\\d'’-])`, 'iu')

/** "$5 each quarter", in the words the group has for it; and by the months it is in, where those are not when it is. */
const inTheirOwn = (label: string, value: Schedule, amount: string | undefined): string => {
  const [when, called] = [scheduleInEnglish(value), label.trim().replace(/[.:]+$/, '')]
  const priced = (words: string) => (amount === undefined ? words : `${amount} ${words}`)
  if (SAYS_WHEN.test(called)) return priced(called.replace(/^\p{L}/u, (first) => first.toLowerCase()))
  // Called what the template calls one: which of two such it is, only its months say.
  return called === '' || Object.values(LABELS).includes(called) ? priced(when) : `${called} (${priced(when)})`
}

/** The ways to pay of the group's own, which its questions cannot say, and which stay whatever they are answered: each in a few words, to be said over them. */
export const waysBesides = (handbook: Handbook): string[] => {
  const { own, amountOf } = theirsIn(handbook)
  return own.map(({ id, label, value }) => {
    const amount = amountOf(id)?.value
    return inTheirOwn(label, value, amount === undefined ? undefined : moneyInEnglish(amount, handbook.organization.currency))
  })
}

/** The one place that says how the dues are paid, with each way as a program reads it. */
export const howDuesArePaid = (ways: readonly Way[]): StatementPolicy => {
  const said = ways.map(({ term, amount, said }) =>
    isInParts(term.value) ? `{${term.id}}, in ${amount === undefined ? 'equal parts' : `parts of {${amount.id}}`}` : `{${term.id}}, ${said ? `in ${said}, ` : ''}all at once${amount === undefined ? '' : ` for {${amount.id}}`}`
  )
  const { yearly, parts } = kindsOf(ways)
  const which = ways.filter(inParts).length > 1 ? 'says so, and which way,' : 'says so'
  return {
    id: HOW_THEY_ARE_PAID,
    title: 'How the dues are paid',
    topic: 'money',
    kind: 'statement',
    purpose: parts ? 'So that everybody can pay in a way that they can manage, and knows when.' : 'So that everybody knows when to pay.',
    text: [
      `Dues are paid ${said.length > 2 ? `${said.slice(0, -1).join('; ')}; or ${said.at(-1)}` : said.join(', or ')}.`,
      ...(parts && yearly ? [`Whoever pays in parts ${which} before the first is due.`] : parts && ways.length > 1 ? ['Each member says which way before the first part is due.'] : []),
      ...(parts ? ['A part is due by the end of its month.'] : []),
    ].join(' '),
    terms: ways.flatMap(({ term, amount }): Term[] => [term, ...(amount ? [amount] : [])]),
  }
}

const isAmount = (term: Term): term is Amount => term.id === 'amount' && term.type === 'money'

/**
 * What the dues are, as it was answered: the group's own statement with the
 * amount changed in it, or the template's, without what the rest of this one
 * says. Nothing where they answered none, where theirs names no amount to
 * change, and where theirs says it already: that is whoever's wrote it.
 */
export const whatDuesAre = (answers: Answers, known: Known): StatementPolicy[] => {
  const value = answers.number(A_YEAR)
  if (value <= 0) return []
  const theirs = standardsIn(known).get(WHAT_DUES_ARE)
  if (!theirs) {
    // A rule of theirs under that name, on something else.
    if (Object.hasOwn(known.policies, DUES.id)) return []
    const text = DUES.text.replace(WHEN_THEY_ARE_PAID, '').replace(JOINING_LATER, '')
    return [{ ...DUES, purpose: 'So every member knows what they pay for a year.', text, terms: DUES.terms!.filter(isAmount).map((term) => ({ ...term, value })) }]
  }
  const asked = known.written?.[pathOf('policies', theirs.id)]?.by === `starter:${COLLECTING}`
  if (theirs.kind !== 'statement' || yearsDues(known) === undefined || (yearsDues(known) === value && !asked)) return []
  return [{ ...theirs, terms: theirs.terms!.map((term) => (isAmount(term) ? { ...term, value } : term)) }]
}

/** What each question would be answered by what there is on the dues: the amount, and how they are paid. */
export const duesSaid = (handbook: Handbook): Said => ({ [A_YEAR]: String(yearsDues(handbook) ?? 0), ...waysSaid(handbook) })

/** When they are paid once a year, as a statement of ours says it in the group's words: "every year, in the first week of spring, all at once". */
const saidOf = ({ text }: Pick<StatementPolicy, 'text'>, id: Id): string => new RegExp(`\\{${id}\\}, in ([^,.;]+), all at once`).exec(text)?.[1] ?? ''

/** What the answers to its questions are kept under: see `saidAs`. */
const SAID_AS: Id = `example-${COLLECTING}`

/**
 * What its questions would be answered by the statement there is on how the
 * dues are paid, whatever was answered before: somebody has changed it since,
 * or it was never written from them. Nothing where it is as they wrote it,
 * and the answers say all of it. Where there is none yet, the month is the one
 * the rule for collecting them has by now; or, where nobody has answered them
 * either, the one the year has the dues renewed in. Empty where the documents
 * say when, and not so that it can be read, or say none: that is asked for,
 * and never guessed.
 */
export const waysSaid = (handbook: Handbook): Said => {
  const theirs = waysToPay(handbook)
  if (!theirs) {
    const inTheYear = saidFor(handbook, SAID_AS) ? undefined : monthInTheYear(handbook, 'dues')
    const month = collectedSince(handbook) ?? (inTheYear && MONTH_NAMES[inTheYear])
    return month === undefined ? {} : { month }
  }
  if (isAsAnswered(handbook, theirs.policy)) return {}
  const { asked, amountOf } = theirsIn(handbook)
  const { yearly } = asked
  const month = yearly?.value.months?.[0]
  const ends = asked.season && endsOf(someMonths(asked.season.value)!)
  return {
    ways: ASKED.filter((kind) => asked[kind] !== undefined),
    ...(yearly ? { month: month ? MONTH_NAMES[month] : theirs.policy.kind === 'statement' ? saidOf(theirs.policy, yearly.id) : '' } : {}),
    ...(ends ? { 'season-from': ends[0], 'season-to': ends[1] } : {}),
    ...Object.fromEntries((['monthly', 'season'] as const).map((kind) => [`${kind}-amount`, String((asked[kind] && amountOf(asked[kind].id)?.value) ?? 0)])),
  }
}

/**
 * Changes `handbook`: what the dues are says no more what is said here, when
 * they are paid and what a newcomer pays. Only where it says it as the
 * template does: in the group's own words, they are told of it instead
 * (`dues-ways.ts`).
 */
export const saidOnce = (handbook: Handbook): void => {
  const dues = standardsIn(handbook).get(WHAT_DUES_ARE)
  if (dues?.kind !== 'statement' || isFixed(handbook, { kind: 'policies', id: dues.id })) return
  const left = duesAlone(dues, handbook)
  if (left === dues) return
  const path = pathOf('policies', dues.id)
  const note = handbook.written?.[path]
  const asWritten = note?.digest === digestOfThing(dues)
  handbook.policies[dues.id] = left
  if (note && asWritten) handbook.written = { ...handbook.written, [path]: { ...note, digest: digestOfThing(left) } }
}
