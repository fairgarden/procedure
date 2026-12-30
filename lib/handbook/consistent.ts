import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { BUILTINS } from '@fairgarden/policy'
import { askingLess, asksBeside, type AskingLess } from './asking-less.ts'
import { withAsks, type Asking } from './asks.ts'
import { actingFor, calledIn } from './between-meetings.ts'
import { decidingName } from './bodies.ts'
import { budgetsOf } from './budget.ts'
import { possessive } from './calling.ts'
import { actingIn, meetingBefore, NEVER_TAKEN, waitingFor, type Acting } from './coming-up.ts'
import { capitalize, listInEnglish, lowerFirst, monthName, shareName } from './english.ts'
import { memoryFor } from './evaluate.ts'
import { inconsistenciesOf } from './inconsistencies.ts'
import { monthsMetBy } from './meeting-days.ts'
import { idFrom, MONTHS, namespaceOf, policiesIn, termValue, type AgendaKind, type Handbook, type Id, type Inconsistency, type MeetingBody, type Month, type NotedFrom, type Origin, type Policy } from './model.ts'
import { ownPolicies, ownStandards } from './standards.ts'
import { heldAgainst, saidOn, SUBJECTS, type HeldAgainst } from './subjects.ts'
import { businessOf } from './the-year.ts'

/**
 * Where an organization's policies say two things that cannot both be: the
 * bylaws elect the officers in May, and the year has the election in January.
 *
 * What does not agree is worked out in one place, `rules/consistent.rego`,
 * which goes by the standards that policies answer, by what each line of an
 * agenda says it is about, and by what they settle. Here is what it is asked
 * with, and what each of its findings is in words: the same on a draft's
 * pages, on the home page, where a policy is kept up to date, in `handbook
 * check`, and to an AI agent. Nothing is stopped by any of them, and one that
 * a group has noted is not found again while what it noted is so.
 *
 * All of those ask by `compare`, and each says what the organizations that
 * these documents follow ask for: a finding can be about that, and one place
 * that left it out would not know what another shows. What could not be held
 * against anything comes with the rest, since "nothing was found" is only so
 * of what was compared: in words in `compared.ts`.
 *
 * The checks that read a policy by itself are in `structure.ts`; two policies
 * asked the same thing are in `overlaps.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export const FINDINGS = ['election-month', 'nominations-rule', 'nominations-month', 'nominations-late', 'election-after-term', 'budget-late', 'dues-month', 'report-not-asked-month', 'nobody-meets', 'met-after-all', 'bylaws-ask-less'] as const
export type FindingKind = (typeof FINDINGS)[number]

/** One of them, as the Rego has it: facts, and no words. */
export interface Finding {
  id: FindingKind
  /** The policies that do not agree: the one that comes first, where one does, and then the one it is `in`. */
  policies: Id[]
  /** Where it is put right, as a rule: the policy, and the line of its agenda. */
  in: Id
  routine: Id
  line: Id
  /** What an agenda calls it. */
  title: string
  as: AgendaKind
  body: MeetingBody
  /** What the other policy says: the month it has, or the months that are missing. */
  says?: Month[]
  /** The months it is about, of those that this one has. */
  months?: Month[]
  /** Of nominations: the last month with a meeting before the election. */
  by?: Month
  /** Of terms: how many years one is, and how many it is from one election to the next. */
  years?: number
  every?: number
  /** Of changing the bylaws: what the numbers for that ask. */
  asked?: string
  /** Whoever asks for a report, or has the fiscal year that binds this one. */
  of?: Pick<Origin, 'id' | 'name'>
}

/** What is held against something, by what it is about; and `year`, where there is no year to hold anything against. */
export const MATTERS = ['election', 'nominations', 'term', 'budget', 'dues', 'reports', 'meetings', 'bylaws', 'year'] as const
export type Matter = (typeof MATTERS)[number]

/**
 * Something that could not be compared, and why: a policy is about it and
 * names no month (`unread`); nothing in the year says that it is about it
 * (`no-line`), or no policy is (`no-rule`), as where whoever asks for reports
 * names no month for them; the election in the year need not be the officers'
 * (`others`); nobody says in which months a body meets (`no-months`); or an
 * organization's documents are not at hand (`not-here`).
 */
export interface Uncompared {
  about: Exclude<Matter, 'bylaws'>
  /** What a line of the year would have to be `about` to be compared: nothing, of what any line is held against. */
  standard?: string
  why: ('unread' | 'no-line' | 'no-rule' | 'others' | 'no-months' | 'not-here')[]
  policies: Id[]
  /** Whose reports, and in which months they are wanted, where that is known. */
  of?: Pick<Origin, 'id' | 'name'>
  says?: Month[]
  /** Whose meetings. */
  body?: MeetingBody
}

/** What came of holding an organization's documents against one another. */
export interface Comparison {
  /** What does not go together, but for what the organization has noted. */
  findings: Finding[]
  /** How many it has noted, of what is so still. */
  noted: number
  /** What was held against something. */
  compared: Matter[]
  uncompared: Uncompared[]
  /** The rules could not be asked: nobody knows whether anything goes together. */
  failed?: true
}

const ownRule = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
/** A record as the bundle has it: each of its parts is a rule. See `records.ts`. */
const asRecord = (record: object): Record<string, unknown> => Object.fromEntries(Object.entries(record).flatMap(([key, value]) => (value === undefined ? [] : [[ownRule(key), value]])))

const settledBy = ({ terms = [] }: Policy) => Object.fromEntries(terms.map((term) => [term.id, termValue(term)]))

/**
 * The documents as the Rego reads them: what the bundle that every service
 * runs would have of them, without compiling it. Only the organization's own:
 * what those it follows say is for them to settle.
 */
export const dataOf = (handbook: Handbook): Record<string, unknown> => {
  const own = Object.values(ownPolicies(handbook))
  const business = businessOf(handbook)
  const { tenants: _tenants, ...organization } = handbook.organization
  const org: Record<string, { policies: Record<string, { decision: { terms: unknown } }> }> = {}
  for (const [standard, policy] of ownStandards(handbook)) {
    const [, area, name] = /^([a-z]+)\.fairgarden\.org\/policies\/([a-z0-9-]+)$/.exec(standard) ?? []
    if (area && area !== 'authorities') ((org[area] ??= { policies: {} }).policies[name] = { decision: { terms: settledBy(policy) } })
  }
  return {
    handbook: {
      [namespaceOf(handbook.organization)]: {
        organization: { ...asRecord(organization), origins: Object.values(handbook.origins) },
        positions: Object.fromEntries(Object.entries(handbook.positions).map(([id, position]) => [id, asRecord(position)])),
        committees: Object.fromEntries(Object.entries(handbook.committees).map(([id, committee]) => [id, asRecord(committee)])),
        inconsistencies: { list: handbook.inconsistencies ?? [] },
        policies: Object.fromEntries(own.map((policy) => [policy.id, { terms: settledBy(policy), ...(business.has(policy.id) ? { agenda: { title: policy.title || policy.id, lines: business.get(policy.id) } } : {}) }])),
      },
    },
    org: { fairgarden: org },
  }
}

/** What the Rego is told beside the documents. */
export interface Input extends HeldAgainst {
  /** Organizations that they follow, whose documents nobody has here. */
  not_here: Id[]
  /** The policy that says in words how the bylaws change, and what of the numbers for that it asks less of. */
  bylaws?: AskingLess
}

export const inputOf = (handbook: Handbook, asking: readonly Asking[]): Input => {
  const bylaws = askingLess(handbook)
  return {
    ...heldAgainst(handbook),
    not_here: Object.values(handbook.origins).flatMap(({ kind, id, holds }) => (kind === 'parent' && !holds && !asking.some((one) => one.id === id) ? [id] : [])),
    ...(bylaws ? { bylaws } : {}),
  }
}

type Rules = (data: Record<string, unknown>, input: Input) => unknown

/** The running service has it from its build, and may have no compiler. Everything else compiles it from the Rego itself, so that it is never older than that. */
const wasmOf = async (): Promise<Uint8Array> => {
  // Where `built.ts` leaves it: a literal path from the project's root, so the bundler keeps the folder with the server.
  if (process.env.NEXT_RUNTIME) return new Uint8Array(await readFile(path.join(process.cwd(), '.handbook', 'consistent.wasm')))
  const { compileRules } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ './consistent-rules.ts')
  return compileRules()
}

let rules: Promise<Rules> | undefined
const loadRules = (): Promise<Rules> =>
  (rules ??= wasmOf()
    .then(async (wasm): Promise<Rules> => {
      const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
      return (data, input) => {
        policy.setData(data)
        return (policy.evaluate(input) as { result?: unknown }[])[0]?.result
      }
    })
    .catch((error: unknown) => {
      rules = undefined
      throw error
    }))

/** Whom or what one is about, of those about the same thing. */
const whose = ({ of, body, standard }: Uncompared): string => of?.name ?? body ?? standard ?? ''

const inYear = (finding: Finding): number => MONTHS.indexOf((finding.months ?? finding.says ?? [])[0])

/** The order they are told in: of the year's policies, and of the year. */
const inOrder = (places: readonly Id[], findings: readonly Finding[]): Finding[] =>
  findings.toSorted(
    (one, other) =>
      places.indexOf(one.in) - places.indexOf(other.in) ||
      inYear(one) - inYear(other) ||
      FINDINGS.indexOf(one.id) - FINDINGS.indexOf(other.id) ||
      (keyOf(one) < keyOf(other) ? -1 : 1)
  )

/** As the Rego answers, by each organization that the documents are of: here one. */
type Compared = Omit<Comparison, 'failed'>

/**
 * An organization's own documents held against one another, and against what
 * the organizations that it follows ask of it. Those come in `asking`: the
 * documents by themselves only name them, and whoever cannot have one says so
 * by leaving it out.
 */
export const compare = async (handbook: Handbook, asking: readonly Asking[]): Promise<Comparison> => {
  const whole = withAsks(handbook, asking)
  let of: Compared
  try {
    of = ((await loadRules())(dataOf(whole), inputOf(whole, asking)) as Record<string, Compared>)[namespaceOf(whole.organization)]
    if (!of) throw new Error('they had no answer')
  } catch (error) {
    // Nothing is stopped by what this finds, so nothing is by its not being there either: but it is said.
    console.error('[procedure] the policies could not be held against one another', error)
    return { findings: [], noted: 0, compared: [], uncompared: [], failed: true }
  }
  const { findings, noted, compared, uncompared } = of
  return {
    findings: inOrder([...businessOf(whole).keys()], findings),
    noted,
    compared: MATTERS.filter((matter) => compared.includes(matter)),
    uncompared: uncompared.toSorted((one, other) => MATTERS.indexOf(one.about) - MATTERS.indexOf(other.about) || (whose(one) < whose(other) ? -1 : 1)),
  }
}

/** What tells one from another, in one set of documents. */
export const keyOf = ({ id, in: at, routine, line, of }: Finding): string => [id, at, routine, line, ...(of ? [of.id] : [])].join('/')

/*
 * In words.
 */

/** What does not agree, and what can be done about it, a sentence or two each. */
export interface FindingWords {
  what: string
  todo: string
}

const inBylaws = ({ bylaws }: Handbook, policy: Id): boolean => bylaws.articles.some(({ sections }) => sections.some((section) => policiesIn(section).includes(policy)))

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const inYears = (count: number) => `${COUNTS[count] ?? count} ${count === 1 ? 'year' : 'years'}`

const all = (months: readonly Month[], word: 'and' | 'or' = 'and') => listInEnglish(MONTHS.filter((month) => months.includes(month)).map(monthName), word)

/** Whoever can take it in those months, each with its own where they are two, or `always`: "the board in February, and the executive committee in November". */
const giveTo = (takers: readonly { by: Acting; months: Month[] }[], always = false): string =>
  takers.length === 1 && !always ? lowerFirst(takers[0].by.who) : listInEnglish(takers.map(({ by, months }) => `${lowerFirst(by.who)} in ${all(months)}`), 'and')

/** Of a finding about an election, whatever its line is called: what the rule on that election says. */
const electionSaid = (handbook: Handbook, { in: at, routine, line }: Finding) => {
  const about = businessOf(handbook).get(at)?.find((one) => one.routine === routine && one.id === line)?.about
  return about !== undefined && (SUBJECTS.election as readonly string[]).includes(about) ? saidOn(handbook, about) : undefined
}

/** Something before a body that doesn't meet in its month: when it would come up instead, and who could have it. */
const withoutMeeting = (handbook: Handbook, finding: Finding, only: readonly Month[] | undefined): FindingWords => {
  const { as, body, months = [] } = finding
  const { who, many } = calledIn(handbook, body)
  const met = monthsMetBy(handbook, body) ?? MONTHS
  const missed = only ? months.filter((month) => only.includes(month)) : months
  const untilOf = (some: readonly Month[]) => listInEnglish(waitingFor(met, some).map(({ until }) => monthName(until)), 'and')
  const until = untilOf(missed)
  const what = `${who} ${many ? 'don’t' : 'doesn’t'} meet in ${all(missed, 'or')}. It would wait until ${until}.`
  const said = electionSaid(handbook, finding)
  const [set, another] = said?.months ?? []
  if (said && set && !another && missed.includes(set) && inBylaws(handbook, said.policy)) return { what, todo: `Your bylaws say ${monthName(set)}. Meet then as well, or change what they say.` }
  // People are nominated before the election, and not after.
  const before = as === 'nominations' ? meetingBefore(met, missed[0]) : undefined
  const to = before ? monthName(before) : until
  const { takers, nobody } = body === 'membership' && !NEVER_TAKEN.includes(as) ? actingIn(actingFor(handbook), missed) : { takers: [], nobody: [] }
  if (takers.length === 0) return { what, todo: `Move it to ${to}.` }
  const deciding = as === 'motion' ? `, where your documents let ${takers.length > 1 ? 'them' : 'it'} decide that` : ''
  // A month in which nobody else meets either has only the other way out.
  if (nobody.length > 0) return { what, todo: `Give it to ${giveTo(takers, true)}${deciding}. Nobody meets in ${all(nobody, 'or')}: move that one to ${untilOf(nobody)}.` }
  return { what, todo: `Give it to ${giveTo(takers)}${deciding}, or move it to ${to}.` }
}

/**
 * A report that somebody asks for in months in which there is none: in those
 * with a meeting, one is added, or they all start from another month; in
 * those without, whoever meets then can have it; and where nobody does, only
 * whoever asks for it can say that another month will do.
 */
const reportAdvice = (handbook: Handbook, { body, says = [], of }: Finding): string => {
  const met = monthsMetBy(handbook, body) ?? MONTHS
  const held = says.filter((month) => met.includes(month))
  const missed = says.filter((month) => !met.includes(month))
  if (missed.length === 0) return `Start the reports in a month that has ${says.length > 1 ? 'those' : 'that one'} among them, or add ${says.length > 1 ? 'them' : 'one'}.`
  const { takers, nobody } = body === 'membership' ? actingIn(actingFor(handbook), missed) : { takers: [], nobody: missed }
  const until = listInEnglish(waitingFor(met, nobody).map(({ until: to }) => monthName(to)), 'and')
  return [
    held.length > 0 ? `Add one for ${all(held)}.` : '',
    takers.length > 0 ? `Give one to ${giveTo(takers, true)}.` : '',
    nobody.length > 0 ? `Nobody meets in ${all(nobody, 'or')}: ask ${of?.name ?? 'them'} whether ${until} will do, or meet then as well.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * One finding as somebody reads it. With `only`, of those months alone, for
 * where the year is read month by month.
 */
export const wordsOf = (handbook: Handbook, finding: Finding, only?: readonly Month[]): FindingWords => {
  const { id, policies, in: at, body, says = [], months = [], by, years = 1, every = 1, of } = finding
  const [first] = policies
  const titled = (policy: Id) => `“${handbook.policies[policy]?.title || policy}”`
  const isFirst = inBylaws(handbook, first)
  const it = titled(at)
  const them = isFirst ? 'Your bylaws' : titled(first)
  /** Of two that are to be made one, the bylaws come first; of two others, either can. */
  const same = (move: string) => (isFirst ? `Your bylaws come first: ${lowerFirst(move)}, or change what they say.` : `${move}, or change ${titled(first)}.`)
  const has = isFirst ? 'have' : 'has'
  /** A rule that names two months for something that is once a year means either. */
  const either = all(says, 'or')
  switch (id) {
    case 'election-month':
      return { what: `${isFirst ? 'Your bylaws hold' : `${them} holds`} the election in ${either}. ${it} has it in ${all(months)}.`, todo: same(`Move it to ${either} in ${it}`) }
    case 'nominations-month':
      return {
        what: `${isFirst ? 'Your bylaws hold' : `${them} holds`} the election in ${all(says)}. ${it} has the nominations in ${all(months)}.`,
        todo: `Move them to ${by ? monthName(by) : 'the meeting before it'}, so that everybody has time to think, and nobody is nominated for an election that has been.`,
      }
    case 'nominations-rule':
      return { what: `${them} ${has} the nominations in ${either}. ${it} has them in ${all(months)}.`, todo: same(`Move them to ${either} in ${it}`) }
    case 'nominations-late': {
      const before = meetingBefore(monthsMetBy(handbook, body) ?? MONTHS, says[0])
      const others = policies.slice(1)
      return {
        what: `${others.length > 0 ? listInEnglish(others.map(titled), 'and') : it} ${others.length > 1 ? 'have' : 'has'} the election in ${all(says)}. ${others.length > 0 ? it : 'It'} has the nominations in ${all(months)}, once it has been.`,
        todo: `Move them to ${before ? monthName(before) : 'the meeting before it'}, so that nobody is nominated for an election that has been.`,
      }
    }
    case 'election-after-term':
      return { what: `${them} ${has} an officer serve ${inYears(years)}. ${it} has an election only every ${inYears(every)}.`, todo: same(`Have the election every ${years === 1 ? 'year' : inYears(years)} in ${it}`) }
    case 'budget-late': {
      const starts = says[0]
      const before = meetingBefore(monthsMetBy(handbook, body) ?? MONTHS, starts)
      const year = of ? `${capitalize(possessive(of.name))} fiscal year begins in ${monthName(starts)}, and yours with it.` : policies.length > 1 && budgetsOf(handbook).some(({ policy }) => policy === first) ? `Your fiscal year begins in ${monthName(starts)}, as ${them} does.` : `Your fiscal year begins in ${monthName(starts)}.`
      return { what: `${year} ${it} has the budget for it voted on in ${all(months)}, once it has begun.`, todo: `Move it to ${before ? `${monthName(before)}, the last meeting before that` : `a month before ${monthName(starts)}`}.` }
    }
    case 'dues-month':
      return { what: `${them} ${has} the dues paid in ${all(says)}. ${it} has them renewed in ${all(months)}.`, todo: same(`Move it to ${either} in ${it}`) }
    case 'report-not-asked-month':
      return { what: `${of?.name ?? 'An organization you are a part of'} wants a report on the money in ${all(says)}. ${it} has none then.`, todo: reportAdvice(handbook, finding) }
    case 'nobody-meets':
      return withoutMeeting(handbook, finding, only)
    case 'met-after-all': {
      const { who, many } = calledIn(handbook, 'membership')
      const those = only ? months.filter((month) => only.includes(month)) : months
      return { what: `${who} ${many ? 'meet' : 'meets'} in ${all(those)} now. It still goes to ${decidingName(handbook, body)} then.`, todo: `Give it to ${lowerFirst(who)}, or leave it as it is.` }
    }
    case 'bylaws-ask-less': {
      // Only a time can come to the same by something else, such as two more meetings.
      const [what, beside, decide] = [numbersAsk(handbook, finding, it), finding.line === 'notice' ? asksBeside(handbook, at) : [], 'Decide which of the two is right, and change the other. Until then, a change is held to both.']
      if (beside.length === 0) return { what, todo: decide }
      return { what: `${what} But it says as well: ${beside.join(' ')}`, todo: `If that comes to the same, note it, and leave both as they are. Otherwise, ${lowerFirst(decide)}` }
    }
  }
}

/** The same on one line, for a check or an agent: with what it is about. */
export const findingInEnglish = (handbook: Handbook, finding: Finding): string => {
  const { what, todo } = wordsOf(handbook, finding)
  return `${finding.title}: ${what} ${todo}`
}

/** What the numbers for changing the bylaws ask, and that a policy on the same asks for less. */
const numbersAsk = (handbook: Handbook, { line }: Finding, it: string): string => {
  const { noticeDays, votes, quorum, consent = '' } = handbook.bylaws.changes
  const { who } = calledIn(handbook, 'membership')
  switch (line) {
    case 'notice':
      return `“${CHANGING}” has a change in front of ${lowerFirst(who)} for ${noticeDays} ${noticeDays === 1 ? 'day' : 'days'} before they vote. ${it} doesn’t ask for that much time.`
    case 'quorum':
      return `“${CHANGING}” has the vote count when at least ${shareName(quorum!.numerator, quorum!.denominator)} of those entitled to vote take part. ${it} would have it count with fewer.`
    case 'consent':
      return `“${CHANGING}” has ${consent} agree to a change as well, in writing. ${it} doesn’t ask for that.`
    default:
      return `“${CHANGING}” takes ${votes.atLeast ? 'at least' : 'more than'} ${shareName(votes.numerator, votes.denominator)} of ${votes.of === 'present' ? 'the members present' : 'the votes cast'}. ${it} would have a change pass with fewer.`
  }
}
/** What the numbers are called, where they are printed with the bylaws. */
const CHANGING = 'How the bylaws change'

/** What a group would have to decide, of each. */
const QUESTIONS: Record<FindingKind, string> = {
  'election-month': 'In which month is the election?',
  'nominations-rule': 'In which month are people nominated?',
  'nominations-month': 'When is it said who is up for election?',
  'nominations-late': 'When is it said who is up for election?',
  'election-after-term': 'How long does an officer serve, and how often is there an election?',
  'budget-late': 'When is the budget voted on?',
  'dues-month': 'When are the dues paid?',
  'report-not-asked-month': 'In which months is there a report on the money?',
  'nobody-meets': 'Who takes it in a month without a meeting?',
  'met-after-all': 'Who takes it, now that there is a meeting?',
  'bylaws-ask-less': 'What does it take to change the bylaws?',
}

/** Which finding it is, and what is so in it, for a note that is made of it. What could be done is no part of that. */
export const notedFrom = ({ id, in: at, routine, line, of, says, months, years, every, asked }: Finding): NotedFrom => ({
  ...{ id, in: at, routine, line },
  ...(of ? { of: of.id } : {}),
  ...(says ? { says } : {}),
  ...(months ? { months } : {}),
  ...(years === undefined ? {} : { years }),
  ...(every === undefined ? {} : { every }),
  ...(asked === undefined ? {} : { asked }),
})

/**
 * One of them as an inconsistency to resolve later, for a group that can't
 * settle it now. It says which finding it was made of, so that one is not
 * found again while the months or the numbers are those: it is among what is
 * noted. Anything else is found, whatever else the note names.
 */
export const noteOf = (handbook: Handbook, finding: Finding): Inconsistency => {
  const { what, todo } = wordsOf(handbook, finding)
  return {
    id: idFrom(finding.title, inconsistenciesOf(handbook).map((noted) => noted.id)),
    title: finding.title,
    question: QUESTIONS[finding.id],
    says: `${what} ${todo}`,
    policies: finding.policies,
    finding: notedFrom(finding),
  }
}
