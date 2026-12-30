import { budgetPolicy, budgetsOf, SPENDING_FROM_THE_BUDGET, yearOf } from './budget.ts'
import { routinesOf, routinesPolicy, routineTermsOf, WHEN_ROUTINES_ARE_DONE } from './routines.ts'
import { BY_THE_NUMBERS, byTheNumbers } from './by-the-numbers.ts'
import { boardName, executiveName, hasBoard, hasExecutive, leadOf } from './bodies.ts'
import { calling, MEMBERS, votersOf } from './calling.ts'
import { capitalize, lowerFirst } from './english.ts'
import { withWhoever } from './left-to.ts'
import { withColors } from './name-tags.ts'
import { answer } from './library/helpers.ts'
import { idFrom, saysWhatIs, type Authority, type ChoiceExample, type ChoicePolicy, type Committee, type Handbook, type Id, type Policy, type Position } from './model.ts'

/**
 * Who has the authority to do something, as a policy like any other: asked
 * with a task, it answers with the role. The documents say this all over, in
 * what each officer does, what a committee handles, and what only the members
 * can decide. Here it is put together from them each time, so nobody has to
 * write it, and it cannot come to say something they do not.
 *
 * It names roles and never people: who holds one is for the service that
 * assigns them, which knows each by the same name.
 */

/**
 * A record's values in the order of their ids. The same documents are kept in
 * many places, and read back in whatever order those keep them: a folder by
 * its files, the database by its own order of keys. What is worked out of
 * them is the same whichever it was.
 */
const inOrder = <T>(record: Readonly<Record<string, T>>): T[] =>
  Object.keys(record)
    .sort()
    .map((id) => record[id])

const key = (text: string) => text.trim().replace(/^(the|an?|any|any one of the)\s+/i, '').replace(/[.!?]+$/, '').toLowerCase()

/**
 * The role some words are for, as they are written in a step or an answer:
 * "The treasurer", "the members at a meeting", "any officer". Nothing for
 * somebody who is only there that day, such as the applicant.
 */
export const authorityIn = (handbook: Pick<Handbook, 'organization' | 'positions' | 'committees'>, words: string): Authority | undefined => {
  const { organization, positions, committees } = handbook
  const named = key(words)
  for (const { id, title } of inOrder(positions)) if (key(title) === named) return `position:${id}`
  for (const { id, name } of inOrder(committees)) if (key(name) === named) return `committee:${id}`
  // "The chair of the Grounds Committee", "the Grounds Committee’s secretary": its head, or its secretary, or the committee itself where it has neither.
  const part = OF_COMMITTEE.exec(named) ?? COMMITTEES.exec(named)
  const committee = part && inOrder(committees).find(({ name }) => key(name) === key(part.groups!.committee))
  if (part && committee) {
    const { head, secretary } = committeeRoles(handbook, committee)
    const holder = part.groups!.part === 'secretary' ? (secretary ?? head) : head
    return holder ? `position:${holder.id}` : `committee:${committee.id}`
  }
  if (hasBoard(organization) && (named === key(boardName(organization)) || named === 'board')) return 'board'
  if (hasExecutive(organization) && named === key(executiveName(organization))) return 'executive'
  if (/^officers?$/.test(named)) return 'officers'
  if (organization.boardRun && named === 'board') return 'membership'
  // "The members", whatever they are called here, and where or when they are to do it. "The members with a key" are only some of them.
  return ALL_OF_THEM.test(calling(votersOf(organization), MEMBERS)(words.trim())) ? 'membership' : undefined
}

const ALL_OF_THEM =
  /^the members(?:,? (?:present|voting|together))?(?:,? by (?:an? )?(?:[\w’'-]+ ){0,3}(?:vote|majority|consensus))?(?:,? (?:at|in|during) (?:an?|the|any|their|its|our|each|every|one)(?: [\w’'-]+){0,3} (?:meeting|assembly|session|election)s?)?(?:,? (?:once a|twice a|every|each) (?:week|month|quarter|season|year|spring|summer|fall|autumn|winter))?$/i

const PART = '(?<part>chair|chairperson|chairman|chairwoman|chair person|head|secretary)'
const OF_COMMITTEE = new RegExp(`^${PART} of (?:the )?(?<committee>.+)$`)
const COMMITTEES = new RegExp(`^(?<committee>.+?)(?:['’]s)? ${PART}$`)

/**
 * A committee's head and its secretary, where it has them and they sit on it.
 * The head chairs its meetings, and keeps its minutes and records unless it
 * has a secretary of its own to: as Robert's Rules has it, the chair of a
 * small committee is its secretary too.
 */
export const committeeRoles = ({ positions }: Pick<Handbook, 'positions'>, committee: Committee): { head?: Position; secretary?: Position } => {
  const on = (id: Id | undefined) => (id && Object.hasOwn(positions, id) && positions[id].on.includes(`committee:${committee.id}`) ? positions[id] : undefined)
  const head = on(committee.head)
  const secretary = committee.secretary === committee.head ? undefined : on(committee.secretary)
  return { ...(head ? { head } : {}), ...(secretary ? { secretary } : {}) }
}

/** A sentence on what somebody does, as the things it is: "Keeps the accounts, and pays the bills" is two. */
export const tasksIn = (duties: string): string[] =>
  duties
    .split(/[\n;]|\.(?=\s|$)|,\s*(?:and\s+)?/)
    .map((task) => task.replace(/^\s*and\s+/i, '').trim())
    .filter(Boolean)
    .map(capitalize)

interface Task {
  id: Id
  says: string
  authority: Authority
  /** Who that is, in a sentence: "the Treasurer". */
  who: string
  /** What says it is theirs: a position's duties, a committee's, a policy, or a procedure's step. */
  from: { kind: 'positions' | 'committees' | 'policies' | 'procedures'; id: Id }
  /** What it is about, for a program to find it by: the routine it asks somebody to do, the line of the budget it spends or approves spending on. */
  marks?: Marks
}

export type Marks = Partial<Record<'assigns' | 'spends' | 'approves' | 'budget', Id>>

/** Whose one task is, as each answer gives it, and the record or policy it is kept with. */
export interface Responsibility {
  id: Id
  says: string
  /** The answer's id: the role's, or for somebody else, from who they are. */
  outcome: Id
  /** "the Treasurer". */
  label: string
  authority?: Authority
  from: Task['from']
  marks?: Marks
}

/** Names that the two policies here go by. */
export const WHO_DOES_WHAT = 'who-does-what'
export const WHO_DOES_EACH_STEP = 'who-does-each-step'

const ANYTHING_ELSE = 'anything-else'

/**
 * Whose each task is, and whose anything else is: each answer's id made once,
 * for the role, or for who it is. What the app compiles, and what each
 * record keeps, say the same.
 */
const answersFor = (tasks: readonly Task[], other: { who: string; authority?: Authority }) => {
  const outcomes = new Map<string, { id: Id; label: string; authority?: Authority }>()
  const outcomeFor = (who: string, authority?: Authority) => {
    const at = authority ?? who
    const known = outcomes.get(at)
    if (known) return known.id
    const id = idFrom(authority?.replace(/^.*:/, '') ?? who, [...outcomes.values()].map((outcome) => outcome.id), 'somebody')
    outcomes.set(at, { id, label: who, ...(authority ? { authority } : {}) })
    return id
  }
  const answered: Responsibility[] = tasks.map((task) => ({
    id: task.id,
    says: task.says,
    outcome: outcomeFor(task.who, task.authority),
    label: task.who,
    ...(task.authority ? { authority: task.authority } : {}),
    from: task.from,
    ...(task.marks ? { marks: task.marks } : {}),
  }))
  const otherwise = outcomeFor(other.who, other.authority)
  return { outcomes, answered, otherwise: { outcome: otherwise, label: other.who, ...(other.authority ? { authority: other.authority } : {}) } }
}

/** One policy that answers a task with whoever it is for. */
const routing = (described: Pick<ChoicePolicy, 'id' | 'title' | 'purpose' | 'notes' | 'lead'>, fact: { id: Id; label: string }, tasks: readonly Task[], other: { who: string; authority?: Authority }): ChoicePolicy => {
  const { outcomes, answered, otherwise: { outcome: otherwise } } = answersFor(tasks, other)
  const byOutcome = new Map<Id, Task[]>()
  answered.forEach((answer, index) => byOutcome.set(answer.outcome, [...(byOutcome.get(answer.outcome) ?? []), tasks[index]]))
  const examples: ChoiceExample[] = [
    ...[...byOutcome].map(([outcome, [first]]) => answer(first.id, first.says, outcome, { [fact.id]: first.id })),
    answer(ANYTHING_ELSE, 'Something nobody has thought of', otherwise, { [fact.id]: ANYTHING_ELSE }),
  ]
  return {
    ...described,
    topic: 'officers',
    kind: 'choice',
    outcomes: [...outcomes.values()],
    cases: [...byOutcome].map(([outcome, given]) => ({ id: outcome, condition: { match: 'all', tests: [{ fact: fact.id, among: given.map(({ id }) => id) }] }, outcome })),
    otherwise,
    facts: [{ ...fact, type: 'choice', choices: [...tasks.map(({ id, says }) => ({ id, label: `“${says}”` })), { id: ANYTHING_ELSE, label: 'anything else' }] }],
    examples,
  }
}

/** Everything the documents say is somebody's to do or decide. */
const tasksOf = (handbook: Handbook): Task[] => {
  const tasks: Task[] = []
  const add = (id: string, says: string, authority: Authority, who: string, from: Task['from'], marks?: Marks) =>
    tasks.push({ id: idFrom(id, [ANYTHING_ELSE, ...tasks.map((task) => task.id)], 'task'), says, authority, who, from, ...(marks ? { marks } : {}) })
  for (const { id, title, duties } of inOrder(handbook.positions)) {
    for (const task of tasksIn(duties ?? '')) add(task.slice(0, 50), task, `position:${id}`, `the ${title}`, { kind: 'positions', id })
  }
  for (const committee of inOrder(handbook.committees)) {
    const { id, name, handles = [] } = committee
    for (const task of handles.flatMap(tasksIn)) add(task.slice(0, 50), task, `committee:${id}`, `the ${name}`, { kind: 'committees', id })
    // What its head does, and its secretary where it has one: as people, not the whole committee.
    const { head, secretary = head } = committeeRoles(handbook, committee)
    if (head && secretary) {
      add(`${id} chair`, `Chairs the meetings of the ${name}`, `position:${head.id}`, `the ${head.title}`, { kind: 'committees', id })
      add(`${id} minutes`, `Keeps the minutes and records of the ${name}`, `position:${secretary.id}`, `the ${secretary.title}`, { kind: 'committees', id })
    }
  }
  for (const policy of inOrder(handbook.policies)) {
    const from = { kind: 'policies' as const, id: policy.id }
    // "The members may change these bylaws": theirs to do, and how is what it goes on to say.
    if (policy.kind === 'permission' && !saysWhatIs(policy)) {
      const authority = authorityIn(handbook, policy.subject)
      if (authority) add(policy.id, capitalize(policy.action), authority, lowerFirst(policy.subject), from)
    }
    // Whose it is turns on something, so it is another policy's to say.
    if (policy.kind === 'choice' && policy.cases.length > 0 && policy.outcomes.some(({ label }) => authorityIn(handbook, label))) {
      add(policy.id, policy.title, `policy:${policy.id}`, `whoever “${policy.title}” says`, from)
    }
    // Seeing that a routine is done: whoever the policy that sets it says, by the routine's own id.
    for (const term of routineTermsOf(policy)) {
      if (!term.by) continue
      const authority = authorityIn(handbook, term.by)
      if (authority) add(term.id, `Sees that ${lowerFirst(term.label)} is done`, authority, term.by, from)
    }
  }
  // Asking somebody to do a routine each time: whoever a procedure that carries it out says, or else the head of the committee that sees it done.
  for (const routine of routinesOf(handbook)) {
    const says = `Asks somebody to do ${lowerFirst(routine.label)} each time`
    const carrying = routine.procedures.map((id) => handbook.procedures[id]).find(({ carriesOut }) => carriesOut?.assignedBy)
    const assignedBy = carrying?.carriesOut?.assignedBy
    const authority = assignedBy && authorityIn(handbook, assignedBy)
    if (carrying && assignedBy && authority) {
      add(`assigning ${routine.id}`, says, authority, lowerFirst(assignedBy), { kind: 'procedures', id: carrying.id }, { assigns: routine.id })
      continue
    }
    const by = routine.by && authorityIn(handbook, routine.by)
    const committee = by?.startsWith('committee:') ? handbook.committees[by.slice('committee:'.length)] : undefined
    const head = committee && committeeRoles(handbook, committee).head
    if (committee && head) add(`assigning ${routine.id}`, says, `position:${head.id}`, `the ${head.title}`, { kind: 'committees', id: committee.id }, { assigns: routine.id })
  }
  // Spending a line of a budget: whoever it is given to, as the budget says. Where that is a committee, its own rule says who approves what is spent, or else its head.
  for (const budget of budgetsOf(handbook)) {
    const year = yearOf(budget)
    for (const line of budget.lines) {
      if (line.flow !== 'expense' || !line.spentBy) continue
      const authority = authorityIn(handbook, line.spentBy)
      if (!authority) continue
      const marks = { budget: budget.policy }
      const named = (verb: string) => `${verb} ${line.id}${year ? ` ${year}` : ''}`
      add(named('spending'), `Spends ${lowerFirst(line.label)}, up to what ${budget.title} gives`, authority, lowerFirst(line.spentBy), { kind: 'policies', id: line.policy }, { ...marks, spends: line.id })
      const committee = authority.startsWith('committee:') ? handbook.committees[authority.slice('committee:'.length)] : undefined
      if (!committee) continue
      const says = `Approves what is spent on ${lowerFirst(line.label)}, from ${budget.title}`
      const rule = inOrder(handbook.policies).find(({ spendingOf }) => spendingOf === committee.id)
      const head = committeeRoles(handbook, committee).head
      if (rule) add(named('approving'), says, `policy:${rule.id}`, `whoever “${rule.title}” says`, { kind: 'policies', id: rule.id }, { ...marks, approves: line.id })
      else if (head) add(named('approving'), says, `position:${head.id}`, `the ${head.title}`, { kind: 'committees', id: committee.id }, { ...marks, approves: line.id })
    }
  }
  return tasks
}

const leader = ({ organization }: Handbook): { authority: Authority; who: string } =>
  leadOf(organization) === 'board' ? { authority: 'board', who: `the ${boardName(organization)}` } : { authority: 'executive', who: `the ${executiveName(organization)}` }

/** The same, for each step of each procedure. */
const stepsOf = (handbook: Handbook) => {
  const taken: Id[] = [ANYTHING_ELSE]
  return inOrder(handbook.procedures).flatMap((procedure) =>
    procedure.steps.map((step) => {
      const id = idFrom(`${procedure.id} ${step.id}`, taken, 'step')
      taken.push(id)
      return { id, says: `${procedure.title}: ${step.action}`, who: lowerFirst(step.actor), authority: authorityIn(handbook, step.actor), from: { kind: 'procedures' as const, id: procedure.id } }
    })
  )
}

/**
 * The policies of some documents as they are compiled and asked: every answer
 * that is a role says which, and beside them are the two that say whose each
 * task is. Nothing is kept of it: it is worked out from what is.
 */
export const policiesOf = (handbook: Handbook): Record<Id, Policy> => {
  // Where an app lets somebody do something by what an answer says, each of whoever that names.
  const whoever = withWhoever(handbook)
  // And whose each color of a name tag is.
  const colored = withColors(handbook)
  const policies: Record<Id, Policy> = Object.fromEntries(
    Object.entries(handbook.policies).map(([id, policy]) => [
      id,
      policy.kind === 'choice' && whoever.has(id)
        ? { ...policy, outcomes: whoever.get(id)! }
        : policy.kind === 'choice'
          ? {
              ...policy,
              outcomes: policy.outcomes.map((outcome) => {
                const authority = authorityIn(handbook, outcome.label)
                return authority ? { ...outcome, authority } : outcome
              }),
            }
          : (colored.get(id) ?? policy),
    ])
  )
  const tasks = tasksOf(handbook)
  // A group that has written one of its own has said it.
  if (tasks.length > 0 && !Object.hasOwn(policies, WHO_DOES_WHAT)) {
    policies[WHO_DOES_WHAT] = routing(
      {
        id: WHO_DOES_WHAT,
        title: 'Who does what',
        purpose: 'So that whoever has something to get done knows whose it is.',
        notes: 'This is put together from what the officers do, what each committee handles, and what the rules say is somebody’s to decide.',
        lead: 'Something that has to be done is for',
      },
      { id: 'task', label: 'the task' },
      tasks,
      leader(handbook)
    )
  }
  // When each routine is done, by how often the policies that set them say.
  const routines = routinesPolicy(handbook)
  if (routines && !Object.hasOwn(policies, WHEN_ROUTINES_ARE_DONE)) policies[WHEN_ROUTINES_ARE_DONE] = routines
  // Whether something can be spent from the budget, by what is left of its line.
  const budget = budgetPolicy(handbook)
  if (budget && !Object.hasOwn(policies, SPENDING_FROM_THE_BUDGET)) policies[SPENDING_FROM_THE_BUDGET] = budget
  // What it takes to change the bylaws, where only their numbers say it.
  const amending = byTheNumbers(handbook)
  if (amending && !Object.hasOwn(policies, BY_THE_NUMBERS)) policies[BY_THE_NUMBERS] = amending
  const steps = stepsOf(handbook)
  if (steps.length > 0 && !Object.hasOwn(policies, WHO_DOES_EACH_STEP)) {
    policies[WHO_DOES_EACH_STEP] = routing(
      {
        id: WHO_DOES_EACH_STEP,
        title: 'Who does each step',
        purpose: 'So that a program taking somebody through a procedure knows who is next.',
        notes: 'This is put together from the steps of every procedure.',
        lead: 'A step of a procedure is for',
      },
      { id: 'step', label: 'the step' },
      steps as Task[],
      NOBODY
    )
  }
  return policies
}

const NOBODY = { who: 'nobody in particular' }

/**
 * Whose each task and each step is, by where it is said: kept beside each
 * position, committee, policy and procedure, for a program to read in the
 * policy every service runs, with whose anything else is. Procedure's own
 * policies put them together there: `org.fairgarden.authorities.policies`.
 */
export const responsibilitiesOf = (handbook: Handbook) => {
  const tasks = answersFor(tasksOf(handbook), leader(handbook))
  const steps = answersFor(stepsOf(handbook) as Task[], NOBODY)
  return { tasks: tasks.answered, otherwise: tasks.otherwise, steps: steps.answered, noStep: steps.otherwise }
}

/** Those the app puts together, which nobody wrote. */
export const isWorkedOut = (handbook: Pick<Handbook, 'policies'>, id: Id): boolean =>
  (id === WHO_DOES_WHAT || id === WHO_DOES_EACH_STEP || id === WHEN_ROUTINES_ARE_DONE || id === SPENDING_FROM_THE_BUDGET || id === BY_THE_NUMBERS) && !Object.hasOwn(handbook.policies, id)
