import { inTheirWords } from './bodies.ts'
import { fillIn, monthName } from './english.ts'
import { pathOf } from './files.ts'
import { holderOf } from './inherit.ts'
import { decides, MONTHS, type Fact, type Handbook, type Id, type Month, type PermissionPolicy, type Policy, type Schedule, type Source, type StatementPolicy, type Term } from './model.ts'
import { A_NEWCOMERS_DUES, COLLECTING_DUES, DUES_PAYMENT, GOOD_STANDING, standardNamed, standardsIn, WHAT_DUES_ARE } from './standards.ts'
import { isAsWritten } from './written.ts'

/**
 * The ways there are to pay the dues: once a year, in parts each month, or in
 * parts over a season. Each is a schedule among the terms of the one statement
 * that fills `membership.fairgarden.org/policies/dues-payment`, and Members
 * goes by every one of them, whatever it is called. What a part comes to,
 * where that is not the year's dues divided, is a term beside it, named after
 * it: `season-amount`.
 *
 * Any other schedule is a routine, which somebody does and a procedure carries
 * out (`routines.ts`). These are not: each member pays in the way they pick.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type ScheduleTerm = Extract<Term, { type: 'schedule' }>

/** The example that asks how the dues are paid, and writes all of it. */
export const COLLECTING: Id = 'dues-each-year'
const BY_COLLECTING: Source = `starter:${COLLECTING}`

/** Whether what this settles by the month or the year is how the dues are paid: it says so, or is the one the template writes. */
export const saysHowDuesArePaid = ({ id, kind, standard }: Pick<Policy, 'id' | 'kind' | 'standard'>): boolean =>
  kind === 'statement' && (standard === undefined ? id === standardNamed(DUES_PAYMENT)?.usual : standard === DUES_PAYMENT)

/** Each way there is to pay, where the documents say. */
export const waysToPay = (handbook: Pick<Handbook, 'policies'>): { policy: Policy; ways: ScheduleTerm[] } | undefined => {
  const policy = standardsIn(handbook).get(DUES_PAYMENT)
  const ways = (policy?.terms ?? []).filter((term): term is ScheduleTerm => term.type === 'schedule')
  return policy && ways.length > 0 ? { policy, ways } : undefined
}

/** Whether how the dues are paid is said as its questions wrote it, and nobody has changed it since. */
export const isAsAnswered = (handbook: Pick<Handbook, 'policies' | 'procedures' | 'written'>, policy: Pick<Policy, 'id'>): boolean => isAsWritten(handbook, 'policies', policy.id, BY_COLLECTING)

/**
 * The months a way to pay has a part in, over a calendar year: every so many
 * months from the first it names, or from January, and of those it names only.
 * Undefined for what is not by the month, as once a year.
 */
export const partsIn = ({ every, unit, months }: Schedule): Month[] | undefined => {
  if (unit !== 'month' || every > MONTHS.length) return undefined
  const first = months ? Math.min(...months.map((month) => MONTHS.indexOf(month))) : 0
  return MONTHS.filter((month, at) => at >= first && (at - first) % every === 0 && (!months || months.includes(month)))
}

/** Whether what is paid so is paid in more than one part: by the month, in more than one of them, or by the week. */
export const isInParts = (value: Schedule): boolean => value.unit !== 'year' && (value.unit !== 'month' || (partsIn(value)?.length ?? 0) > 1)

/** Whether somebody can pay in more than one part. */
export const offersParts = (handbook: Pick<Handbook, 'policies'>): boolean => (waysToPay(handbook)?.ways ?? []).some(({ value }) => isInParts(value))

/** What each member pays for a year, where the documents say. */
export const yearsDues = (handbook: Pick<Handbook, 'policies'>): number | undefined =>
  standardsIn(handbook).get(WHAT_DUES_ARE)?.terms?.find((term): term is Extract<Term, { type: 'money' }> => term.id === 'amount' && term.type === 'money')?.value

/** What the template for what the dues are says of when they are paid, and of whoever joins during the year. */
export const WHEN_THEY_ARE_PAID = ', paid in {month}'
export const JOINING_LATER = 'Someone who joins later in the year pays for the months that are left. '

/**
 * What the dues are, without what is said elsewhere by now: when they are
 * paid, where that is said for each way to pay, or of collecting them, and
 * what a newcomer pays, where another policy says that. Only in the template's
 * own words; in the group's, nothing is taken out.
 */
export const duesAlone = (dues: StatementPolicy, known: Pick<Handbook, 'policies'>): StatementPolicy => {
  let { text } = dues
  const filled = standardsIn(known)
  if (waysToPay(known) || filled.has(COLLECTING_DUES)) text = text.replace(WHEN_THEY_ARE_PAID, '')
  if (filled.has(A_NEWCOMERS_DUES)) text = text.replace(JOINING_LATER, '')
  if (text === dues.text) return dues
  const isSaid = (id: Id) => [text, dues.notes].some((words) => words?.includes(`{${id}}`))
  return { ...dues, text, ...(dues.terms ? { terms: dues.terms.filter(({ id }) => id !== 'month' || isSaid(id)) } : {}) }
}

const MONTH = MONTHS.map(monthName).join('|')
const IN = '(?:in|by|on|during|by the end of)'
const EACH_YEAR = '(?: (?:once a year|each year|every year|yearly|all at once|in full),?)*'
/**
 * "Dues are $20 a year for each member, paid in March." A whole sentence, and
 * about nothing else: another that has "paid" and a month in it, as of whoever
 * has not paid by June, or of a deposit, says nothing of when the dues are.
 */
const PAID_IN = new RegExp(
  `^(?:(?:The|Our) (?:annual |yearly |membership )?dues|(?:Annual |Yearly |Membership )?[Dd]ues) are (?:(?:[A-Z]{2,3}\\s)?\\S*\\d\\S* a year(?: for (?:each|every)(?: \\p{L}+){1,2})?,? (?:and (?:are )?)?)?(?:` +
    `(?<monthly>(?:paid|payable|due|collected) (?:every|each) month(?: from (?:${MONTH}) (?:to|until|through) (?:${MONTH}))?)|` +
    `(?:(?:paid|payable|collected)${EACH_YEAR} ${IN}|due${EACH_YEAR}(?: ${IN})?) (?<month>${MONTH})(?: (?<day>\\d{1,2})(?:st|nd|rd|th)?)?)[.!]?$`,
  'u'
)

/** The month before one, by its name. */
const monthBefore = (name: string): string => monthName(MONTHS[(MONTHS.findIndex((month) => monthName(month) === name) + MONTHS.length - 1) % MONTHS.length])

/** When the dues are paid, as what they are says it: in a month, by a day of it where it has one, or every month. */
type PaidWhen = { month: string; day?: string } | 'monthly'

/** Each time what the dues are says, beyond doubt, when they are paid. */
const saidPaidWhen = ({ text, terms }: StatementPolicy, organization: Handbook['organization']): PaidWhen[] =>
  text.split(/(?<=[.!?])\s+/).flatMap((sentence): PaidWhen[] => {
    // As the template says it, whatever else is said there.
    if (/^Dues are \{/.test(sentence) && sentence.includes(WHEN_THEY_ARE_PAID)) {
      const month = fillIn('{month}', terms, organization)
      return MONTHS.some((each) => monthName(each) === month) ? [{ month }] : []
    }
    const { monthly, month, day } = PAID_IN.exec(fillIn(sentence, terms, organization).trim())?.groups ?? {}
    return monthly ? ['monthly'] : month ? [{ month, ...(day ? { day } : {}) }] : []
  })

/** Whether the ways to pay say nothing else than that: once a year in that month, or in none they name, and by the first of the month after as well; or some in parts, of which nobody here can tell whether they are the same. */
const isSaidBy = (ways: readonly ScheduleTerm[], when: PaidWhen): boolean => {
  if (when === 'monthly') return ways.some(({ value }) => isInParts(value))
  const [{ value }, ...others] = ways
  const months = value.months?.map(monthName)
  return others.length === 0 && !isInParts(value) && (!months || months.includes(when.month) || (when.day === '1' && months.includes(monthBefore(when.month))))
}

/**
 * The policy that says what the dues are, where it says when they are paid
 * and the one on how they are paid says something else: other months, or that
 * there is more than one way. Only where there is no doubt of it: advice that
 * is not true is worse than none.
 */
export const paidOtherwise = (handbook: Pick<Handbook, 'policies' | 'organization'>): { dues: Policy; paid: Policy } | undefined => {
  const dues = standardsIn(handbook).get(WHAT_DUES_ARE)
  const paid = waysToPay(handbook)
  if (dues?.kind !== 'statement' || !paid || dues.id === paid.policy.id) return undefined
  return saidPaidWhen(dues, handbook.organization).every((when) => isSaidBy(paid.ways, when)) ? undefined : { dues, paid: paid.policy }
}

/** When the dues are collected, as the rule for that says it in the template's own sentence, whoever put the month there: once a year, and whether each part is in its month. */
const saidCollected = (collecting: Policy): { once?: string; parts: boolean } | undefined => {
  const said = (decides(collecting) && collecting.facts.find(({ id }) => id === 'in-collection-month')?.label) || ''
  // "they are collected in March or, where they are paid in parts, each part in its month", or "each part is collected in its month".
  const [, once] = /^they are collected in (.+?)(?: or, where they are paid in parts\b.*|[.])?$/.exec(said) ?? []
  const parts = /\beach part\b/.test(said)
  return once === undefined && !parts ? undefined : { ...(once === undefined ? {} : { once }), parts }
}

const isMonthsAlone = (words = ''): boolean => new RegExp(`^(?:${MONTH})(?:(?:, | or | and |, or |, and )(?:${MONTH}))*$`).test(words.trim())

const monthsNamed = (words = ''): string[] => MONTHS.map(monthName).filter((month) => new RegExp(`\\b${month}\\b`).test(words))

/**
 * The month in which they are paid once a year, where the group's own rule on
 * paying them has one and no other: as `dues_in` in `rules/consistent.rego` has
 * it, which finds the year saying another.
 */
export const paidYearlyIn = (handbook: Handbook): Month | undefined => {
  const paid = waysToPay(handbook)
  if (!paid || holderOf(handbook, { kind: 'policies', id: paid.policy.id })) return undefined
  const [month, ...others] = paid.ways.flatMap(({ value: { unit, months } }) => (unit === 'year' && months?.length === 1 ? months : []))
  return others.length === 0 ? month : undefined
}

/**
 * The month the dues are collected in, where nothing says yet how they are
 * paid and somebody has changed the rule for collecting them since it was
 * asked, or wrote it themselves: what was answered then is not so any more.
 * Empty where it is said in words that cannot be read here.
 */
export const collectedSince = (handbook: Pick<Handbook, 'policies' | 'procedures' | 'written'>): string | undefined => {
  const collecting = standardsIn(handbook).get(COLLECTING_DUES)
  if (!collecting || isAsAnswered(handbook, collecting)) return undefined
  const said = saidCollected(collecting)
  return said ? said.once : ''
}

/**
 * The rule for when the dues are collected, where it says it as its questions
 * have it, and the ways to pay are others by now: somebody has changed one of
 * the two since, or taken it from elsewhere. Where the rule is no longer as
 * they wrote it, it is `own`, and only its months count, where it names those
 * and says nothing else of them. One in the group's own words is not read.
 */
export const collectedOtherwise = (handbook: Pick<Handbook, 'policies' | 'procedures' | 'written'>): { collecting: Policy; paid: Policy; own?: true } | undefined => {
  const collecting = standardsIn(handbook).get(COLLECTING_DUES)
  const paid = waysToPay(handbook)
  const said = collecting && saidCollected(collecting)
  if (!collecting || !said || !paid) return undefined
  const whole = paid.ways.filter(({ value }) => !isInParts(value))
  const months = new Set(whole.flatMap(({ value }) => value.months ?? []).map(monthName))
  const named = monthsNamed(said.once)
  const sameMonths = named.length === 0 || months.size === 0 || (named.length === months.size && named.every((month) => months.has(month)))
  if (!isAsAnswered(handbook, collecting)) {
    // All at once, in a month, where everybody pays in parts: and nothing else of the rule is about those.
    const onlyOnce = whole.length === 0 && decides(collecting) && !collecting.facts.some(({ label }) => /\bparts?\b/i.test(label))
    // Any month but March is no March: only where nothing but months is named, and none of them is one of those.
    const others = isMonthsAlone(said.once) && months.size > 0 && !named.some((month) => months.has(month))
    return others || (isMonthsAlone(said.once) && onlyOnce) ? { collecting, paid: paid.policy, own: true } : undefined
  }
  const sameWays = said.parts === whole.length < paid.ways.length && (said.once !== undefined) === whole.length > 0
  return sameMonths && sameWays ? undefined : { collecting, paid: paid.policy }
}

const DUES_PAID: Id = 'dues-paid'
export const UP_TO_DATE: Id = 'dues-up-to-date'

/** What a rule asks of the dues, by the fact that a template would ask it by now: that they are paid is asked by what is due so far. */
export const askedNow = (fact: Id): Id => (fact === DUES_PAID ? UP_TO_DATE : fact)

/** What the templates call it, that somebody has paid what is due so far. */
export const DUE_SO_FAR = { label: "the member has paid what is due so far of this year's dues", negative: "the member has not paid what is due so far of this year's dues" }

/** Whether a rule takes the whole of the year's dues: in one of the things it takes, and none of what would do instead is that they are up to date. */
export const asksForAll = (policy: PermissionPolicy): boolean => {
  const asked = (among: readonly { fact: Id }[], fact: Id) => among.some((test) => test.fact === fact)
  return policy.requirements.some(({ condition: { match, tests }, unless }) => asked(tests, DUES_PAID) && !asked([...(match === 'any' ? tests : []), ...(unless?.tests ?? [])], UP_TO_DATE))
}

/** What they tell somebody who has not. */
const NOT_PAID_SO_FAR = "What is due so far of this year's dues is not paid yet."

/** And where the dues can be waived, by whoever each template has do that. */
const WAIVED = ['', ' If they are hard to pay, ask: they can be waived, and nobody has to say why.', ' If they are hard to pay, ask: the members can waive them, and nobody has to say why.']

/** What the templates said while the dues were asked for all at once, and what they say in its place by now. */
const REWORDED: readonly (readonly [was: string, now: string])[] = [
  ["the member has paid this year's dues", DUE_SO_FAR.label],
  ["the member has not paid this year's dues", DUE_SO_FAR.negative],
  ...WAIVED.map((waived) => [`This year's dues are not paid yet.${waived}`, `${NOT_PAID_SO_FAR}${waived}`] as const),
]

/** The examples that the templates show such a rule by: as true of what is due so far as of all of it. */
const SHOWN = [
  'Paid up, and comes most weekends',
  'Paid up, with exactly 12 hours this year',
  'Paid, but came only twice this year',
  'Forgot to pay this year',
  'Could not afford the dues this year, and had them waived',
  'Could not afford the dues this year, and the members waived them',
]

const plain = (words: string) => words.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim()

/** What a text of the templates' would say by now, in the group's own word for whoever votes: itself, where that is what it says. None for one of the group's own. */
const rewordedIn = (handbook: Handbook, text: string): string | undefined => {
  const words = plain(text)
  for (const pair of REWORDED) {
    for (const [was, now] of [pair, inTheirWords(handbook, [...pair])]) {
      if (plain(now) === words) return text
      if (plain(was) === words) return now
    }
  }
  return undefined
}

/** One text of a rule that speaks of the dues it takes. */
export interface DuesText {
  /** What it is known by in the rule: `asked`, or `told:dues` for one of several of a kind. */
  at: string
  /** An `example` is the title of one where they are paid, and an `example-not` of one where they are not. */
  kind: 'asked' | 'asked-not' | 'help' | 'told' | 'purpose' | 'notes' | 'example' | 'example-not'
  /** As it is. */
  now: string
  /** Where the templates wrote it, what they say by now; and else as it is, for the group to change. */
  then: string
  /** It is the group's own, which nobody else can say anew. */
  own: boolean
}

/** The kinds that a rule cannot do without: any other is gone where it is left empty. */
export const MUST_SAY: ReadonlySet<DuesText['kind']> = new Set(['asked', 'asked-not', 'example', 'example-not'])

const ON_DUES = /\b(?:dues|fees?)\b/i
/** The title of a situation says it in fewer words: "Has paid half by June". */
const ON_PAYING = /\b(?:dues|fees?|pa(?:y|ys|id|ying|yments?)|unpaid|ow(?:e|es|ed|ing)|behind|arrears)\b|\p{Sc}\s?\d/iu

/** What a rule goes by, of the dues: all of them, for as long as it asks for that at all; else what is due so far. */
const goesBy = ({ facts }: Pick<PermissionPolicy, 'facts'>): Id => (facts.some(({ id }) => id === DUES_PAID) ? DUES_PAID : UP_TO_DATE)

/**
 * Each text of a rule that speaks of its dues as paid: what is asked, and the
 * same when it is not so; the note beside that; what somebody is told; its
 * purpose and its notes, where they are about the dues; and the titles of the
 * examples that are. For whoever has it count what is due so far to look over,
 * or it does already: `countSoFar` puts none of the group's words another way.
 */
export const textsOnDues = (handbook: Handbook, policy: PermissionPolicy): DuesText[] => {
  const by = goesBy(policy)
  const paid = policy.facts.find((fact): fact is YesNo => fact.id === by && fact.type === 'yes-no')
  // It asks already whether what is due so far is paid, in words of its own: these go.
  const asks = by === DUES_PAID && policy.facts.some(({ id }) => id === UP_TO_DATE)
  const one = (at: string, kind: DuesText['kind'], now: string | undefined): DuesText[] => {
    if (!now) return []
    const then = rewordedIn(handbook, now)
    return [{ at, kind, now, then: then ?? now, own: then === undefined }]
  }
  const asked = (tests: readonly { fact: Id }[] = []) => tests.some(({ fact }) => fact === by)
  const shown = new Set(SHOWN.flatMap((title) => [title, inTheirWords(handbook, title)]).map(plain))
  return [
    ...(paid && !asks ? [...one('asked', 'asked', paid.label), ...one('asked-not', 'asked-not', paid.negative), ...one('help', 'help', paid.help)] : []),
    ...policy.requirements.flatMap(({ id, condition, unless, reason }) => (asked(condition.tests) || asked(unless?.tests) ? one(`told:${id}`, 'told', reason) : [])),
    ...(['purpose', 'notes'] as const).flatMap((kind) => (ON_DUES.test(policy[kind] ?? '') ? one(kind, kind, policy[kind]) : [])),
    ...policy.examples.flatMap(({ id, title, facts }) =>
      Object.hasOwn(facts, by) && ON_PAYING.test(title) && !shown.has(plain(title)) ? one(`example:${id}`, facts[by] === true ? 'example' : 'example-not', title) : []
    ),
  ]
}

/** What the two texts that a rule asks by say in the templates. */
const dueSoFarIn = (handbook: Handbook): typeof DUE_SO_FAR => inTheirWords(handbook, DUE_SO_FAR)

/** What the templates say of each kind of text, for whoever changes their own: none for those that are only ever a group's. */
export const usualOnDues = (handbook: Handbook): Partial<Record<DuesText['kind'], string>> => {
  const { label, negative } = dueSoFarIn(handbook)
  return { asked: label, 'asked-not': negative, told: inTheirWords(handbook, NOT_PAID_SO_FAR) }
}

type YesNo = Extract<Fact, { type: 'yes-no' }>

/**
 * A rule that takes all of the year's dues, taking what is due so far
 * instead: that one fact is another, wherever the rule and the situations
 * that show it go by it. Its texts on the dues are as `said`, by `at`: as
 * `textsOnDues` has them, where it says nothing of one, and gone where it is
 * empty and the rule can do without. Everything else is as it was: so of one
 * that counts what is due so far already, only the texts are others.
 */
export const countSoFar = (handbook: Handbook, policy: PermissionPolicy, said: Readonly<Record<string, string>> = {}): PermissionPolicy => {
  const texts = new Map(textsOnDues(handbook, policy).map(({ at, then }) => [at, Object.hasOwn(said, at) ? said[at] : then]))
  const by = goesBy(policy)
  const asks = by === DUES_PAID && policy.facts.some(({ id }) => id === UP_TO_DATE)
  const swapped = <T extends { fact: Id }>(tests: readonly T[]): T[] =>
    tests.flatMap((test) => (test.fact !== DUES_PAID ? [test] : tests.some(({ fact }) => fact === UP_TO_DATE) ? [] : [{ ...test, fact: UP_TO_DATE }]))
  const help = texts.get('help')
  const asked = {
    label: texts.get('asked') || dueSoFarIn(handbook).label,
    negative: texts.get('asked-not') || dueSoFarIn(handbook).negative,
    ...(help ? { help } : {}),
  }
  const saidOf = (fact: Fact): Fact[] => {
    if (fact.id !== by) return [fact]
    // It is told, and not worked out from another policy: one of those is about all of them.
    if (by === DUES_PAID) return asks ? [] : [{ id: UP_TO_DATE, type: 'yes-no', ...asked }]
    if (fact.type !== 'yes-no') return [fact]
    const { help: _was, ...rest } = fact
    return [{ ...rest, ...asked }]
  }
  const { purpose, notes, ...rest } = policy
  const [why, besides] = [texts.has('purpose') ? texts.get('purpose') : purpose, texts.has('notes') ? texts.get('notes') : notes]
  return {
    ...rest,
    ...(why ? { purpose: why } : {}),
    ...(besides ? { notes: besides } : {}),
    facts: policy.facts.flatMap(saidOf),
    requirements: policy.requirements.map(({ reason, ...requirement }) => {
      const told = texts.has(`told:${requirement.id}`) ? texts.get(`told:${requirement.id}`) : reason
      return {
        ...requirement,
        condition: { ...requirement.condition, tests: swapped(requirement.condition.tests) },
        ...(requirement.unless ? { unless: { ...requirement.unless, tests: swapped(requirement.unless.tests) } } : {}),
        ...(told ? { reason: told } : {}),
      }
    }),
    examples: policy.examples.map((example) => ({
      ...example,
      title: texts.get(`example:${example.id}`) || example.title,
      facts: Object.fromEntries(Object.entries(example.facts).flatMap(([id, value]) => (id !== DUES_PAID ? [[id, value]] : Object.hasOwn(example.facts, UP_TO_DATE) ? [] : [[UP_TO_DATE, value]]))),
    })),
  }
}

const VOTING = 'membership.fairgarden.org/policies/voting'
const BY_STANDING: Source = 'basic:good-standing'

/**
 * What a member keeps up, where that takes the whole of the year's dues though
 * they can be paid in parts: nobody who pays in parts keeps it up before the
 * last. With whether that keeps them from voting; and whether the rule, or the
 * one on voting, is the group's `own`. Answering the questions again would
 * write over those: there is none only where everything they wrote is still as
 * they did.
 */
export const wholeOnlyThough = (handbook: Handbook): { standing: PermissionPolicy; votes: boolean; own?: true } | undefined => {
  if (!offersParts(handbook)) return undefined
  const standing = standardsIn(handbook).get(GOOD_STANDING)
  if (standing?.kind !== 'permission' || !asksForAll(standing)) return undefined
  const voting = standardsIn(handbook).get(VOTING)
  const theirs = [standing.id, ...(voting ? [voting.id] : []), ...Object.values(handbook.policies).flatMap(({ id }) => (handbook.written?.[pathOf('policies', id)]?.by === BY_STANDING ? [id] : []))]
  const again = theirs.every((id) => isAsWritten(handbook, 'policies', id, BY_STANDING))
  return {
    standing,
    votes: voting !== undefined && decides(voting) && voting.facts.some((fact) => fact.id === 'in-good-standing' || (fact.type === 'yes-no' && fact.policy === standing.id)),
    ...(again ? {} : { own: true as const }),
  }
}

/** Whether this is what a member keeps up, and it goes by what is due so far of the year's dues. */
export const countsSoFar = (handbook: Handbook, id: Id): boolean => {
  const standing = standardsIn(handbook).get(GOOD_STANDING)
  return standing?.id === id && standing.kind === 'permission' && !asksForAll(standing) && standing.facts.some((fact) => fact.id === UP_TO_DATE)
}
