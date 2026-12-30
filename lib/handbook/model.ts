import { LONGEST_NAME } from './limits.ts'
import { z } from 'zod'

/**
 * What an organization writes here, as data: its bylaws, its policies and
 * procedures (P&P), and the committees that look after parts of them.
 *
 * This is the one source. The English people read (`english.ts`), the Rego a
 * service runs (`rego.ts`) and what is printed are each written from it, so
 * they cannot come to say different things; nobody here writes Rego by hand,
 * and none that anybody did is ever run.
 *
 * It starts from a **procedure**: what someone does, step by step. Where a
 * step turns on a decision — who may, how much, how soon — there is a
 * **policy**, which any number of procedures can use. A policy that says who
 * belongs or who governs goes in the **bylaws**, which take more to change.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Words Rego keeps for itself, which no name can be. */
export const RESERVED = new Set([
  'as', 'contains', 'data', 'default', 'else', 'every', 'false', 'if', 'import', 'in', 'input', 'not', 'null',
  'package', 'some', 'true', 'with',
])

export const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/**
 * A part of a Rego ref, by an id: `.notice`, or `["days-since"]`, which no
 * dot reaches. Ids are kebab-case; Rego's own names, its rules and imports,
 * are snake-case.
 */
export const field = (id: string): string => (/^[a-z][a-z0-9_]*$/.test(id) && !RESERVED.has(id) ? `.${id}` : `[${JSON.stringify(id)}]`)
export const MAX_ID = 60

/** A name for a thing, in its path, its URL and its Rego package: `becoming-a-member`. */
export const Id = z
  .string()
  .max(MAX_ID)
  .regex(ID_PATTERN)
  .refine((id) => !RESERVED.has(id))
export type Id = z.infer<typeof Id>

/**
 * What an organization's rules are kept under, as `handbook.<namespace>`: an
 * id, or a domain the organization goes by, as `11th.garden`, which is always
 * in brackets, `handbook["11th.garden"]`. Its parts are lower case, and may
 * start with a digit.
 */
export const NAMESPACE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/
export const Namespace = z
  .string()
  .max(100)
  .regex(NAMESPACE_PATTERN)
  .refine((namespace) => !RESERVED.has(namespace))
export type Namespace = z.infer<typeof Namespace>
export const isNamespace = (value: unknown): value is Namespace => Namespace.safeParse(value).success

/** A name made from a title, and not one of those `taken`. */
export const idFrom = (title: string, taken: Iterable<string> = [], fallback = 'untitled'): Id => {
  const used = new Set(taken)
  let base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[-0-9]+|-+$/g, '')
    .slice(0, MAX_ID - 4)
    .replace(/-+$/, '')
  if (!base) base = fallback
  // `-test` is what those who read a bundle take for a policy's tests.
  if (RESERVED.has(base) || /(^|-)test$/.test(base)) base = `${base}-rule`
  if (!used.has(base)) return base
  for (let n = 2; ; n += 1) if (!used.has(`${base}-${n}`)) return `${base}-${n}`
}

/** Letters and digits that no id has, however they are taken apart. */
const IN_NO_ID = /[^\P{L}\p{Script=Latin}\p{Script=Common}]|[^\P{N}0-9]/u
/** Whether an id made from these words has all of their letters. */
export const fitsAnId = (words: string): boolean => !IN_NO_ID.test(words.normalize('NFKD'))
/** What nobody sees, and the marks that Arabic and Hebrew are mostly written without: their vowels, and the line that stretches an Arabic word. */
const LEFT_OUT = /[\p{Default_Ignorable_Code_Point}\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0640\u064b-\u0652\u0670]/gu

/**
 * What tells one title from another, however each was typed. In Latin letters
 * it is the id they make: "Trésorier" is `tresorier`. An id has no others, and
 * would have "主席" and "会计" both `untitled`: such a title is its own words,
 * with one space for whatever is between them. So is one that starts with a
 * number, which an id leaves out: "1. Vorsitzender" is not the second one.
 * Nothing, where no word is left.
 */
export const titleKey = (title: string): string => {
  const words = title.normalize('NFKC').replace(LEFT_OUT, '').toLowerCase()
  const id = !fitsAnId(words) || /^\P{L}*\d/u.test(words) ? '' : idFrom(title, [], '')
  return id || words.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
}

/** One line of somebody's words. */
const line = (max = 200) => z.string().trim().max(max)
/** Paragraphs, with a blank line between. */
const prose = (max = 8000) => z.string().trim().max(max)

/*
 * Facts: what has to be known to decide.
 */

/**
 * One thing a policy has to be told. Its words go straight into sentences, so
 * they are written to: "the applicant's age", or for a yes or no the whole
 * statement, both ways.
 */
export const Fact = z.discriminatedUnion('type', [
  z.object({
    id: Id,
    type: z.literal('yes-no'),
    /** When it is so: "the applicant lives in the neighborhood". */
    label: line(),
    /** When it is not: "the applicant does not live in the neighborhood". */
    negative: line(),
    help: line(400).optional(),
    /**
     * The policy that says whether it is so: "the member is in good standing"
     * is what "A member in good standing" answers. Whoever asks is then asked
     * what that one has to know, and not for its answer: see `links.ts`.
     */
    policy: Id.optional(),
  }),
  z.object({
    id: Id,
    type: z.literal('number'),
    /** "the applicant's age", "the number of votes cast". */
    label: line(),
    /** What it counts, in the plural: "years", "days", "votes". */
    unit: line(40).optional(),
    help: line(400).optional(),
  }),
  z.object({
    id: Id,
    type: z.literal('money'),
    /** "the cost of the purchase". In the organization's currency, in its main unit: 12.5 is $12.50. */
    label: line(),
    help: line(400).optional(),
  }),
  z.object({
    id: Id,
    type: z.literal('choice'),
    /** "the kind of event". */
    label: line(),
    /** "a public event", "a private gathering". */
    choices: z.array(z.object({ id: Id, label: line() })).max(30),
    help: line(400).optional(),
  }),
])
export type Fact = z.infer<typeof Fact>
export type FactType = Fact['type']
export type FactValue = boolean | number | string

/*
 * Conditions: what is asked of the facts.
 */

export const COMPARISONS = ['at-least', 'more-than', 'at-most', 'less-than', 'equals'] as const
export const Comparison = z.enum(COMPARISONS)
export type Comparison = z.infer<typeof Comparison>

/**
 * What a number is held against: a number, another number (or amount) among
 * the facts, a share of one — two thirds of the votes cast — or what is left
 * of a number once one is taken from it: $400 less what has been spent. A
 * share is kept as a fraction, since two thirds is not any decimal.
 */
export const Quantity = z.union([
  z.object({ number: z.number() }),
  z.object({ fact: Id }),
  z.object({
    share: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1), of: Id }),
  }),
  z.object({ less: z.object({ number: z.number(), fact: Id }) }),
])
export type Quantity = z.infer<typeof Quantity>

/** The fact a number is held against, where it is held against one. */
export const factOfQuantity = (to: Quantity): Id | undefined => ('fact' in to ? to.fact : 'share' in to ? to.share.of : 'less' in to ? to.less.fact : undefined)

/** One thing that has to be so. Which form it takes follows from its fact's type. */
export const Test = z.union([
  /** A yes or no. */
  z.object({ fact: Id, is: z.boolean() }),
  /** A number or an amount. */
  z.object({ fact: Id, compare: Comparison, to: Quantity }),
  /** A choice: one of these, or none of them. */
  z.object({ fact: Id, among: z.array(Id).min(1), not: z.boolean().optional() }),
])
export type Test = z.infer<typeof Test>

/** Tests taken together: all of them, or any one. */
export const Condition = z.object({ match: z.enum(['all', 'any']), tests: z.array(Test).max(20) })
export type Condition = z.infer<typeof Condition>

/*
 * Terms: what a policy settles, for a program to read.
 */

const term = { id: Id, /** "How long beforehand members are told". */ label: line() }

/** The months of the year, by name. */
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const
export const Month = z.enum(MONTHS)
export type Month = z.infer<typeof Month>
/** Some of them, in the order of a season, which can go over the winter. */
const Months = z.array(Month).min(1).max(12)

/** A standard policy, by its whole name: `meetings.fairgarden.org/policies/officer-elections`. See `standards.ts`. */
export const StandardName = z.string().max(200).regex(/^[a-z0-9.-]+\/policies\/[a-z0-9-]+$/)

const CommitteeRef = z.templateLiteral(['committee:', z.string().regex(ID_PATTERN).max(MAX_ID)])
/** Whose meeting: everybody who votes, or a body the documents have. */
export const MeetingBody = z.union([z.enum(['membership', 'board', 'executive']), CommitteeRef])
export type MeetingBody = z.infer<typeof MeetingBody>

/** Money coming in, and going out. */
export const BUDGET_FLOWS = ['income', 'expense'] as const

/** A day, as `2024-05-01`. */
export const Day = z.iso.date()

/** The last day of a year that starts on `starts`: the day before the same date a year on. */
export const yearEnding = (starts: string): string => {
  const day = new Date(`${starts}T00:00:00Z`)
  day.setUTCFullYear(day.getUTCFullYear() + 1)
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}

/** What a routine is counted in. */
export const SCHEDULE_UNITS = ['day', 'week', 'month', 'year'] as const

/**
 * How often something is done: every so many days, weeks, months or years;
 * in some months only, where it is seasonal. A routine: see `routines.ts`.
 */
export const Schedule = z.object({
  every: z.number().int().min(1).max(366),
  unit: z.enum(SCHEDULE_UNITS),
  /** The months it is done in, in order: every month when left out. */
  months: Months.optional(),
})
export type Schedule = z.infer<typeof Schedule>

/** What a meeting does with something that comes before it by itself. A task is work for a committee, which a meeting only sends there. */
export const AGENDA_KINDS = ['motion', 'report', 'election', 'nominations', 'discussion', 'task'] as const
export type AgendaKind = (typeof AGENDA_KINDS)[number]

/**
 * One thing a routine brings before a meeting, each time it comes round: the
 * words of a policy often have several in one line, "approving the fall
 * planting, nominating the officers", and stay as they are. See `the-year.ts`.
 */
export const AgendaLine = z.object({
  /** Its own within the routine: the two together name it. */
  id: Id,
  /** As an agenda has it: "The fall planting". */
  title: line(),
  as: z.enum(AGENDA_KINDS),
  /**
   * What it is about, as a program can tell: the standard that says the same
   * thing, as the officers' election, whatever the title calls it. What the
   * year says of that is held against the policy that fills it, and one that
   * leaves this out is held against nothing: see `subjects.ts`.
   */
  about: StandardName.optional(),
  /** Whose meeting: everybody who votes, or a body the documents have. */
  body: MeetingBody,
  /** Who brings it. Nobody is named where it is left out. */
  from: z.templateLiteral([z.enum(['position', 'committee']), ':', z.string().regex(ID_PATTERN).max(MAX_ID)]).optional(),
  /** What they vote on, where it is the same every year: "That the budget be adopted as presented". Of a motion, or a task. */
  motion: prose(2000).optional(),
  /** Of a task: the committee it is for. */
  to: CommitteeRef.optional(),
  /** Those of the routine's months that this one is in, where another line of it has the rest: all of them, when left out. */
  months: Months.optional(),
  /** The members', where another body has it only because they don't meet then: they are told of it when they do. */
  for: z.literal('membership').optional(),
})
export type AgendaLine = z.infer<typeof AgendaLine>
const said = { id: Id, /** As it goes in the policy's words, which may be a sentence or nothing at all. */ label: prose(1000) }

/**
 * One thing a policy settles: a number of days, a month, who does something.
 * The policy's words are written with it, as `{notice}`, so that what people
 * read and what a program is told are one thing and cannot come to differ.
 */
/**
 * How a question of a form is answered: with a few words, or a paragraph; a
 * telephone or a postal address; yes or no; one of several, or as many of them
 * as fit; or by agreeing to what it says, which only a yes does.
 */
export const ANSWERS = ['line', 'paragraph', 'phone', 'address', 'yes-no', 'one', 'several', 'agree'] as const
export type AnswerKind = (typeof ANSWERS)[number]

/** A time of day, on a 24-hour clock, where the organization is: "18:30". */
export const TimeOfDay = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)

export const Term = z.discriminatedUnion('type', [
  z.object({ ...term, type: z.literal('number'), value: z.number(), /** In the plural: "days". */ unit: line(40).optional() }),
  z.object({ ...term, type: z.literal('money'), value: z.number() }),
  z.object({
    ...term,
    type: z.literal('share'),
    /** More than it, or at least it. */
    value: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1), atLeast: z.boolean() }),
  }),
  z.object({ ...term, type: z.literal('yes-no'), value: z.boolean(), /** What the words say either way. */ yes: prose(1000), no: prose(1000) }),
  z.object({ ...term, type: z.literal('choice'), value: Id, choices: z.array(z.object(said)).min(1).max(40) }),
  z.object({ ...term, type: z.literal('text'), value: prose(4000) }),
  z.object({ ...term, type: z.literal('list'), value: z.array(z.object(said)).max(60) }),
  /**
   * A routine: how often something is done, as "every day from May to
   * October", and who sees that it is, in the policy's words: "the Grounds
   * Committee". Its label names what is done: "Watering the beds". The
   * procedure that carries it out, which may be another body's, says so: see
   * `Procedure.carriesOut`.
   */
  z.object({ ...term, type: z.literal('schedule'), value: Schedule, by: line().optional(), /** What it brings before a meeting each time: see `the-year.ts`. Nothing, when left out, as raking the leaves. */ agenda: z.array(AgendaLine).min(1).max(30).optional() }),
  /**
   * A line of a budget: an amount of money expected to come in, or to go out,
   * in the organization's currency. Its label names it: "The spring fair". An
   * expense can be given to somebody to spend, up to its amount: "the Events
   * Committee". See `budget.ts`.
   */
  z.object({
    ...term,
    type: z.literal('budget-line'),
    value: z.number().min(0),
    flow: z.enum(BUDGET_FLOWS),
    /** What kind of income or expense it is: "Events", "Supplies". */
    category: line().optional(),
    /** Who may spend it, where it is given to somebody: a position, a committee or a task force. */
    spentBy: line().optional(),
    /** Why it is there, and why so much. */
    reason: prose(1000).optional(),
  }),
  /**
   * The fiscal year something is for, as a budget is, by its first day: it
   * ends the day before the same date a year on. It starts where the
   * organization's fiscal year does: see `fiscalYearOf` in `budget.ts`.
   */
  z.object({ ...term, type: z.literal('fiscal-year'), value: Day }),
  z.object({ ...term, type: z.literal('time'), value: TimeOfDay }),
  /** The months something is in, all of them, from the first of its season: those a body meets in, of whichever `often` beside it says. */
  z.object({ ...term, type: z.literal('months'), value: Months }),
  /**
   * A question of a form somebody fills in, as an application to join: its
   * label is what is asked, and its value how it is answered. The policy's
   * words are the form, with a question wherever its name is. See `form.ts`.
   */
  z.object({
    ...term,
    type: z.literal('question'),
    /** The question, or what is agreed to. */
    label: line(600),
    value: z.enum(ANSWERS),
    /** It can be left empty. */
    optional: z.literal(true).optional(),
    /** A word more, beside it: "It is alright to say no." */
    help: prose(600).optional(),
    /** What there is to pick from, where it is one of several, or several of them. */
    options: z.array(z.object({ id: Id, label: line() })).min(1).max(30).optional(),
    /** Asked only where another was answered with one of these: an option of it, or `yes` or `no`. */
    when: z.object({ question: Id, is: z.array(Id).min(1).max(30) }).optional(),
  }),
])
export type Term = z.infer<typeof Term>

/** A term as a program is told it: a choice by its id, a list by theirs. */
export type TermValue =
  | number
  | string
  | boolean
  | string[]
  | { numerator: number; denominator: number; 'at-least': boolean }
  | { every: number; unit: (typeof SCHEDULE_UNITS)[number]; months?: Month[] }
  | { amount: number; flow: (typeof BUDGET_FLOWS)[number]; category?: string; 'spent-by'?: string; reason?: string }
  | { starts: string; ends: string }
  | AskedQuestion

/** A question of a form as a program is told it. */
export interface AskedQuestion {
  asks: string
  answer: AnswerKind
  required: boolean
  help?: string
  options?: { id: Id; label: string }[]
  when?: { question: Id; is: Id[] }
}

export const termValue = (term: Term): TermValue => {
  switch (term.type) {
    case 'share':
      return { numerator: term.value.numerator, denominator: term.value.denominator, 'at-least': term.value.atLeast }
    case 'list':
      return term.value.map(({ id }) => id)
    case 'schedule':
      return { every: term.value.every, unit: term.value.unit, ...(term.value.months ? { months: term.value.months } : {}) }
    case 'fiscal-year':
      return { starts: term.value, ends: yearEnding(term.value) }
    case 'budget-line':
      return {
        amount: term.value,
        flow: term.flow,
        ...(term.category ? { category: term.category } : {}),
        ...(term.spentBy ? { 'spent-by': term.spentBy } : {}),
        ...(term.reason ? { reason: term.reason } : {}),
      }
    case 'question':
      return {
        asks: term.label,
        answer: term.value,
        required: !term.optional,
        ...(term.help ? { help: term.help } : {}),
        ...(term.options ? { options: term.options } : {}),
        ...(term.when ? { when: term.when } : {}),
      }
    default:
      return term.value
  }
}

/*
 * Policies.
 */

/**
 * What a policy is about, which says where it belongs: see `placement.ts`.
 * The first six are how an organization governs itself.
 */
export const TOPICS = [
  'membership',
  'voting',
  'officers',
  'meetings',
  'amendments',
  'grievances',
  'money',
  'conduct',
  'safety',
  'events',
  'spaces',
  'volunteers',
  'staff',
  'programs',
  'records',
  'communications',
  'other',
] as const
export const Topic = z.enum(TOPICS)
export type Topic = z.infer<typeof Topic>

/**
 * Where in the documents something is set: the heading whose words set it,
 * `bylaws/<article>/<section>`, or `pnp/<chapter>/<part>/…` in the P&P. It
 * names the heading, not a folder: a chapter's folder is in whoever adopted it,
 * as `board/` or `membership/`, and a `setIn` stays the same wherever that is.
 * What it says is kept beside those words: see `pages.ts`.
 */
export const SetIn = z
  .string()
  .max(400)
  .regex(/^(bylaws(?:\/[a-z][a-z0-9-]*){2,3}|pnp\/[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)*)$/)
export type SetIn = z.infer<typeof SetIn>

/**
 * Who can read a policy once it is adopted: only the organization's own
 * people; or anyone, in its terms of membership, or in its privacy policy.
 */
export const READERS = ['members', 'terms', 'privacy'] as const
export type Readers = (typeof READERS)[number]

const described = {
  id: Id,
  title: line(),
  topic: Topic,
  /** Why there is one, for whoever wonders whether to keep it. */
  purpose: prose(2000).optional(),
  /** Anything that goes with it and is not itself decided: said in the organization's own words. */
  notes: prose(4000).optional(),
  /** What it settles besides, which its words and its notes are written with. */
  terms: z.array(Term).max(40).optional(),
  /** Which item of the checklist it was written for: see `checklist.ts`. */
  covers: Id.optional(),
  /** Whose it was, or is: see `inherit.ts`. */
  from: Id.optional(),
  /** The standard policy it fills, for the services that ask it: `procedure.fairgarden.org/policies/membership`. See `standards.ts`. */
  standard: StandardName.optional(),
  /**
   * It binds each organization that follows these documents too, as a land
   * trust's policy on its gardens' budgets binds each garden: in theirs, it
   * applies beside their own, which can add to it and never take from it.
   * Left out, it is this organization's alone, as its own board's rules are.
   * A clause of a standard agreement always binds the one it is with.
   */
  bindsFollowers: z.literal(true).optional(),
  /** Who can read it, where that is not what the standard it fills makes it: see `readers.ts`. */
  readers: z.enum(READERS).optional(),
  /** Where its words leave something for another to set, as "the Board may establish": the policies that set it, or that are kept for it until it is. */
  setBy: z.array(Id).max(20).optional(),
  /**
   * The committee it says who approves spending for, from a line of the budget
   * given to it, in place of the committee's head: a committee's own rule, as
   * "up to $50 its head, and more at a meeting of the committee". Its answer
   * is a role. See `budget.ts`.
   */
  spendingOf: Id.optional(),
}

/** One thing asked of someone, and what to tell them when it is not so. */
export const Requirement = z.object({
  id: Id,
  condition: Condition,
  /** When this is not asked after all. */
  unless: Condition.optional(),
  /** What someone is told when this stands in their way. Said for them from the condition when left out. */
  reason: line(400).optional(),
})
export type Requirement = z.infer<typeof Requirement>

const ExampleBase = {
  id: Id,
  /** "A neighbor who is 17". */
  title: line(),
  /** Every fact the policy asks for, by its id. */
  facts: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
}

/**
 * A situation, and what should happen in it: the organization's own answer,
 * never one taken from the policy, which is what it is there to check.
 */
export const PermissionExample = z.object({
  ...ExampleBase,
  expect: z.object({
    allow: z.boolean(),
    /** For a no: exactly the requirements that stand in the way, when it says. */
    because: z.array(Id).optional(),
  }),
})
export type PermissionExample = z.infer<typeof PermissionExample>

export const ChoiceExample = z.object({ ...ExampleBase, expect: z.object({ outcome: Id }) })
export type ChoiceExample = z.infer<typeof ChoiceExample>
export type Example = PermissionExample | ChoiceExample

/**
 * Whether someone may do something: "An applicant may become a member only if
 * all of these are true…"; or whether something is so, for what other rules
 * go by: "A member is in good standing only if…". Every requirement has to be
 * met.
 */
export const PermissionPolicy = z.object({
  ...described,
  kind: z.literal('permission'),
  /** Who, or what: "An applicant". */
  subject: line(),
  /** `is` for saying what counts as something, and `are` for things in the plural: "A garden’s records are kept well". `may` when left out. */
  verb: z.enum(['may', 'is', 'are']).optional(),
  /** What they may then do, or are: "become a member", "in good standing". */
  action: line(),
  facts: z.array(Fact).max(40),
  requirements: z.array(Requirement).max(40),
  /** It asks nothing of anybody, and is meant to: whoever asks is a member. */
  always: z.literal(true).optional(),
  examples: z.array(PermissionExample).max(100),
})
export type PermissionPolicy = z.infer<typeof PermissionPolicy>

/** Whether a permission says what counts as something, rather than what someone may do. */
export const saysWhatIs = (policy: Pick<PermissionPolicy, 'verb'>): policy is { verb: 'is' | 'are' } => policy.verb === 'is' || policy.verb === 'are'

/**
 * The role that an answer is, for a program to go by: the same names that
 * another service assigns people to. Or another policy, where whose it is
 * turns on something more. Worked out as the policies are compiled, from what
 * the answer says: see `authority.ts`.
 */
export const Authority = z.union([
  z.enum(['membership', 'officers', 'board', 'executive']),
  z.templateLiteral([z.enum(['position:', 'committee:', 'policy:']), z.string().regex(ID_PATTERN).max(MAX_ID)]),
])
export type Authority = z.infer<typeof Authority>

/** One answer, and when it is the one. */
export const Case = z.object({ id: Id, condition: Condition, outcome: Id })
export type Case = z.infer<typeof Case>

/**
 * Which of several answers: "A purchase is approved by the treasurer, if…".
 * The first case that fits is the answer, and `otherwise` when none does.
 */
export const ChoicePolicy = z.object({
  ...described,
  kind: z.literal('choice'),
  /** The start of a sentence each outcome ends: "A purchase is approved by". */
  lead: line(),
  outcomes: z.array(z.object({ id: Id, label: line(), authority: Authority.optional() })).max(20),
  cases: z.array(Case).max(40),
  otherwise: Id.optional(),
  facts: z.array(Fact).max(40),
  examples: z.array(ChoiceExample).max(100),
})
export type ChoicePolicy = z.infer<typeof ChoicePolicy>

/** What somebody can be bound to: the bylaws, or an article or section of them; a chapter of the P&P, or a part of one; or one policy. */
export const BoundTo = z
  .string()
  .max(400)
  .regex(/^(bylaws(\/[a-z][a-z0-9-]*){0,3}|pnp(\/[a-z][a-z0-9-]*)+|policies\/[a-z][a-z0-9-]*)$/)
export type BoundTo = z.infer<typeof BoundTo>

/** What a policy that binds somebody comes to, told apart by what it says. */
export const AgreedDigest = z.string().regex(/^[0-9a-f]{64}$/)

/** Something signed with a key, that anybody can check: a compact JWS. */
export const Signed = z.string().max(4000).regex(/^[\w-]+\.[\w-]+\.[\w-]+$/)

/**
 * That a signature came from the organization's own site: what was signed,
 * signed again with the key the site had that day, which is in it. The site has
 * another every month, and none for long, so with it comes what shows that this
 * one is the same organization's as signed before: `since` then, each key signed
 * by the one before it. See `proofs.ts`.
 */
export const Proof = z.object({ signed: Signed, since: z.array(Signed).max(1000).optional() })
export type Proof = z.infer<typeof Proof>

/**
 * An organization's signature: the name of whoever signed for it, and as what
 * they did; or its seal, in place of a name or beside one.
 */
export const Signature = z
  .object({
    /** The day it was signed. */
    on: Day,
    /** The name they signed. */
    name: line(200).optional(),
    /** What they hold, which lets them: "President". */
    as: line(200).optional(),
    seal: z.literal(true).optional(),
    /** Signed on paper, and written down here by an officer who has seen it. */
    paper: z.literal(true).optional(),
    proof: Proof.optional(),
  })
  .refine(({ name, seal }) => Boolean(name || seal), 'A signature is a name, or the seal')
export type Signature = z.infer<typeof Signature>

/**
 * Both sides signing it: the whole of it the first time, and what has changed
 * since they last did each time after. It is of the documents that were in
 * force at one moment, which is all that has to be kept of what was signed:
 * they are the same whenever they are asked for.
 */
export const Signing = z.object({
  asOf: z.iso.datetime(),
  /** What they said of it, told apart by what they said: see `agreed.ts`. */
  digest: AgreedDigest,
  /** What it bound them to by then, and on which terms: what is gone by until they sign again. */
  to: z.array(BoundTo).max(60),
  /** Every policy among that, by its id: one that was added since binds nobody who has not signed it. */
  policies: z.array(Id).max(400),
  terms: z.array(Term).max(40).optional(),
  us: Signature.optional(),
  them: Signature.optional(),
})
export type Signing = z.infer<typeof Signing>

/**
 * Who a policy binds, and to what, which makes it a binding policy: one
 * affiliate, or everyone that is one kind of affiliate. What they are bound to
 * stays as it was adopted, and says nothing of who they are, so another one is
 * bound by a policy of its own, or by becoming a licensee, and never by
 * changing the agreement itself. See `bindings.ts`.
 */
export const Binds = z.object({
  who: z.templateLiteral([z.enum(['affiliate:', 'affiliation:']), z.string().regex(ID_PATTERN).max(MAX_ID)]),
  to: z.array(BoundTo).max(60),
  /**
   * Where it takes both sides to sign, as an agreement does: each time they
   * have, the latest last. Adopting it authorizes it, as a board does before
   * its president signs, and it is in effect once both have. Left out, it is
   * in effect as soon as it is adopted.
   */
  signings: z.array(Signing).max(200).optional(),
})
export type Binds = z.infer<typeof Binds>

/**
 * That this organization agrees to be bound by a policy that another adopted,
 * as a garden does to its land trust's: decided here the way anything is, and
 * before anybody signs for it. What was agreed to is the policy as it read then.
 */
export const Agrees = z.object({
  /** The other organization, by its documents' namespace. */
  with: Namespace,
  /** Its binding policy, by its id there. */
  to: Id,
  /** What that said, and what it binds this one to: see `agreed.ts`. */
  digest: AgreedDigest,
})
export type Agrees = z.infer<typeof Agrees>

/** Something to keep to, rather than to decide: its words, and what they settle. */
export const StatementPolicy = z.object({
  ...described,
  kind: z.literal('statement'),
  text: prose(),
  /** Whom it binds, and to what: its terms are then what those policies go by for them. */
  binds: Binds.optional(),
  /** That this organization agrees to be bound by another's: see `Agrees`. */
  agrees: Agrees.optional(),
})
export type StatementPolicy = z.infer<typeof StatementPolicy>

export const Policy = z.discriminatedUnion('kind', [PermissionPolicy, ChoicePolicy, StatementPolicy])
export type Policy = z.infer<typeof Policy>
export type PolicyKind = Policy['kind']
/** A policy that decides something, and so is asked, compiled and tested. */
export type DecidingPolicy = PermissionPolicy | ChoicePolicy

export const decides = (policy: Policy): policy is DecidingPolicy => policy.kind !== 'statement'

/*
 * Procedures.
 */

/** A policy a step turns on, and what happens when the answer is no. */
export const StepPolicy = z.object({
  policy: Id,
  /** "Tell them what stands in the way; they can ask again once it is settled." */
  otherwise: line(600).optional(),
  /** The step to go to then; `end` stops there. */
  goTo: z.union([Id, z.literal('end')]).optional(),
})
export type StepPolicy = z.infer<typeof StepPolicy>

/** One thing somebody does: "The applicant" "fills in the membership form". */
export const Step = z.object({
  id: Id,
  actor: line(),
  action: line(400),
  details: prose(4000).optional(),
  policies: z.array(StepPolicy).max(10),
})
export type Step = z.infer<typeof Step>

/** How something is done, from what sets it off to how it ends. */
export const Procedure = z.object({
  id: Id,
  title: line(),
  purpose: prose(2000).optional(),
  /** "Someone asks to join". */
  trigger: line(400).optional(),
  /** "They are a member, and have been told so". */
  outcome: line(400).optional(),
  steps: z.array(Step).max(60),
  /** Which item of the checklist it was written for: see `checklist.ts`. */
  covers: Id.optional(),
  /** Whose it was, or is: see `inherit.ts`. */
  from: Id.optional(),
  /** The words that set it, where a document has them: kept beside them, and its steps are how a program reads them. */
  setIn: SetIn.optional(),
  /**
   * The routine it carries out, where it is one: a schedule a policy settles,
   * by the policy and the term. It is done as often as that says, and has no
   * timing of its own: whoever adopted the policy sets how often, and whoever
   * adopted this, how. See `routines.ts`.
   *
   * `assignedBy` is who asks somebody to do it each time, where the body that
   * adopted it says: "the Watering Coordinator". Where it does not, and a
   * committee sees that the routine is done, that committee's head does.
   */
  carriesOut: z.object({ policy: Id, term: Id, assignedBy: line().optional() }).optional(),
})
export type Procedure = z.infer<typeof Procedure>

/*
 * The two documents, and who looks after them.
 */

/**
 * A piece of a section's words, or a part's, that is a rule of its own: an
 * item of a list, as "2. Harvesting any plot but your own is prohibited", a
 * few items that make one rule, or a paragraph or more. It has a page of its own, with its words and the policies
 * read from them, so that it can be pointed at without all that is around it.
 *
 * `text` is whole lines of those words exactly, its mark in a list with them:
 * the words stay the section's, which prints and is agreed to as one, and this
 * only says which of them are read together. Its title is no part of them.
 * See `passages.ts`.
 */
export const Passage = z.object({
  id: Id,
  title: line(),
  text: prose(),
  /** The policy read from it, and any more it sets: a passage may only make a position, or a committee, which is set in it. */
  policy: Id.optional(),
  also: z.array(Id).max(20).optional(),
  /**
   * The policies it is read with, which are read from other words: where a
   * rule is said twice, as in the bylaws and again in the rules on the gate,
   * or in two places a little at a time. There is one of it, and these words
   * lead to it.
   */
  readWith: z.array(Id).max(20).optional(),
})
export type Passage = z.infer<typeof Passage>

/**
 * A part of a document adopted as it is written, as an agreement: its heading
 * exactly as it is printed, number and all ("§ 2.2.1 Checks", "(D) GARDEN
 * USE"), the words under it, which are binding, the policies read from them,
 * and the parts under it, as deep as the document goes.
 */
export const Part = z.object({
  id: Id,
  title: line(),
  text: prose().optional(),
  /** The policy read from its words, and any more they set: how a program reads them. */
  policy: Id.optional(),
  also: z.array(Id).max(20).optional(),
  /** What of its words are rules of their own. */
  passages: z.array(Passage).max(60).optional(),
  /** Which item of the checklist it settles: see `checklist.ts`. */
  covers: Id.optional(),
  get parts() {
    return z.array(Part).max(60).optional()
  },
  /** Its words after its own parts, as a note on all of them. */
  closing: prose(4000).optional(),
})
export type Part = z.infer<typeof Part>

export const Chapter = z.object({
  id: Id,
  title: line(),
  intro: prose(4000).optional(),
  /** A document it is, adopted as it is written: its parts, each under its own heading, between its intro and its closing words. */
  parts: z.array(Part).max(60).optional(),
  /** A document's words after its last part, as where it is signed. */
  closing: prose(4000).optional(),
  /** The policies read from a document's own words, its opening and closing ones: how a program reads them. */
  policy: Id.optional(),
  also: z.array(Id).max(20).optional(),
  /** What of its opening words, or its closing ones, are rules of their own. */
  passages: z.array(Passage).max(60).optional(),
  /** The standard agreement a document is, for the services that apply it, clause by clause: see `standards.ts`. */
  standard: StandardName.optional(),
  /** The committee whose approval a change to it takes. */
  owner: Id.optional(),
  /**
   * Who adopted it, where only they change it: the members, at a meeting; or
   * the board, and no executive committee that acts for it. It is where it is
   * kept, and who it is said to be by.
   */
  adoptedBy: z.enum(['membership', 'board']).optional(),
  /**
   * It is a program: something the group puts on for people, as a weekly
   * concert or a class, with the policies and procedures it runs by. The
   * committee that looks after it starts and ends it. See `programs.ts`.
   */
  program: z.literal(true).optional(),
  procedures: z.array(Id),
  /** The policies printed in full here. Each is in one place, and referred to from any other. */
  policies: z.array(Id),
  /** Whose it was, or is: see `inherit.ts`. */
  from: Id.optional(),
})
export type Chapter = z.infer<typeof Chapter>

/**
 * A section of the bylaws: the organization's words, or a policy. Where it has
 * words, they are what is binding, and its policy, with any more it has, is
 * how a program reads them; where it has none, its policy's words are.
 */
export const Section = z.object({
  id: Id,
  title: line(),
  text: prose().optional(),
  policy: Id.optional(),
  /** More policies its words set, besides `policy`: each kept with it, and printed nowhere else. Only for a section with words. */
  also: z.array(Id).max(20).optional(),
  /** What of its words are rules of their own. */
  passages: z.array(Passage).max(60).optional(),
  /** Which item of the checklist it settles: see `checklist.ts`. */
  covers: Id.optional(),
})
export type Section = z.infer<typeof Section>

/** The policies read from a section's words as a whole, or a passage's: its own, then any more they set. */
export const ownPoliciesIn = (section: Pick<Section, 'policy' | 'also'>): Id[] => [...(section.policy ? [section.policy] : []), ...(section.also ?? [])]

/** Every policy a section holds: those of its words as a whole, then each passage's. */
export const policiesIn = (section: Pick<Section, 'policy' | 'also' | 'passages'>): Id[] => [...ownPoliciesIn(section), ...(section.passages ?? []).flatMap(ownPoliciesIn)]

/** Every heading something can be set in, as `setIn` names it: each section of the bylaws, each document in the P&P and each part of one, and each passage of any. */
export const headingsOf = (handbook: Pick<Handbook, 'bylaws' | 'pnp'>): Set<string> => {
  const withPassages = (at: string, { passages }: Pick<Section, 'passages'>) => [at, ...(passages ?? []).map(({ id }) => `${at}/${id}`)]
  return new Set([
    ...handbook.bylaws.articles.flatMap((article) => article.sections.flatMap((section) => withPassages(`bylaws/${article.id}/${section.id}`, section))),
    ...handbook.pnp.chapters.flatMap((chapter) => [...withPassages(`pnp/${chapter.id}`, chapter), ...partsOf(chapter).flatMap(({ part, above }) => withPassages(['pnp', chapter.id, ...above.map(({ id }) => id), part.id].join('/'), part))]),
  ])
}

/** Every part of a chapter's document, in the order it is printed, each with the parts it is under, outermost first. */
export const partsOf = (chapter: Pick<Chapter, 'parts'>): Array<{ part: Part; above: Part[] }> => {
  const all: Array<{ part: Part; above: Part[] }> = []
  const walk = (parts: readonly Part[], above: Part[]) => {
    for (const part of parts) {
      all.push({ part, above })
      walk(part.parts ?? [], [...above, part])
    }
  }
  walk(chapter.parts ?? [], [])
  return all
}

/** Every policy a chapter holds: those in it, and where it is a document, those read from its words. */
export const policiesHeld = (chapter: Pick<Chapter, 'policy' | 'also' | 'parts' | 'policies'>): Id[] => [
  ...new Set([...chapter.policies, ...policiesIn(chapter), ...partsOf(chapter).flatMap(({ part }) => policiesIn(part))]),
]

export const Article = z.object({
  id: Id,
  title: line(),
  sections: z.array(Section).max(60),
  /** Whose it was, or is: see `inherit.ts`. */
  from: Id.optional(),
})
export type Article = z.infer<typeof Article>

/**
 * What it takes to change the bylaws, kept with them: changing this is an
 * amendment too, under the rules in force and never the ones proposed.
 */
export const BylawsChanges = z.object({
  /** How long a change is in front of the members before they vote. */
  noticeDays: z.number().int().min(0).max(365),
  /** The share of the votes cast it takes, or, as `present`, of the members who take part, abstaining or not; more than it, or at least it. */
  votes: z.object({
    numerator: z.number().int().min(1),
    denominator: z.number().int().min(1),
    atLeast: z.boolean(),
    of: z.enum(['present']).optional(),
  }),
  /** The share of those entitled to vote who have to have, when there is a quorum. */
  quorum: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1) }).optional(),
  /** More than this share of everyone entitled to vote, and no notice is needed. Never, when left out. */
  withoutNotice: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1) }).optional(),
  /** Another organization that has to agree as well, in writing, by its name: the one this one supports, or is a part of. */
  consent: line(LONGEST_NAME).optional(),
  /** Whether the words of a change are voted on as they were sent, or can still be changed at the meeting `within` that. Where nobody has said, the words of the bylaws count, and else they are voted on as they were sent: see `canChangeAtMeeting`. */
  atMeeting: z.enum(['as-sent', 'within']).optional(),
  /** The section of the bylaws that sets these, where they have one: there is then no article written from them. */
  setIn: SetIn.optional(),
})
export type BylawsChanges = z.infer<typeof BylawsChanges>

/** What it takes to change the P&P, besides every owner of what is changed. */
export const ProceduresChanges = z.object({
  /** How many people approve it for each part it touches. */
  approvals: z.number().int().min(1).max(20),
  /** The days an organization that follows these documents has to look over a change to them, and go by it. No set time when left out. */
  affiliatesWithin: z.number().int().min(1).max(730).optional(),
  /** A committee can leave a change to another one's say, by referring it there. Without this it is written there, and comes back for its own. See `referrals.ts`. */
  referredDecide: z.literal(true).optional(),
})
export type ProceduresChanges = z.infer<typeof ProceduresChanges>

/**
 * A body a position sits on: the officers, the board, the executive
 * committee, or a committee by its id. See `bodies.ts` for which there are. What somebody may do here follows from these.
 */
export const BodyRef = z.union([
  z.enum(['officers', 'board', 'executive']),
  z.templateLiteral(['committee:', z.string().regex(ID_PATTERN).max(MAX_ID)]),
])
export type BodyRef = z.infer<typeof BodyRef>

export const CHOSEN = ['elected', 'appointed', 'volunteers'] as const

/**
 * A part in running the organization, whoever has it: the secretary, the head
 * of the tool committee. This says that there is one, what it does and where
 * it sits. Who holds it is not here, nor for this service to say: another one
 * assigns people to positions, and knows them by these ids.
 */
export const Position = z.object({
  id: Id,
  /** "Secretary". */
  title: line(),
  /** "Keeps the list of members and the minutes." */
  duties: prose(2000).optional(),
  /** How somebody comes to hold it. */
  chosen: z.enum(CHOSEN).optional(),
  on: z.array(BodyRef).max(20),
  /** Signs for the organization what it has decided to: see `signatoriesOf` in `bindings.ts`. */
  signs: z.literal(true).optional(),
  /** Which of the basics wrote it: see `basics.ts`. */
  covers: Id.optional(),
  /** The words that make it, where the documents have them, as the bylaws' section on the officers. */
  setIn: SetIn.optional(),
})
export type Position = z.infer<typeof Position>

/** How a member comes to be on a committee: any of them can join it, they ask its head, or its members vote. */
export const JOINING = ['open', 'head', 'vote'] as const
export type Joining = (typeof JOINING)[number]

/** The day a regular meeting is on, and from when to when: a time that is not said is not known. */
const ON_A_DAY = {
  day: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']),
  starts: TimeOfDay.optional(),
  ends: TimeOfDay.optional(),
  /** The months it is in, where that is not all year: all of them, whatever `often` means by itself. */
  months: Months.optional(),
}
const IN_A_WEEK = z.enum(['first', 'second', 'third', 'fourth', 'last'])
const MONTHLY_OR_FEWER = z.enum(['monthly', 'every-two-months', 'quarterly', 'yearly'])

/**
 * The day a committee meets on, the same every time: as the members do, or
 * every week, or twice a month. Every other month starts in January, four
 * times a year is January, April, July, and October, and once a year is January:
 * unless it says its months.
 */
export const CommitteeDay = z.discriminatedUnion('often', [
  z.object({ often: MONTHLY_OR_FEWER, week: IN_A_WEEK, ...ON_A_DAY }),
  z.object({ often: z.literal('twice-a-month'), week: z.enum(['first-and-third', 'second-and-fourth']), ...ON_A_DAY }),
  z.object({ often: z.literal('weekly'), ...ON_A_DAY }),
])
export type CommitteeDay = z.infer<typeof CommitteeDay>

/**
 * People who do a part of the organization's work: keep the tool shed, run the
 * events, spend what is set aside for it. Some look after a part of the P&P
 * besides, which is a chapter's `owner` to say, and many look after none.
 */
export const Committee = z.object({
  id: Id,
  /** "Membership committee". */
  name: line(),
  purpose: prose(2000).optional(),
  /** Whose it is, where there is a board: the board's, made from its directors and answering to it. The organization's own when left out. */
  of: z.literal('board').optional(),
  /** A task force: created by a vote for a single job, which its purpose says, and done once it has reported on that. */
  taskForce: z.literal(true).optional(),
  /** The day a task force is to report by, where one was set. */
  reportsBy: Day.optional(),
  /** What it handles, a line for each: "Books the hall", "Spends up to its budget". */
  handles: z.array(line(300)).max(40).optional(),
  /**
   * The position on it that heads it: chairs its meetings, and keeps its
   * minutes and records, as Robert's Rules has the chair of a small committee
   * do. See `committeesOf` in `authority.ts`.
   */
  head: Id.optional(),
  /** A secretary of its own, which a large committee names: the position on it that keeps its minutes and records in its head's place. */
  secretary: Id.optional(),
  /** Which way somebody joins it. Who may join a committee at all is for the policy on that to say. Left out where the documents don't say. */
  joining: z.enum(JOINING).optional(),
  /** Its regular meeting, which whoever is on it comes to. Left out where the documents name no day: it can meet all the same. */
  meets: CommitteeDay.optional(),
  /** The words that make it, where the documents have them, as the bylaws' section on a committee. */
  setIn: SetIn.optional(),
})
export type Committee = z.infer<typeof Committee>

/**
 * What another organization can be to this one, as its documents make it: a
 * member garden, by a section of its bylaws; a licensee, by the license
 * agreement it signs with each. It is a matter of policy, so it names the
 * words that make it so, and is kept beside them.
 */
export const Affiliation = z.object({
  id: Id,
  /** What one is called: "Licensee". */
  name: line(),
  /** The words that make one: the bylaws' section on who belongs, or an agreement in the P&P. */
  setIn: SetIn.optional(),
})
export type Affiliation = z.infer<typeof Affiliation>

/**
 * Where an organization's own service is: somewhere this one sends what it
 * adopts, and signed, so always over TLS, but on somebody's own machine.
 */
export const isServiceUrl = (url: string): boolean => {
  if (!URL.canParse(url)) return false
  const { protocol, hostname, username, password, search, hash } = new URL(url)
  if (username || password || search || hash) return false
  return protocol === 'https:' || (protocol === 'http:' && (hostname === 'localhost' || hostname.endsWith('.localhost')))
}

/** The same address, however somebody writes it: `Maple.Example:443/procedure/`. What is signed for it names it as this does. */
export const asServiceUrl = (url: string): string => new URL(url).href.replace(/\/+$/, '')

/**
 * An organization affiliated with this one, which goes by its documents: a
 * garden of a land trust's. Who they are is adopted like the rest, so nobody is
 * given the documents, or told of a change to them, that has not been agreed to.
 */
export const Affiliate = z.object({
  id: Id,
  /** Its name, in full: "Maple Street Garden". */
  name: line(),
  /** What it is to this one: each an affiliation's id. */
  affiliations: z.array(Id).max(20),
  /** Its own procedure service, where it has one: it is told there of what is adopted here. */
  url: z.string().max(400).refine(isServiceUrl, 'It is not a whole https address').overwrite((url) => (isServiceUrl(url) ? asServiceUrl(url) : url)).optional(),
})
export type Affiliate = z.infer<typeof Affiliate>

export const isTimeZone = (zone: string): boolean => {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: zone }))
  } catch {
    return false
  }
}

export const Organization = z.object({
  /** As its documents call it: "Maple Street Community Garden". */
  name: line(),
  /**
   * What its rules are kept under, as `handbook.<namespace>`, apart from those
   * of any organization it follows and any that follows it: `mlt`. What each
   * that follows it knows it by, as its origin's id. Made from its name when
   * left out: see `namespaceOf`.
   */
  namespace: Namespace.optional(),
  /**
   * The tenants its documents are for, where one distribution serves several
   * organizations, each from a folder of its own: what a service asks with as
   * `tenant`, as a site's hostname. Kept in the distribution's `.manifest`, so
   * each standard takes the answers of the tenant asking. For every tenant when
   * left out.
   */
  tenants: z.array(z.string().trim().min(1).max(253).regex(/^[a-z0-9.-]+$/)).min(1).max(20).optional(),
  /** ISO 4217. */
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** Who acts between the members' meetings: see `bodies.ts`. An executive committee when left out. */
  leads: z.enum(['board', 'both']).optional(),
  /** What its board is called, where it has one: "Board of Directors". */
  board: line().optional(),
  /** The officers are not directors, where there is a board. They are when left out. */
  officersApart: z.literal(true).optional(),
  /** What it calls its executive committee, if it is something else: "Steering Committee". */
  executive: line().optional(),
  /** What it calls whoever belongs to it and votes, if it is not "member": "resident", "residents". See `calling.ts`. */
  member: z.object({ one: line(40).min(1), many: line(40).min(1) }).optional(),
  /** What it calls the organizations that belong to it, in a federation: each sends delegates, who are who meets and votes. See `library/delegates.ts`. */
  sends: z.object({ one: line(40).min(1), many: line(40).min(1) }).optional(),
  /** Its board alone decides: nobody else belongs to it with a vote, and its directors are who meets and votes. */
  boardRun: z.literal(true).optional(),
  /**
   * IANA: "America/New_York". A meeting in the evening is already the next day
   * in UTC, and what it adopted should be dated the day it was.
   */
  timeZone: z
    .string()
    .max(60)
    .refine((zone) => isTimeZone(zone))
    .optional(),
})
export type Organization = z.infer<typeof Organization>

/**
 * What an organization's rules are kept under: its own namespace, or one made
 * from its name, which keeps its digits: `11th-street-community-garden`.
 */
export const namespaceOf = (organization: Pick<Organization, 'name' | 'namespace'>): Namespace => {
  if (organization.namespace) return organization.namespace
  const made = organization.name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '')
  return made && isNamespace(made) ? made : 'organization'
}

/** A committee to pick, before it is one. */
export const SuggestedCommittee = Committee.pick({ name: true, purpose: true, handles: true }).extend({
  /** One whose head would have a seat on the executive committee, and so one for the bylaws to name. */
  seated: z.literal(true).optional(),
})
export type SuggestedCommittee = z.infer<typeof SuggestedCommittee>

/**
 * Something an organization asks its local groups to settle, each in its own
 * way: in their bylaws, or as a procedure. With something to start from, if
 * it has one: an example of the library's, or a rule or procedure of its own.
 *
 * One that goes by the name of an item everybody has on their list is there in
 * its place: so a land trust can say which committees a garden usually has.
 */
export const Ask = z.object({
  id: Id,
  title: line(),
  /** What it wants to know: "How do people in your neighborhood hear of a meeting?" */
  asks: line(400).optional(),
  place: z.enum(['bylaws', 'pnp']),
  /** How far along a group is when it comes to need this: one of the milestones in `milestones.ts`. Without one, it is when everybody comes to the item it stands in for, or with the rest of what this organization asks. */
  milestone: Id.optional(),
  starter: Id.optional(),
  procedure: Id.optional(),
  policy: Id.optional(),
  /** Which committees to start from, for the item that makes them. */
  committees: z.array(SuggestedCommittee).max(20).optional(),
  /** What the questions of its template start from, by each one's id, where a group like theirs would say something else than most: a list, for one with something on each line. */
  answers: z.record(Id, z.union([z.string().max(5000), z.array(line(400)).max(60)])).optional(),
})
export type Ask = z.infer<typeof Ask>

/** What a group does, or has: see `about.ts`. */
export const ABOUT = ['space', 'volunteers', 'staff', 'help', 'programs', 'children', 'gifts', 'awards', 'shares', 'grows', 'homes', 'animals'] as const
export const About = z.enum(ABOUT)
export type About = z.infer<typeof About>

/** What this organization has said about the checklist: see `checklist.ts`. */
export const Checklist = z.object({
  /** What it does, or has, which says what is on its list. Never asked, when left out. */
  about: z.array(About).max(ABOUT.length).optional(),
  /** Items it does without. */
  unneeded: z.array(Id).max(200).optional(),
  /** Why it does without some of them, by the item's id, where it says: for a parent that asked, as much as for itself. */
  because: z.record(Id, line(400)).optional(),
  /** What it asks of its local groups. */
  local: z.array(Ask).max(60).optional(),
})
export type Checklist = z.infer<typeof Checklist>

/**
 * What the checks found that an inconsistency was noted from: which kind of
 * finding, and the line of an agenda it is about, by its policy, its routine,
 * and its own id; whoever it is asked by, where it is somebody; and what was
 * so then, the months of each side, or numbers. That one is not
 * found again while all of it is so, and no other goes with it: see
 * `consistent.ts`.
 */
export const NotedFrom = z.object({
  ...{ id: Id, in: Id, routine: Id, line: Id, of: Namespace.optional() },
  /** The months the other side has, and those that this one has. */
  says: Months.optional(),
  months: z.array(Month).max(12).optional(),
  /** How many years a term is, and how many it is from one election to the next. */
  years: z.number().positive().optional(),
  every: z.number().int().positive().optional(),
  /** What the numbers for changing the bylaws ask, where a policy asks for less. */
  asked: line(200).optional(),
})
export type NotedFrom = z.infer<typeof NotedFrom>

/**
 * Somewhere the documents disagree with themselves, or say too little for two
 * people to apply them alike: found when they were written down as they
 * stand, and kept for the group to settle when it can, by changing them.
 * Until it does, the policies keep to one reading, and say which. See
 * `inconsistencies.ts`.
 */
export const Inconsistency = z.object({
  id: Id,
  /** What it is about: "Who approves an expense above $60". */
  title: line(),
  /** What the group would have to decide: "Does an expense above $60 take two officers, or the Executive Committee?" */
  question: line(400),
  /** What each of the passages that disagree says, and where. */
  says: prose(4000),
  /** Which reading the policies keep to meanwhile. */
  reading: prose(2000).optional(),
  /** The policies whose words disagree, or that keep to that reading. */
  policies: z.array(Id).max(20),
  /** What the checks found, where it was noted from that: nothing, for one that somebody wrote. */
  finding: NotedFrom.optional(),
})
export type Inconsistency = z.infer<typeof Inconsistency>

/**
 * An organization some of this came from: a previous group, whose documents
 * were taken over and are this one's now; or a parent, whose rules this one
 * follows and leaves as they are.
 */
/** Where a parent's documents are, as files, from an organization's own: up out of them, and down into the parent's. */
const PARENT_FOLDER = /^(?:\.\.\/)+[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/

/**
 * When an organization has a regular meeting, as its documents settle it: see
 * `meeting-days.ts`.
 */
export const RegularMeeting = z.object({
  /** Whose it is: those who vote on everything, a board, or the executive committee. */
  who: z.enum(['members', 'board', 'executive']),
  /** The policy that says so, there. */
  policy: Id,
  often: MONTHLY_OR_FEWER,
  week: IN_A_WEEK,
  ...ON_A_DAY,
})
export type RegularMeeting = z.infer<typeof RegularMeeting>

/** When a sponsor wants the reports of those it sponsors: the months, and by which day, in its own words. */
export const ReportDates = z.object({ months: Months, due: line().optional() })
export type ReportDates = z.infer<typeof ReportDates>

/** The day a fiscal year starts on: May 1. */
export const YearStart = z.object({ month: Month, day: z.number().int().min(1).max(31) })
export type YearStart = z.infer<typeof YearStart>

export const Origin = z.object({
  /** A parent's namespace, as its documents keep it; a previous organization's id. */
  id: Namespace,
  name: line(),
  kind: z.enum(['previous', 'parent']),
  /** Which version of theirs it was, where they number them. */
  version: z.number().int().min(1).optional(),
  /**
   * For a parent: each thing of theirs that is followed, and a digest of it as
   * it came, by which the checks know that nobody here has changed it.
   */
  holds: z.record(z.string(), z.string()).optional(),
  /** For a parent: what it asks of the groups that follow it. */
  asks: z.array(Ask).max(60).optional(),
  /** For a parent: when it has its regular meetings, for the groups that follow it to keep clear of. */
  meetings: z.array(RegularMeeting).max(10).optional(),
  /** For a parent that sponsors those who follow it: when it wants their reports, for their own year to start from. */
  reports: ReportDates.optional(),
  /** For a parent whose documents bind those who follow it to its fiscal year: when that starts. */
  fiscalYear: YearStart.optional(),
  /**
   * For a parent whose documents are kept beside these as files, as a
   * submodule: where they are, from these: `../parents/manhattanlandtrust/org/policies`.
   */
  folder: z.string().max(400).regex(PARENT_FOLDER).optional(),
  /**
   * For a parent kept as files: the words here that mean one of its
   * documents, each linked to that document's folder there, wherever these
   * documents say them: `{"MLT license agreement": "membership/license-agreement"}`.
   */
  links: z.record(z.string().min(1).max(200), z.string().max(400).regex(/^[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/)).optional(),
})
export type Origin = z.infer<typeof Origin>

/**
 * What was answered to the questions of an item of the checklist, or of an
 * example, as a form sends it: see `questions.ts`. It says nothing by itself,
 * and is there to start from when they are asked again.
 */
export const Said = z.record(Id, z.union([prose(4000), z.array(line()).max(100), z.array(z.record(Id, line(400))).max(40)]))
export type Said = z.infer<typeof Said>

/** A basic of the bylaws, or an example of the library's, by its id: what wrote something. */
export const Source = z.templateLiteral([z.enum(['basic:', 'starter:']), z.string().regex(ID_PATTERN).max(MAX_ID)])
export type Source = z.infer<typeof Source>

/**
 * What a basic or an example wrote, kept by the path of what it wrote: so that
 * when it would write something else for the same answers, which is when it
 * has been improved, the group can be told. See `updates.ts`.
 */
export const Written = z.object({
  by: Source,
  /** A digest of what it wrote. */
  digest: z.string().max(64),
  /** Which release of it wrote it: see `releases.ts`. Not noted before there were releases. */
  of: z.string().max(64).optional(),
})
export type Written = z.infer<typeof Written>

/**
 * What of the documents an organization keeps in its repository, as files the
 * site is built from, and not only here: see `repository.ts`.
 */
export const Repository = z.object({
  /** A digest of all of it, by which one deployment's is told from another's. */
  digest: z.string().max(64),
  /** When the site it came with was built: a later one's takes its place, and an earlier one's never does. */
  builtAt: z.iso.datetime(),
  /** Where it is kept, for whoever would change it there. */
  url: z.url({ protocol: /^https?$/ }).max(400).optional(),
  /** Each thing of it, and a digest of it as it came, by which the checks know that nobody here has changed it. */
  holds: z.record(z.string().max(200), z.string().max(64)),
  /**
   * Whether a draft here can change it all the same, by proposing it there: see
   * `pulls.ts`. As the site is set up when it is read, and never kept.
   */
  changeable: z.boolean().optional(),
  /** Whether anybody at all can read it where it is kept. As the site was built, and never kept. */
  public: z.boolean().optional(),
})
export type Repository = z.infer<typeof Repository>

/** Everything, at one moment. */
export const Handbook = z.object({
  organization: Organization,
  bylaws: z.object({
    /** Their own title, as they print it, where they have one: what it says is binding too, as the names it gives. "Bylaws" where they have none. */
    title: line().optional(),
    articles: z.array(Article).max(60),
    changes: BylawsChanges,
  }),
  pnp: z.object({ chapters: z.array(Chapter).max(60), changes: ProceduresChanges }),
  procedures: z.record(Id, Procedure),
  policies: z.record(Id, Policy),
  committees: z.record(Id, Committee),
  positions: z.record(Id, Position),
  /** What another organization can be to this one, and those that are: see `affiliates.ts`. */
  affiliations: z.record(Id, Affiliation),
  affiliates: z.record(Id, Affiliate),
  origins: z.record(Id, Origin),
  checklist: Checklist.optional(),
  /** Where the documents disagree with themselves, still to be settled. */
  inconsistencies: z.array(Inconsistency).max(60).optional(),
  answers: z.record(Id, Said).optional(),
  written: z.record(z.string().max(200), Written).optional(),
  /** What of all this is kept in the organization's repository, where any is. */
  repository: Repository.optional(),
})
export type Handbook = z.infer<typeof Handbook>

/**
 * What it takes to adopt the first bylaws, with none in force that could ask
 * for anything: more for than against, and no notice. A new group adopts them
 * by a majority of whoever is there, as Robert's Rules have it. What changes
 * them after that takes what they say themselves.
 */
export const FIRST_ADOPTION: Readonly<BylawsChanges> = { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } }

/** A blank slate. A change to the bylaws takes two-thirds of the votes, and notice before the meeting, as Robert's Rules have it, until the organization says otherwise. */
export const emptyHandbook = (name = ''): Handbook => ({
  organization: { name, currency: 'USD' },
  bylaws: { articles: [], changes: { noticeDays: 14, votes: { numerator: 2, denominator: 3, atLeast: true } } },
  pnp: { chapters: [], changes: { approvals: 1 } },
  procedures: {},
  policies: {},
  committees: {},
  positions: {},
  affiliations: {},
  affiliates: {},
  origins: {},
})

/*
 * What is asked of a policy, and what it answers. `decision` in each policy's
 * Rego package is this, word for word.
 */

export interface PermissionAnswer {
  kind: 'permission'
  allow: boolean
  /** Each requirement that stands in the way, by its id, and what to tell someone about it. */
  reasons: Record<Id, string>
  /** Facts it was not told, or told in a form it cannot use. With any of these the answer is no. */
  missing: Id[]
  /** What it settles besides, where it does. */
  terms?: Record<Id, TermValue>
}

export interface ChoiceAnswer {
  kind: 'choice'
  /** Null when facts are missing. */
  outcome: Id | null
  label: string | null
  /** The role that is, where it is one: null where it is none, and left out of a policy whose answers never are. */
  authority?: Authority | null
  missing: Id[]
  terms?: Record<Id, TermValue>
}

/** What there is to keep to, which takes nothing to know. */
export interface StatementAnswer {
  kind: 'statement'
  statement: string
  terms: Record<Id, TermValue>
  missing: []
  /** A form, in parts, from the top of the page to its foot: see `form.ts`. */
  form?: ({ heading: string } | { words: string } | { question: Id })[]
  /** The questions of it that still need an answer. */
  unanswered?: Id[]
}

export type Answer = PermissionAnswer | ChoiceAnswer | StatementAnswer

/** Whether something failed because it does not fit the model: too long, say. */
export const isRefusal = (error: unknown): boolean => error instanceof z.ZodError
