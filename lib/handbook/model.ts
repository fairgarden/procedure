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

export const ID_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/
export const MAX_ID = 60

/** A name for a thing, in its path, its URL and its Rego package: `becoming_a_member`. */
export const Id = z
  .string()
  .max(MAX_ID)
  .regex(ID_PATTERN)
  .refine((id) => !RESERVED.has(id))
export type Id = z.infer<typeof Id>

/** A name made from a title, and not one of those `taken`. */
export const idFrom = (title: string, taken: Iterable<string> = [], fallback = 'untitled'): Id => {
  const used = new Set(taken)
  let base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[_0-9]+|_+$/g, '')
    .slice(0, MAX_ID - 4)
    .replace(/_+$/, '')
  if (!base) base = fallback
  // `_test` is what OPA and those who read a bundle take for a policy's tests.
  if (RESERVED.has(base) || /(^|_)test$/.test(base)) base = `${base}_rule`
  if (!used.has(base)) return base
  for (let n = 2; ; n += 1) if (!used.has(`${base}_${n}`)) return `${base}_${n}`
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
    type: z.literal('yes_no'),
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
    /** "a public event", "a private party". */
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

export const COMPARISONS = ['at_least', 'more_than', 'at_most', 'less_than', 'equals'] as const
export const Comparison = z.enum(COMPARISONS)
export type Comparison = z.infer<typeof Comparison>

/**
 * What a number is held against: a number, another number (or amount) among
 * the facts, or a share of one — two thirds of the votes cast. A share is kept
 * as a fraction, since two thirds is not any decimal.
 */
export const Quantity = z.union([
  z.object({ number: z.number() }),
  z.object({ fact: Id }),
  z.object({
    share: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1), of: Id }),
  }),
])
export type Quantity = z.infer<typeof Quantity>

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
const said = { id: Id, /** As it goes in the policy's words, which may be a sentence or nothing at all. */ label: prose(1000) }

/**
 * One thing a policy settles: a number of days, a month, who does something.
 * The policy's words are written with it, as `{notice}`, so that what people
 * read and what a program is told are one thing and cannot come to differ.
 */
export const Term = z.discriminatedUnion('type', [
  z.object({ ...term, type: z.literal('number'), value: z.number(), /** In the plural: "days". */ unit: line(40).optional() }),
  z.object({ ...term, type: z.literal('money'), value: z.number() }),
  z.object({
    ...term,
    type: z.literal('share'),
    /** More than it, or at least it. */
    value: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1), atLeast: z.boolean() }),
  }),
  z.object({ ...term, type: z.literal('yes_no'), value: z.boolean(), /** What the words say either way. */ yes: prose(1000), no: prose(1000) }),
  z.object({ ...term, type: z.literal('choice'), value: Id, choices: z.array(z.object(said)).min(1).max(40) }),
  z.object({ ...term, type: z.literal('text'), value: prose(4000) }),
  z.object({ ...term, type: z.literal('list'), value: z.array(z.object(said)).max(60) }),
])
export type Term = z.infer<typeof Term>

/** A term as a program is told it: a choice by its id, a list by theirs. */
export type TermValue = number | string | boolean | string[] | { numerator: number; denominator: number; at_least: boolean }

export const termValue = (term: Term): TermValue => {
  switch (term.type) {
    case 'share':
      return { numerator: term.value.numerator, denominator: term.value.denominator, at_least: term.value.atLeast }
    case 'list':
      return term.value.map(({ id }) => id)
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
  'records',
  'communications',
  'other',
] as const
export const Topic = z.enum(TOPICS)
export type Topic = z.infer<typeof Topic>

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
  /** `is` for saying what counts as something. `may` when left out. */
  verb: z.enum(['may', 'is']).optional(),
  /** What they may then do, or are: "become a member", "in good standing". */
  action: line(),
  facts: z.array(Fact).max(40),
  requirements: z.array(Requirement).max(40),
  /** It asks nothing of anybody, and is meant to: whoever asks is a member. */
  always: z.literal(true).optional(),
  examples: z.array(PermissionExample).max(100),
})
export type PermissionPolicy = z.infer<typeof PermissionPolicy>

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

/** Something to keep to, rather than to decide: its words, and what they settle. */
export const StatementPolicy = z.object({
  ...described,
  kind: z.literal('statement'),
  text: prose(),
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
})
export type Procedure = z.infer<typeof Procedure>

/*
 * The two documents, and who looks after them.
 */

/** A part of the P&P, which may be a committee's to look after. */
export const Chapter = z.object({
  id: Id,
  title: line(),
  intro: prose(4000).optional(),
  /** The committee whose approval a change to it takes. */
  owner: Id.optional(),
  procedures: z.array(Id),
  /** The policies printed in full here. Each is in one place, and referred to from any other. */
  policies: z.array(Id),
  /** Whose it was, or is: see `inherit.ts`. */
  from: Id.optional(),
})
export type Chapter = z.infer<typeof Chapter>

/** A section of the bylaws: the organization's words, or a policy, or words before one. */
export const Section = z.object({
  id: Id,
  title: line(),
  text: prose().optional(),
  policy: Id.optional(),
  /** Which item of the checklist it settles: see `checklist.ts`. */
  covers: Id.optional(),
})
export type Section = z.infer<typeof Section>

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
  /** The share of the votes cast it takes; more than it, or at least it. */
  votes: z.object({
    numerator: z.number().int().min(1),
    denominator: z.number().int().min(1),
    atLeast: z.boolean(),
  }),
  /** The share of those entitled to vote who have to have, when there is a quorum. */
  quorum: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1) }).optional(),
  /** More than this share of everyone entitled to vote, and no notice is needed. Never, when left out. */
  withoutNotice: z.object({ numerator: z.number().int().min(1), denominator: z.number().int().min(1) }).optional(),
})
export type BylawsChanges = z.infer<typeof BylawsChanges>

/** What it takes to change the P&P, besides every owner of what is changed. */
export const ProceduresChanges = z.object({
  /** How many people approve it for each part it touches. */
  approvals: z.number().int().min(1).max(20),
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
  /** Which of the basics wrote it: see `basics.ts`. */
  covers: Id.optional(),
})
export type Position = z.infer<typeof Position>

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
  /** What it handles, a line for each: "Books the hall", "Spends up to its budget". */
  handles: z.array(line(300)).max(40).optional(),
})
export type Committee = z.infer<typeof Committee>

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
 * Something an organization asks its local groups to settle, each in its own
 * way: in their bylaws, or as a procedure. With something to start from, if
 * it has one: an example of the library's, or a rule or procedure of its own.
 */
export const Ask = z.object({
  id: Id,
  title: line(),
  /** What it wants to know: "How do people in your neighborhood hear of a meeting?" */
  asks: line(400).optional(),
  place: z.enum(['bylaws', 'pnp']),
  starter: Id.optional(),
  procedure: Id.optional(),
  policy: Id.optional(),
})
export type Ask = z.infer<typeof Ask>

/** What this organization has said about the checklist: see `checklist.ts`. */
export const Checklist = z.object({
  /** Items it does without. */
  unneeded: z.array(Id).max(200).optional(),
  /** What it asks of its local groups. */
  local: z.array(Ask).max(60).optional(),
})
export type Checklist = z.infer<typeof Checklist>

/**
 * An organization some of this came from: a previous group, whose documents
 * were taken over and are this one's now; or a parent, whose rules this one
 * follows and leaves as they are.
 */
export const Origin = z.object({
  id: Id,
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

/** Everything, at one moment. */
export const Handbook = z.object({
  organization: Organization,
  bylaws: z.object({
    articles: z.array(Article).max(60),
    changes: BylawsChanges,
  }),
  pnp: z.object({ chapters: z.array(Chapter).max(60), changes: ProceduresChanges }),
  procedures: z.record(Id, Procedure),
  policies: z.record(Id, Policy),
  committees: z.record(Id, Committee),
  positions: z.record(Id, Position),
  origins: z.record(Id, Origin),
  checklist: Checklist.optional(),
  answers: z.record(Id, Said).optional(),
  written: z.record(z.string().max(200), Written).optional(),
})
export type Handbook = z.infer<typeof Handbook>

/** A blank slate. More for than against, and no notice, until the organization says otherwise. */
export const emptyHandbook = (name = ''): Handbook => ({
  organization: { name, currency: 'USD' },
  bylaws: { articles: [], changes: { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } } },
  pnp: { chapters: [], changes: { approvals: 1 } },
  procedures: {},
  policies: {},
  committees: {},
  positions: {},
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
}

export type Answer = PermissionAnswer | ChoiceAnswer | StatementAnswer

/** Whether something failed because it does not fit the model: too long, say. */
export const isRefusal = (error: unknown): boolean => error instanceof z.ZodError
