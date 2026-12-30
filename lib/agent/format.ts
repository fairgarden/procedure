import { RESERVED } from '../handbook/model.ts'
import { AGREEMENTS } from '../handbook/standards.ts'
import { SUBJECTS } from '../handbook/subjects.ts'

/**
 * How the documents are written, for an agent that has never seen them: the
 * model's types (`handbook/model.ts`) with what each is for, and one whole
 * reply. A test holds these against the model itself, so that neither can say
 * something the app would not take.
 */

/** The months, by their names here. */
export const MONTH_TYPE = `type Month = 'january' | 'february' | 'march' | 'april' | 'may' | 'june' | 'july' | 'august' | 'september' | 'october' | 'november' | 'december'`

/** Where the group's words disagree with themselves: a file of its own, which an agent looking for them gives back alone. */
export const INCONSISTENCIES_TYPE = `// inconsistencies.json: where the group's words disagree with themselves, kept as they are until it settles which counts.
// Nothing in it is binding. Put the whole list; take one off only when the words no longer disagree. An empty list is none.
type Inconsistencies = {
  id: Id
  title: string // what it is about: "Who approves an expense above $60"
  question: string // what the group would have to decide, in one sentence
  says: string // what each passage says, and where: "Section D.1 says …; Section H.2 says …"
  reading?: string // which reading the policies keep to meanwhile
  policies: Id[] // the policies whose words disagree, or that keep to that reading
  // Of one that the app's own checks found, which of them it is and what is so in it, just as it was given to you, so
  // that it is not found again. Leave it out of any other: never make one up.
  finding?: { id: Id; in: Id; routine: Id; line: Id; of?: string; says?: Month[]; months?: Month[]; years?: number; every?: number }
}[]`

export const TYPES = `// Lowercase words joined by "-", such as who-may-vote. 60 letters at most, and
// none of these by itself: ${[...RESERVED].join(', ')}.
// Named for what it is or decides, and never for its number or where it is printed, so that a heading can
// move without renaming what refers to it. Never change the id of something that is there: other files, other
// services, and the groups that follow these documents refer to it.
type Id = string

// Words, as "text", "intro" or "closing": a paragraph to a line, however long, with an empty line between
// paragraphs ("\\n\\n"), and a list an item to a line ("- ", or "1. "). The app breaks the lines. A line break
// inside a paragraph is one the words have, as in an address.

// bylaws/articles/{id}.json
interface Article {
  id: Id
  title: string // without its number: the app numbers articles and sections in order, as "Article 2: Members"
  sections: Section[]
  from?: Id // where it came from. Keep it as it is.
}
// What members agree to, and what takes a vote to change.
interface Section {
  id: Id
  title: string
  // The group's own words, where it adopted some: exactly as adopted, mistakes and all, since they are what is
  // binding, and every rule in them read by "policy" and "also". Where there are none, the policy's words are
  // printed here: so for what is new, leave it out, or write at most a line that leads up to the policy.
  text?: string
  policy?: Id // the policy printed here, in full. Every section you write has one.
  also?: Id[] // more policies its words set, besides "policy": kept with it, and printed nowhere else
  passages?: Passage[] // what of "text" is a rule of its own, with a page of its own
  covers?: Id // the checklist item it settles, only if it says what that asks. Several things can settle the same one.
}
// A piece of a section's "text", or a part's, that is a rule of its own: an item of a list of rules, or a paragraph or
// more. It has a page of its own, to point at, with the policies read from it, which are then not the section's
// "policy" or "also". A list that is one rule, such as what a form has to say or what all has to be true, is not split.
interface Passage {
  id: Id
  title: string // what it is about, in a few words, to find it by: "Keeping the area tidy". No part of what was adopted.
  text: string // whole lines of "text", exactly, with the number or dash before it. "text" keeps them too.
  policy?: Id
  also?: Id[]
  readWith?: Id[] // policies read from other words that these say again, or say more of: the rule is only there once
}
// bylaws/order.json and pnp/order.json: every article's, or chapter's, id in order.
// The app prints how the bylaws change after the last article, from bylaws/changes.json: that is no article of its own.
type Order = Id[]

// bylaws/changes.json: what it takes to change the bylaws. Changing this is a big thing: ask.
interface BylawsChanges {
  noticeDays: number
  votes: { numerator: number; denominator: number; atLeast: boolean; of?: 'present' } // of the votes cast, or with of "present", of the members who took part, abstaining or not. More than it, or at least it.
  quorum?: { numerator: number; denominator: number } // of those entitled to vote
  withoutNotice?: { numerator: number; denominator: number } // more than this share of everyone, and no notice is needed
  consent?: string // another organization that has to agree in writing as well, by its name
  atMeeting?: 'as-sent' | 'within' // whether a change is voted on in the words it was sent out in, or can still be changed at the meeting as long as that goes no further. Left out where nobody has said: then do not add it unasked
  setIn?: SetIn // the section that says so, where the bylaws have one: then the app prints no article of its own for it
}
// Where in the documents something is set: the heading whose words set it, as "bylaws/officers/president"
// (an article's id and a section's) or "pnp/fiscal-sponsorship-agreement/banking" (a chapter's and its parts'), and
// after either, a passage's id, where it is one of those words that sets it.
type SetIn = string
// pnp/changes.json
interface ProceduresChanges {
  approvals: number // how many people approve a change, for each part it touches
  affiliatesWithin?: number // the days an affiliated organization has to go by a change to these documents
  referredDecide?: true // a committee that a change is referred to approves it, in place of the one that referred it there
}

// pnp/chapters/{id}.json: a part of the P&P.
interface Chapter {
  id: Id
  title: string
  intro?: string
  // A document adopted as it is written, such as an agreement the group signs with each member: its opening
  // words in intro, each of its headings a part, and the words after the last, as where it is signed, in closing.
  parts?: Part[]
  closing?: string
  policy?: Id // the policy read from its own opening and closing words, and any more in also
  also?: Id[]
  // The standard agreement it is, for the other services, where it is one: ${AGREEMENTS.map(({ name }) => `"${name}"`).join(' or ')}.
  // Every policy read from its words is then one of its clauses.
  standard?: string
  owner?: Id // the committee that looks after it, and approves changes to it, by its id alone: "tool-committee"
  adoptedBy?: 'membership' | 'board' // who adopted it, where only they change it: the members at a meeting, or the board itself
  program?: true // it is a program: something the group puts on for people, such as a weekly concert or a class
  procedures: Id[]
  policies: Id[] // the policies printed here, in full
  from?: Id
}
// A heading of a document, as deep as it goes, with the words under it as a section of the bylaws has them.
interface Part {
  id: Id
  title: string // exactly as the document prints it, number and all: "Article II: Donations", "2.2.1 Checks"
  text?: string // exactly as adopted
  policy?: Id
  also?: Id[]
  passages?: Passage[]
  covers?: Id
  parts?: Part[]
  closing?: string // its words after its own parts, as a note on all of them
}

// procedures/{id}.json: how something is done, step by step.
interface Procedure {
  id: Id
  title: string // "Borrowing a tool"
  purpose?: string
  trigger?: string // what sets it off: "Someone asks for a tool"
  outcome?: string // how it ends: "The tool is back, and checked"
  steps: Step[]
  covers?: Id
  from?: Id
  setIn?: SetIn // the words that set it, where a document has them: its steps are how a program reads them
  // A routine it carries out: a schedule term of a policy, which says how often. It has no timing of its own, so
  // that whoever adopted the policy sets how often, and whoever adopted this, how: leave trigger out. A way to pay
  // the dues is no routine: nobody carries it out.
  // assignedBy is who asks somebody to do it each time, where this says: the head of the committee that sees it
  // done does, where it does not.
  carriesOut?: { policy: Id; term: Id; assignedBy?: string }
}
interface Step {
  id: Id
  actor: string // who, with a capital, by their part in it and never by name: "The treasurer", "Whoever is asking"
  action: string // what they do, to finish the sentence: "writes down which tool it was"
  details?: string
  policies: { // the rules this step turns on. Often none, which is [].
    policy: Id
    otherwise?: string // what happens when the answer is no
    goTo?: Id | 'end' // the step to go to then
  }[]
}

// policies/{id}.json: one rule. Three kinds.
type Policy = PermissionPolicy | ChoicePolicy | StatementPolicy
type Topic =
  // how the group governs itself, which goes in the bylaws
  | 'membership' | 'voting' | 'officers' | 'meetings' | 'amendments' | 'grievances'
  // how things are done, which goes in the P&P
  | 'money' | 'conduct' | 'safety' | 'events' | 'spaces' | 'volunteers' | 'staff' | 'programs' | 'records' | 'communications' | 'other'
interface Described {
  id: Id
  title: string // "Who may borrow a tool"
  topic: Topic
  purpose?: string // why there is one
  notes?: string // anything that goes with it and is not decided by it
  terms?: Term[]
  covers?: Id
  from?: Id
  // The standard policy it fills, for the other services that ask it. Keep it as it is, and never give a new one:
  // a standard has names of its own for its facts, which the app's templates use.
  standard?: string
  // It binds each group that follows these documents too, as a land trust's rule on its gardens' budgets binds
  // each garden, which can add to it and never take from it. Left out, it is this group's alone.
  bindsFollowers?: true
  // Who can read it once it is adopted, where that is not the usual: 'members' is only the group's own people;
  // 'terms' is anyone, in its terms of membership; 'privacy' is anyone, in its privacy policy. Left out, a policy with a
  // "standard" under membership.fairgarden.org is in the terms, the ones on personal information and the membership
  // list in the privacy policy, and every other is for the group's own people. Leave it as it is unless I ask.
  readers?: 'members' | 'terms' | 'privacy'
  // Where its words leave something for another to set, as "the Board may establish": the policies that set it.
  // One nobody has set yet can be a permission with "always", in the chapter of whoever is to set it.
  setBy?: Id[]
  // A choice that says who approves what a committee spends from a line of the budget given to it, in place of
  // its head: the committee's id. One for a committee, in its own chapter.
  spendingOf?: Id
}

// May somebody do something? "{subject} may {action} only if…" every requirement is met.
// With verb "is", whether something is so: "A member is in good standing only if…"; "are" for a subject in the
// plural: "A garden’s records are kept well only if…".
interface PermissionPolicy extends Described {
  kind: 'permission'
  subject: string // "A neighbor"
  verb?: 'may' | 'is' | 'are'
  action: string // "borrow a power tool"
  facts: Fact[]
  requirements: {
    id: Id
    condition: Condition
    unless?: Condition // when this is not asked after all
    reason?: string // what somebody is told when it stands in their way, kindly, and with what to do about it
  }[]
  always?: true // it asks nothing of anybody, and is meant to
  examples: {
    id: Id
    title: string // "A neighbor who is 17"
    facts: Record<string, boolean | number | string> // every fact, by its id
    expect: { allow: boolean; because?: Id[] } // for a no, exactly the requirements in the way
  }[]
}

// Which of several answers? "{lead} {the first case that fits}".
interface ChoicePolicy extends Described {
  kind: 'choice'
  lead: string // "An expense is approved by"
  outcomes: {
    id: Id
    label: string // finishes the lead's sentence: "the treasurer"
    authority?: Authority // who it is, where it is the members, the officers, the board, the executive committee, or one of the group's
    // positions or committees by its id: the app compares who decides in one policy with who decides in another by it.
  }[]
  cases: { id: Id; condition: Condition; outcome: Id }[] // tried in order
  otherwise?: Id // the outcome when none fits. It has to have one.
  facts: Fact[]
  examples: { id: Id; title: string; facts: Record<string, boolean | number | string>; expect: { outcome: Id } }[]
}
type Authority = 'membership' | 'officers' | 'board' | 'executive' | \`position:\${string}\` | \`committee:\${string}\` | \`policy:\${string}\`

// Something to keep to, rather than to decide. Every one you write has "terms", and its text is written with them.
interface StatementPolicy extends Described {
  kind: 'statement'
  text: string // in whole sentences: "Members are told {notice} ahead." {notice} puts the term with that id in it.
  // Makes it a binding policy: an affiliated organization, or each that is one kind of them, is expected to keep to
  // other policies. Say who is bound here, and never in the agreement or the policy they are bound to, which is then
  // not changed for each of them. Its terms are what is settled for them: a term with the id and type of a fact those
  // policies ask is what they go by, as { id: 'threshold', type: 'money', value: 500, … } for one garden.
  binds?: {
    who: \`affiliate:\${Id}\` | \`affiliation:\${Id}\`
    // 'bylaws', 'bylaws/{article}/{section}', 'pnp/{chapter}', 'pnp/{chapter}/{part}', or 'policies/{id}'
    to: string[]
    // Where it takes both sides to sign, as an agreement does. Adopting it only authorizes it: it is in effect once
    // both have signed, which they do on the site. Write [], and never write one, or change one there is.
    signings?: object[]
  }
  // That this group agrees to be bound by a policy of an organization it follows, written by the site. Leave it as it is.
  agrees?: object
}

// What has to be known to decide. Labels go straight into sentences, with no capital.
type Fact =
  | { id: Id; type: 'yes-no'; label: string; negative: string; help?: string; policy?: Id }
    // label "they have had the training", negative "they have not had the training".
    // policy: a permission that says whether it is so, such as who is in good standing.
  | { id: Id; type: 'number'; label: string; unit?: string; help?: string }
    // one thing, since "is" follows it: "their age" and "years", or "the number of votes for".
  | { id: Id; type: 'money'; label: string; help?: string } // "the cost of the expense": 12.5 is $12.50
  | { id: Id; type: 'choice'; label: string; choices: { id: Id; label: string }[]; help?: string }

interface Condition {
  match: 'all' | 'any'
  tests: Test[]
}
type Test =
  | { fact: Id; is: boolean } // of a yes-no
  | { fact: Id; compare: 'at-least' | 'more-than' | 'at-most' | 'less-than' | 'equals'; to: Quantity } // of a number or money
  | { fact: Id; among: Id[]; not?: boolean } // of a choice: one of these, or none of them
type Quantity =
  | { number: number }
  | { fact: Id } // another fact of the same type
  | { share: { numerator: number; denominator: number; of: Id } } // two thirds of the votes cast
  | { less: { number: number; fact: Id } } // what is left: $400 less what has been spent

// A value a rule settles, for other programs to read. Its words are written with it, as {id} in
// "text" or "notes", so that the two cannot come to differ.
type Term =
  | { id: Id; label: string; type: 'number'; value: number; unit?: string } // {notice} reads "7 days"
  | { id: Id; label: string; type: 'money'; value: number }
  | { id: Id; label: string; type: 'share'; value: { numerator: number; denominator: number; atLeast: boolean } }
  | { id: Id; label: string; type: 'yes-no'; value: boolean; yes: string; no: string } // reads as "yes" or as "no"
  | { id: Id; label: string; type: 'choice'; value: Id; choices: { id: Id; label: string }[] }
  // In "what-color-name-tags-are", whoever has a color, by its name: "orange". Each has to be a position or a committee there is.
  | { id: Id; label: string; type: 'text'; value: string }
  | { id: Id; label: string; type: 'list'; value: { id: Id; label: string }[] }
  // A routine: how often something is done, and who sees that it is. {watering} reads "every day from May to October".
  // Its label says what is done: "Watering the beds". A procedure that says how names it in carriesOut.
  // Or, in "how-the-dues-are-paid" alone, a way to pay the dues, which nobody carries out: "In parts over the season".
  | {
      id: Id
      label: string
      type: 'schedule'
      value: { every: number; unit: 'day' | 'week' | 'month' | 'year'; months?: Month[] }
      by?: string // "the Grounds Committee"
      // What it brings before a meeting by itself, each time its month comes. Without it, it is work that somebody does, and no meeting's.
      agenda?: AgendaLine[]
    }
  // A line of a budget the members adopt, in the organization's currency. Its label names it: "The spring fair".
  // {spring-fair} reads "The spring fair, for events: $400, which the Events Committee may spend." and its reason.
  | {
      id: Id
      label: string
      type: 'budget-line'
      value: number // the amount
      flow: 'income' | 'expense'
      category?: string // "Events"
      spentBy?: string // an expense given to somebody to spend, up to its amount: "the Events Committee"
      reason?: string
    }
  // The fiscal year something is for, as a budget is, by its first day: "2024-05-01". It starts where the
  // organization's fiscal year does. {fiscal-year} reads "from May 1, 2024 to April 30, 2025".
  | { id: Id; label: string; type: 'fiscal-year'; value: string }
  // A time of day, on a 24-hour clock: "18:30". {starts} reads "6:30 p.m."
  | { id: Id; label: string; type: 'time'; value: string }
  // The months something is in, all of them, from the first of its season: those the members meet in, as in
  // "when-the-members-meet", beside its terms "often", "week", "day", "starts" and "ends". Leave it out where they
  // meet all year. {months} reads "from March to October".
  | { id: Id; label: string; type: 'months'; value: Month[] }
  // A question of a form somebody fills in, as an application to join. A form is a statement whose text is the
  // form from top to bottom: each {question} on a line of its own that starts with "- ", and a line by itself
  // with nothing at its end is a heading. Nobody is asked their name or email address: they have an account.
  | {
      id: Id
      label: string // what is asked, or what is agreed to: "I understand that members come to the monthly meeting"
      type: 'question'
      value: 'line' | 'paragraph' | 'phone' | 'address' | 'yes-no' | 'one' | 'several' | 'agree' // how it is answered
      optional?: true // it can be left empty
      help?: string
      options?: { id: Id; label: string }[] // for 'one' and 'several'
      when?: { question: Id; is: Id[] } // asked only where an earlier one was answered so: an option's id, or 'yes' or 'no'
    }
// One thing on a meeting's agenda, as the members' in September: {"id": "nominations", "title": "Nominations for the
// officers", "as": "nominations", "body": "membership"}. One routine can bring several.
interface AgendaLine {
  id: Id // its own within the routine
  title: string // as an agenda has it: "The fall planting"
  // What the meeting does with it. A task is work that no meeting does, as raking the leaves: it is only sent to a
  // committee, at a meeting before the months it is done in, which are the routine's.
  as: 'motion' | 'report' | 'election' | 'nominations' | 'discussion' | 'task'
  // What it is about, where another policy says something of that as well, so that the app can tell whether the two go
  // together: the same month for an election as in the bylaws, or a budget voted on before its year. It is held against
  // the policy whose "standard" is the very same. The title is for people, and says nothing to it. An election of
  // anybody but the officers, as a board's directors, is about ${SUBJECTS.election[1]}. Leave it out of anything else.
  about?: string // ${Object.values(SUBJECTS).map(([standard]) => standard).join(', ')}
  body: 'membership' | 'board' | 'executive' | \`committee:\${string}\` // whose meeting
  from?: \`position:\${string}\` | \`committee:\${string}\` // who brings it
  motion?: string // of a motion or a task, what they vote on, where it is the same every year
  to?: \`committee:\${string}\` // of a task: the committee it is for
  // Its own, of the routine's months, where another line has the rest. Leave it out where it is in all of them. The
  // words can say them by the line's id: {money-between} reads "in January", and {money} then has the others.
  months?: Month[]
  // Of what the executive committee has only because the members don't meet then. They are told of it when they do.
  for?: 'membership'
}
${MONTH_TYPE}

// positions/{id}.json: a part in running the group. Never who has it: people change, and another service keeps that.
interface Position {
  id: Id
  title: string // "Treasurer"
  duties?: string // "Keeps the accounts, and pays the bills."
  chosen?: 'elected' | 'appointed' | 'volunteers' // who appoints them goes in duties
  on: ('officers' | 'board' | 'executive' | \`committee:\${string}\`)[]
  signs?: true // signs for the group what it has decided to, as a president does an agreement
  covers?: Id
  setIn?: SetIn // the words that make it, as the bylaws' section on the officers
}
// committees/{id}.json
interface Committee {
  id: Id
  name: string
  purpose?: string
  of?: 'board' // created by the board, for its own work
  taskForce?: true // for a single job, and done once it has reported on it
  reportsBy?: string // the day a task force is to report by: "2027-06-01"
  handles?: string[] // a line for each thing it does
  head?: Id // the position on it that chairs its meetings, and keeps its minutes unless it has a secretary
  secretary?: Id // another position on it, which a large committee names to keep its minutes
  joining?: 'open' | 'head' | 'vote' // how somebody joins it, where the words say: by themselves, by asking its head, or by its vote. Who may be on one at all is a policy of its own
  meets?: MeetsOn // its regular meeting, where the words name a day. Leave it out where they do not: it can meet all the same
  setIn?: SetIn // the words that make it
}

// The day a committee meets on, the same every time. Every other month starts in January, quarterly is January, April,
// July, and October, and yearly is January. Where it meets in some months alone, "months" has every one of them, and
// goes before that. The times are on a 24-hour clock: "18:30".
type MeetsOn = (
  | { often: 'weekly' }
  | { often: 'twice-a-month'; week: 'first-and-third' | 'second-and-fourth' }
  | { often: 'monthly' | 'every-two-months' | 'quarterly' | 'yearly'; week: 'first' | 'second' | 'third' | 'fourth' | 'last' }
) & { day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'; months?: Month[]; starts?: string; ends?: string }

// affiliations/{id}.json: what another organization can be to this one, where others are affiliated with it, as a land
// trust's gardens are. Each is made so by words in these documents.
interface Affiliation {
  id: Id
  name: string // "Licensee"
  setIn?: SetIn // the words that make one: the bylaws' section on who belongs, or the agreement each of them signs
}
// affiliates/{id}.json: an organization that is one or more of those. Never a person.
interface Affiliate {
  id: Id
  name: string // its name, in full
  affiliations: Id[]
  url?: string // where its own documents are kept online, "https://…". Leave it as it is, and never guess one.
}

// organization.json. Leave leads, board, officersApart, executive, member, sends and boardRun as they are: every text that
// names them would have to change too, and "Positions and groups" in the app does that.
interface Organization {
  name: string
  currency: string // "USD"
  leads?: 'board' | 'both' // who acts between meetings: an executive committee when left out
  board?: string
  officersApart?: true
  executive?: string
  member?: { one: string; many: string } // what whoever votes is called, if not "member": "resident", "residents". Every text then says so
  sends?: { one: string; many: string } // a federation: what the organizations that belong to it are called, "garden", "gardens". Each sends delegates, and every text says "delegate" where another's says "member"
  boardRun?: true // its board alone votes: every text says "director" and "board meeting" where another's says "member" and "members’ meeting"
  timeZone?: string // "America/New_York". Ask where they are, if there is none yet.
}

// checklist.json
interface Checklist {
  unneeded?: Id[] // items the group does without, by their id
  because?: Record<Id, string> // why it does without some of them, by the item's id, where it says
  about?: ('space' | 'volunteers' | 'staff' | 'help' | 'programs' | 'children' | 'gifts' | 'awards' | 'shares' | 'grows' | 'homes' | 'animals')[] // what the group does or has, which says what is on its checklist
  local?: { id: Id; title: string; asks?: string; place: 'bylaws' | 'pnp'; milestone?: Id; starter?: Id; procedure?: Id; policy?: Id }[] // what it asks of its local groups; "milestone" is how far along one is when it needs each, one of "starting", "sharing", "doing", "growing", "caring", "outside" or "lasting": keep one that is there
}

${INCONSISTENCIES_TYPE}`

/** A whole reply, for a group that lends tools: a rule of each kind, where each goes, and the steps that turn on them. */
export const EXAMPLE = {
  base: 'the base you were given',
  summary: 'Says who may borrow a power tool, who pays when one breaks and how it is done. New members need a training first.',
  put: {
    'policies/who-may-borrow-a-power-tool.json': {
      id: 'who-may-borrow-a-power-tool',
      title: 'Who may borrow a power tool',
      topic: 'safety',
      purpose: 'Somebody was nearly hurt by a saw nobody had shown them.',
      kind: 'permission',
      subject: 'A member',
      action: 'borrow a power tool',
      facts: [
        { id: 'age', type: 'number', label: 'their age', unit: 'years' },
        { id: 'trained', type: 'yes-no', label: 'they have had the training', negative: 'they have not had the training' },
        { id: 'with-somebody-trained', type: 'yes-no', label: 'somebody who has had it is with them', negative: 'nobody who has had it is with them' },
      ],
      requirements: [
        { id: 'adult', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { number: 18 } }] }, reason: 'Power tools are for adults. Ask for a hand tool, or bring an adult to use it.' },
        {
          id: 'training',
          condition: { match: 'all', tests: [{ fact: 'trained', is: true }] },
          unless: { match: 'all', tests: [{ fact: 'with-somebody-trained', is: true }] },
          reason: 'Come to a tool training first. There is one every month.',
        },
      ],
      examples: [
        { id: 'trained-adult', title: 'An adult who has had the training', facts: { age: 18, trained: true, 'with-somebody-trained': false }, expect: { allow: true } },
        { id: 'with-help', title: 'A new member, with somebody who knows how', facts: { age: 30, trained: false, 'with-somebody-trained': true }, expect: { allow: true } },
        { id: 'untrained', title: 'A new member by themselves', facts: { age: 30, trained: false, 'with-somebody-trained': false }, expect: { allow: false, because: ['training'] } },
        { id: 'young', title: 'A keen 17-year-old', facts: { age: 17, trained: true, 'with-somebody-trained': false }, expect: { allow: false, because: ['adult'] } },
      ],
    },
    'policies/who-pays-for-a-broken-tool.json': {
      id: 'who-pays-for-a-broken-tool',
      title: 'Who pays for a broken tool',
      topic: 'money',
      kind: 'choice',
      lead: 'A broken tool is paid for by',
      outcomes: [
        { id: 'group', label: 'the group' },
        { id: 'borrower', label: 'whoever borrowed it' },
      ],
      cases: [
        { id: 'worn-out', condition: { match: 'all', tests: [{ fact: 'how', among: ['worn-out'] }] }, outcome: 'group' },
        { id: 'cheap', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at-most', to: { number: 25 } }] }, outcome: 'group' },
      ],
      otherwise: 'borrower',
      facts: [
        { id: 'how', type: 'choice', label: 'how it broke', choices: [{ id: 'worn-out', label: 'it was worn out' }, { id: 'misused', label: 'it was used for something it is not for' }] },
        { id: 'cost', type: 'money', label: 'the cost of another one' },
      ],
      examples: [
        { id: 'old-drill', title: 'An old drill gives up', facts: { how: 'worn-out', cost: 120 }, expect: { outcome: 'group' } },
        { id: 'hand-saw', title: 'A cheap saw, used on metal', facts: { how: 'misused', cost: 15 }, expect: { outcome: 'group' } },
        { id: 'mixer', title: 'A mixer left full of concrete', facts: { how: 'misused', cost: 300 }, expect: { outcome: 'borrower' } },
      ],
    },
    'policies/how-long-a-tool-is-lent.json': {
      id: 'how-long-a-tool-is-lent',
      title: 'How long a tool is lent',
      topic: 'spaces',
      kind: 'statement',
      text: 'A tool is lent for {loan}. {again}',
      terms: [
        { id: 'loan', label: 'How long a tool is lent', type: 'number', value: 7, unit: 'days' },
        { id: 'again', label: 'It can be lent again at once', type: 'yes-no', value: true, yes: 'It can be lent again to the same person, if nobody else is waiting for it.', no: '' },
      ],
    },
    'procedures/borrowing-a-power-tool.json': {
      id: 'borrowing-a-power-tool',
      title: 'Borrowing a power tool',
      trigger: 'A member asks for one',
      outcome: 'The tool is back, and works',
      steps: [
        {
          id: 'ask',
          actor: 'A member',
          action: 'says which tool they want, and what for',
          policies: [{ policy: 'who-may-borrow-a-power-tool', otherwise: 'Tell them what stands in the way, and when the next training is.', goTo: 'end' }],
        },
        { id: 'lend', actor: 'Whoever is at the shed', action: 'writes down who has it, and when it is due', policies: [{ policy: 'how-long-a-tool-is-lent' }] },
        { id: 'return', actor: 'The member', action: 'brings it back, and says if anything is wrong with it', policies: [{ policy: 'who-pays-for-a-broken-tool' }] },
      ],
    },
    'pnp/chapters/the-tool-shed.json': {
      id: 'the-tool-shed',
      title: 'The tool shed',
      procedures: ['borrowing-a-power-tool'],
      policies: ['who-may-borrow-a-power-tool', 'how-long-a-tool-is-lent', 'who-pays-for-a-broken-tool'],
    },
  },
  remove: [],
}
