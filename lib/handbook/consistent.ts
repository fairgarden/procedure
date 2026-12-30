import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { BUILTINS } from '@fairgarden/policy'
import { actingFor, calledIn } from './between-meetings.ts'
import { decidingName } from './bodies.ts'
import { actingIn, meetingBefore, NEVER_TAKEN, waitingFor, type Acting } from './coming-up.ts'
import { listInEnglish, lowerFirst, monthName } from './english.ts'
import { memoryFor } from './evaluate.ts'
import { inconsistenciesOf } from './inconsistencies.ts'
import { holderOf } from './inherit.ts'
import { monthsMetBy } from './meeting-days.ts'
import { idFrom, MONTHS, namespaceOf, policiesIn, termValue, type AgendaKind, type Handbook, type Id, type Inconsistency, type MeetingBody, type Month, type Policy } from './model.ts'
import { standardsIn } from './standards.ts'
import { businessOf } from './the-year.ts'

/**
 * Where an organization's policies say two things that cannot both be: the
 * bylaws elect the officers in May, and the year has the election in January.
 *
 * What does not agree is worked out in one place, `rules/consistent.rego`,
 * which goes by the standards that policies answer and by what they settle.
 * Here is what it is asked with, and what each of its findings is in words:
 * the same on a draft's pages, on the home page, where a policy is kept up to
 * date, in `handbook check`, and to an AI agent. Nothing is stopped by any of
 * them, and what a group has noted as an inconsistency is not found again.
 *
 * The checks that read a policy by itself are in `structure.ts`; two policies
 * asked the same thing are in `overlaps.ts`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export const FINDINGS = ['election-month', 'nominations-month', 'election-after-term', 'budget-late', 'dues-month', 'report-not-asked-month', 'nobody-meets', 'met-after-all'] as const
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
  /** Whoever asks for a report. */
  of?: Id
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
  const own = Object.values(handbook.policies).filter(({ id }) => !holderOf(handbook, { kind: 'policies', id }))
  const business = businessOf(handbook)
  const { tenants: _tenants, ...organization } = handbook.organization
  const org: Record<string, { policies: Record<string, { decision: { terms: unknown } }> }> = {}
  for (const [standard, policy] of standardsIn(handbook)) {
    const [, area, name] = /^([a-z]+)\.fairgarden\.org\/policies\/([a-z0-9-]+)$/.exec(standard) ?? []
    if (area && area !== 'authorities' && own.includes(policy)) ((org[area] ??= { policies: {} }).policies[name] = { decision: { terms: settledBy(policy) } })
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

type Asking = (data: Record<string, unknown>) => unknown

/** The running service has it from its build, and may have no compiler. Everything else compiles it from the Rego itself, so that it is never older than that. */
const wasmOf = async (): Promise<Uint8Array> => {
  // Where `built.ts` leaves it: a literal path from the project's root, so the bundler keeps the folder with the server.
  if (process.env.NEXT_RUNTIME) return new Uint8Array(await readFile(path.join(process.cwd(), '.handbook', 'consistent.wasm')))
  const { compileRules } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ './consistent-rules.ts')
  return compileRules()
}

let asking: Promise<Asking> | undefined
const askRules = (): Promise<Asking> =>
  (asking ??= wasmOf()
    .then(async (wasm): Promise<Asking> => {
      const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
      return (data) => {
        policy.setData(data)
        return (policy.evaluate({}) as { result?: unknown }[])[0]?.result
      }
    })
    .catch((error: unknown) => {
      asking = undefined
      throw error
    }))

const inYear = (finding: Finding): number => MONTHS.indexOf((finding.months ?? finding.says ?? [])[0])

/** Everything in an organization's own documents that does not go together, in the order of its policies and of the year. */
export const findingsIn = async (handbook: Handbook): Promise<Finding[]> => {
  const business = businessOf(handbook)
  // Each is about something the year brings to a meeting: with nothing of that, there is nothing to ask.
  if (business.size === 0) return []
  let found
  try {
    found = (await askRules())(dataOf(handbook)) as Record<string, Finding[]> | undefined
  } catch (error) {
    // Nothing is stopped by what this finds, so nothing is by its not being there either.
    console.error('[procedure] the policies could not be held against one another', error)
    return []
  }
  const places = [...business.keys()]
  return (found?.[namespaceOf(handbook.organization)] ?? []).toSorted(
    (one, other) => places.indexOf(one.in) - places.indexOf(other.in) || inYear(one) - inYear(other) || FINDINGS.indexOf(one.id) - FINDINGS.indexOf(other.id) || (one.line < other.line ? -1 : 1)
  )
}

/** What tells one from another, in one set of documents. */
export const keyOf = ({ id, in: at, line }: Finding): string => `${id}/${at}/${line}`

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

/** Whoever can take it in those months, each with its own where they are two: "the board in February, and the executive committee in November". */
const giveTo = (takers: readonly { by: Acting; months: Month[] }[]): string =>
  takers.length === 1 ? lowerFirst(takers[0].by.who) : listInEnglish(takers.map(({ by, months }) => `${lowerFirst(by.who)} in ${all(months)}`), 'and')

const ELECTIONS = 'meetings.fairgarden.org/policies/officer-elections'

/** The month that the policy which fills a standard settles, and which policy that is. */
const settledMonth = (handbook: Handbook, standard: string): { policy: Id; month: Month } | undefined => {
  const policy = standardsIn(handbook).get(standard)
  const term = policy?.terms?.find(({ id }) => id === 'month')
  return policy && term?.type === 'choice' && MONTHS.includes(term.value as Month) ? { policy: policy.id, month: term.value as Month } : undefined
}

/** Something before a body that doesn't meet in its month: when it would come up instead, and who could have it. */
const withoutMeeting = (handbook: Handbook, { as, body, months = [] }: Finding, only: readonly Month[] | undefined): FindingWords => {
  const { who, many } = calledIn(handbook, body)
  const met = monthsMetBy(handbook, body) ?? MONTHS
  const missed = only ? months.filter((month) => only.includes(month)) : months
  const waiting = waitingFor(met, missed)
  const until = listInEnglish(waiting.map(({ until: to }) => monthName(to)), 'and')
  const what = `${who} ${many ? 'don’t' : 'doesn’t'} meet in ${all(missed, 'or')}. It would wait until ${until}.`
  const set = as === 'election' && body === 'membership' ? settledMonth(handbook, ELECTIONS) : undefined
  if (set && missed.includes(set.month) && inBylaws(handbook, set.policy)) return { what, todo: `Your bylaws say ${monthName(set.month)}. Meet then as well, or change what they say.` }
  // People are nominated before the election, and not after.
  const before = as === 'nominations' ? meetingBefore(met, missed[0]) : undefined
  const to = before ? monthName(before) : until
  const takers = body === 'membership' && !NEVER_TAKEN.includes(as) ? actingIn(actingFor(handbook), missed) : undefined
  if (!takers) return { what, todo: `Move it to ${to}.` }
  return { what, todo: `Give it to ${giveTo(takers)}${as === 'motion' ? `, where your documents let ${takers.length > 1 ? 'them' : 'it'} decide that` : ''}, or move it to ${to}.` }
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
  switch (id) {
    case 'election-month':
      return { what: `${isFirst ? 'Your bylaws hold' : `${them} holds`} the election in ${all(says)}. ${it} has it in ${all(months)}.`, todo: same(`Move it to ${all(says)} in ${it}`) }
    case 'nominations-month':
      return {
        what: `${isFirst ? 'Your bylaws hold' : `${them} holds`} the election in ${all(says)}. ${it} has the nominations in ${all(months)}.`,
        todo: `Move them to ${by ? monthName(by) : 'the meeting before it'}, so that everybody has time to think, and nobody is nominated for an election that has been.`,
      }
    case 'election-after-term':
      return { what: `${them} ${has} an officer serve ${inYears(years)}. ${it} has an election only every ${inYears(every)}.`, todo: same(`Have the election every ${years === 1 ? 'year' : inYears(years)} in ${it}`) }
    case 'budget-late': {
      const starts = says[0]
      const before = meetingBefore(monthsMetBy(handbook, body) ?? MONTHS, starts)
      return { what: `Your fiscal year begins in ${monthName(starts)}. ${it} has the budget for it voted on in ${all(months)}, once it has begun.`, todo: `Move it to ${before ? `${monthName(before)}, the last meeting before that` : `a month before ${monthName(starts)}`}.` }
    }
    case 'dues-month':
      return { what: `${them} ${has} the dues paid in ${all(says)}. ${it} has them renewed in ${all(months)}.`, todo: same(`Move it to ${all(says)} in ${it}`) }
    case 'report-not-asked-month':
      return { what: `${(of && handbook.origins[of]?.name) || 'An organization you are a part of'} wants a report on the money in ${all(says)}. ${it} has none then.`, todo: `Start the reports in a month that has ${says.length > 1 ? 'those' : 'that one'} among them, or add one.` }
    case 'nobody-meets':
      return withoutMeeting(handbook, finding, only)
    case 'met-after-all': {
      const { who, many } = calledIn(handbook, 'membership')
      const those = only ? months.filter((month) => only.includes(month)) : months
      return { what: `${who} ${many ? 'meet' : 'meets'} in ${all(those)} now. It still goes to ${decidingName(handbook, body)} then.`, todo: `Give it to ${lowerFirst(who)}, or leave it as it is.` }
    }
  }
}

/** The same on one line, for a check or an agent: with what it is about. */
export const findingInEnglish = (handbook: Handbook, finding: Finding): string => {
  const { what, todo } = wordsOf(handbook, finding)
  return `${finding.title}: ${what} ${todo}`
}

/** What a group would have to decide, of each. */
const QUESTIONS: Record<FindingKind, string> = {
  'election-month': 'In which month is the election?',
  'nominations-month': 'When is it said who is up for election?',
  'election-after-term': 'How long does an officer serve, and how often is there an election?',
  'budget-late': 'When is the budget voted on?',
  'dues-month': 'When are the dues paid?',
  'report-not-asked-month': 'In which months is there a report on the money?',
  'nobody-meets': 'Who takes it in a month without a meeting?',
  'met-after-all': 'Who takes it, now that there is a meeting?',
}

/**
 * One of them as an inconsistency to resolve later, for a group that can't
 * settle it now. Once it is noted it is not found again: it is among those.
 */
export const noteOf = (handbook: Handbook, finding: Finding): Inconsistency => {
  const { what, todo } = wordsOf(handbook, finding)
  return {
    id: idFrom(finding.title, inconsistenciesOf(handbook).map(({ id }) => id)),
    title: finding.title,
    question: QUESTIONS[finding.id],
    says: `${what} ${todo}`,
    policies: finding.policies,
  }
}
