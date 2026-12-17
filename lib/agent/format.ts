import { RESERVED } from '../handbook/model.ts'

/**
 * How the documents are written, for an agent that has never seen them: the
 * model's types (`handbook/model.ts`) with what each is for, and one whole
 * reply. A test holds these against the model itself, so that neither can say
 * something the app would not take.
 */

export const TYPES = `// Lowercase words joined by "_", such as who_may_vote. 60 letters at most, and
// none of these by itself: ${[...RESERVED].join(', ')}.
// Never change the id of something that is there: other files refer to it.
type Id = string

// bylaws/articles/{id}.json
interface Article {
  id: Id
  title: string
  sections: Section[]
  from?: Id // where it came from. Keep it as it is.
}
// What members agree to, and what takes a vote to change.
interface Section {
  id: Id
  title: string
  text?: string // at most a line that leads up to the policy. Never a rule: no program can use it there.
  policy?: Id // the policy printed here, in full. Every section you write has one.
  covers?: Id // the checklist item it settles, only if it says what that asks. Several things can settle the same one.
}
// bylaws/order.json and pnp/order.json: every article's, or chapter's, id in order.
// The app prints how the bylaws change after the last article, from bylaws/changes.json: that is no article of its own.
type Order = Id[]

// bylaws/changes.json: what it takes to change the bylaws. Changing this is a big thing: ask.
interface BylawsChanges {
  noticeDays: number
  votes: { numerator: number; denominator: number; atLeast: boolean } // of the votes cast. More than it, or at least it.
  quorum?: { numerator: number; denominator: number } // of those entitled to vote
  withoutNotice?: { numerator: number; denominator: number } // more than this share of everyone, and no notice is needed
}
// pnp/changes.json
interface ProceduresChanges {
  approvals: number // how many people approve a change, for each part it touches
}

// pnp/chapters/{id}.json: a part of the P&P.
interface Chapter {
  id: Id
  title: string
  intro?: string
  owner?: Id // the committee that looks after it, and approves changes to it, by its id alone: "tool_committee"
  procedures: Id[]
  policies: Id[] // the policies printed here, in full
  from?: Id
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
  | 'money' | 'conduct' | 'safety' | 'events' | 'spaces' | 'volunteers' | 'records' | 'communications' | 'other'
interface Described {
  id: Id
  title: string // "Who may borrow a tool"
  topic: Topic
  purpose?: string // why there is one
  notes?: string // anything that goes with it and is not decided by it
  terms?: Term[]
  covers?: Id
  from?: Id
}

// May somebody do something? "{subject} may {action} only if…" every requirement is met.
// With verb "is", whether something is so: "A member is in good standing only if…".
interface PermissionPolicy extends Described {
  kind: 'permission'
  subject: string // "A neighbor"
  verb?: 'may' | 'is'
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
    authority?: Authority // worked out by the app. Leave it out of a new one.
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
}

// What has to be known to decide. Labels go straight into sentences, with no capital.
type Fact =
  | { id: Id; type: 'yes_no'; label: string; negative: string; help?: string; policy?: Id }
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
  | { fact: Id; is: boolean } // of a yes_no
  | { fact: Id; compare: 'at_least' | 'more_than' | 'at_most' | 'less_than' | 'equals'; to: Quantity } // of a number or money
  | { fact: Id; among: Id[]; not?: boolean } // of a choice: one of these, or none of them
type Quantity =
  | { number: number }
  | { fact: Id } // another fact of the same type
  | { share: { numerator: number; denominator: number; of: Id } } // two thirds of the votes cast

// A value a rule settles, for other programs to read. Its words are written with it, as {id} in
// "text" or "notes", so that the two cannot come to differ.
type Term =
  | { id: Id; label: string; type: 'number'; value: number; unit?: string } // {notice} reads "7 days"
  | { id: Id; label: string; type: 'money'; value: number }
  | { id: Id; label: string; type: 'share'; value: { numerator: number; denominator: number; atLeast: boolean } }
  | { id: Id; label: string; type: 'yes_no'; value: boolean; yes: string; no: string } // reads as "yes" or as "no"
  | { id: Id; label: string; type: 'choice'; value: Id; choices: { id: Id; label: string }[] }
  | { id: Id; label: string; type: 'text'; value: string }
  | { id: Id; label: string; type: 'list'; value: { id: Id; label: string }[] }

// positions/{id}.json: a part in running the group. Never who has it: people change, and another service keeps that.
interface Position {
  id: Id
  title: string // "Treasurer"
  duties?: string // "Keeps the accounts, and pays the bills."
  chosen?: 'elected' | 'appointed' | 'volunteers' // who appoints them goes in duties
  on: ('officers' | 'board' | 'executive' | \`committee:\${string}\`)[]
  covers?: Id
}
// committees/{id}.json
interface Committee {
  id: Id
  name: string
  purpose?: string
  of?: 'board' // the board's own
  handles?: string[] // a line for each thing it does
}

// organization.json. Leave leads, board, officersApart and executive as they are: every text that
// names them would have to change too, and "Positions and groups" in the app does that.
interface Organization {
  name: string
  currency: string // "USD"
  leads?: 'board' | 'both' // who acts between meetings: an executive committee when left out
  board?: string
  officersApart?: true
  executive?: string
  timeZone?: string // "America/New_York". Ask where they are, if there is none yet.
}

// checklist.json
interface Checklist {
  unneeded?: Id[] // items the group does without, by their id
  local?: { id: Id; title: string; asks?: string; place: 'bylaws' | 'pnp'; starter?: Id; procedure?: Id; policy?: Id }[] // what it asks of its local groups
}`

/** A whole reply, for a group that lends tools: a rule of each kind, where each goes, and the steps that turn on them. */
export const EXAMPLE = {
  base: 'the base you were given',
  summary: 'Says who may borrow a power tool, who pays when one breaks and how it is done. New members need a training first.',
  put: {
    'policies/who_may_borrow_a_power_tool.json': {
      id: 'who_may_borrow_a_power_tool',
      title: 'Who may borrow a power tool',
      topic: 'safety',
      purpose: 'Somebody was nearly hurt by a saw nobody had shown them.',
      kind: 'permission',
      subject: 'A member',
      action: 'borrow a power tool',
      facts: [
        { id: 'age', type: 'number', label: 'their age', unit: 'years' },
        { id: 'trained', type: 'yes_no', label: 'they have had the training', negative: 'they have not had the training' },
        { id: 'with_somebody_trained', type: 'yes_no', label: 'somebody who has had it is with them', negative: 'nobody who has had it is with them' },
      ],
      requirements: [
        { id: 'adult', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at_least', to: { number: 18 } }] }, reason: 'Power tools are for adults. Ask for a hand tool, or bring an adult to use it.' },
        {
          id: 'training',
          condition: { match: 'all', tests: [{ fact: 'trained', is: true }] },
          unless: { match: 'all', tests: [{ fact: 'with_somebody_trained', is: true }] },
          reason: 'Come to a tool training first. There is one every month.',
        },
      ],
      examples: [
        { id: 'trained_adult', title: 'An adult who has had the training', facts: { age: 18, trained: true, with_somebody_trained: false }, expect: { allow: true } },
        { id: 'with_help', title: 'A new member, with somebody who knows how', facts: { age: 30, trained: false, with_somebody_trained: true }, expect: { allow: true } },
        { id: 'untrained', title: 'A new member by themselves', facts: { age: 30, trained: false, with_somebody_trained: false }, expect: { allow: false, because: ['training'] } },
        { id: 'young', title: 'A keen 17-year-old', facts: { age: 17, trained: true, with_somebody_trained: false }, expect: { allow: false, because: ['adult'] } },
      ],
    },
    'policies/who_pays_for_a_broken_tool.json': {
      id: 'who_pays_for_a_broken_tool',
      title: 'Who pays for a broken tool',
      topic: 'money',
      kind: 'choice',
      lead: 'A broken tool is paid for by',
      outcomes: [
        { id: 'group', label: 'the group' },
        { id: 'borrower', label: 'whoever borrowed it' },
      ],
      cases: [
        { id: 'worn_out', condition: { match: 'all', tests: [{ fact: 'how', among: ['worn_out'] }] }, outcome: 'group' },
        { id: 'cheap', condition: { match: 'all', tests: [{ fact: 'cost', compare: 'at_most', to: { number: 25 } }] }, outcome: 'group' },
      ],
      otherwise: 'borrower',
      facts: [
        { id: 'how', type: 'choice', label: 'how it broke', choices: [{ id: 'worn_out', label: 'it was worn out' }, { id: 'misused', label: 'it was used for something it is not for' }] },
        { id: 'cost', type: 'money', label: 'the cost of another one' },
      ],
      examples: [
        { id: 'old_drill', title: 'An old drill gives up', facts: { how: 'worn_out', cost: 120 }, expect: { outcome: 'group' } },
        { id: 'hand_saw', title: 'A cheap saw, used on metal', facts: { how: 'misused', cost: 15 }, expect: { outcome: 'group' } },
        { id: 'mixer', title: 'A mixer left full of concrete', facts: { how: 'misused', cost: 300 }, expect: { outcome: 'borrower' } },
      ],
    },
    'policies/how_long_a_tool_is_lent.json': {
      id: 'how_long_a_tool_is_lent',
      title: 'How long a tool is lent',
      topic: 'spaces',
      kind: 'statement',
      text: 'A tool is lent for {loan}. {again}',
      terms: [
        { id: 'loan', label: 'How long a tool is lent', type: 'number', value: 7, unit: 'days' },
        { id: 'again', label: 'It can be lent again at once', type: 'yes_no', value: true, yes: 'It can be lent again to the same person, if nobody else is waiting for it.', no: '' },
      ],
    },
    'procedures/borrowing_a_power_tool.json': {
      id: 'borrowing_a_power_tool',
      title: 'Borrowing a power tool',
      trigger: 'A member asks for one',
      outcome: 'The tool is back, and works',
      steps: [
        {
          id: 'ask',
          actor: 'A member',
          action: 'says which tool they want, and what for',
          policies: [{ policy: 'who_may_borrow_a_power_tool', otherwise: 'Tell them what stands in the way, and when the next training is.', goTo: 'end' }],
        },
        { id: 'lend', actor: 'Whoever is at the shed', action: 'writes down who has it, and when it is due', policies: [{ policy: 'how_long_a_tool_is_lent' }] },
        { id: 'return', actor: 'The member', action: 'brings it back, and says if anything is wrong with it', policies: [{ policy: 'who_pays_for_a_broken_tool' }] },
      ],
    },
    'pnp/chapters/the_tool_shed.json': {
      id: 'the_tool_shed',
      title: 'The tool shed',
      procedures: ['borrowing_a_power_tool'],
      policies: ['who_may_borrow_a_power_tool', 'how_long_a_tool_is_lent', 'who_pays_for_a_broken_tool'],
    },
  },
  remove: [],
}
