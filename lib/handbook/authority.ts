import { boardName, executiveName, hasBoard, hasExecutive, leadOf } from './bodies.ts'
import { capitalize } from './english.ts'
import { answer } from './library/helpers.ts'
import { idFrom, type Authority, type ChoiceExample, type ChoicePolicy, type Handbook, type Id, type Policy } from './model.ts'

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

const key = (text: string) => text.trim().replace(/^(the|an?|any|any one of the)\s+/i, '').replace(/[.!?]+$/, '').toLowerCase()

/**
 * The role some words are for, as they are written in a step or an answer:
 * "The treasurer", "the members at a meeting", "any officer". Nothing for
 * somebody who is only there that day, such as the applicant.
 */
export const authorityIn = ({ organization, positions, committees }: Pick<Handbook, 'organization' | 'positions' | 'committees'>, words: string): Authority | undefined => {
  const named = key(words)
  for (const { id, title } of Object.values(positions)) if (key(title) === named) return `position:${id}`
  for (const { id, name } of Object.values(committees)) if (key(name) === named) return `committee:${id}`
  if (hasBoard(organization) && (named === key(boardName(organization)) || named === 'board')) return 'board'
  if (hasExecutive(organization) && named === key(executiveName(organization))) return 'executive'
  if (/^officers?$/.test(named)) return 'officers'
  // "The members", and where they are to do it.
  return /^the members(?= |$)(?! (of|who|hearing|running)\b)/i.test(words.trim()) ? 'membership' : undefined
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
}

/** Names that the two policies here go by. */
export const WHO_DOES_WHAT = 'who_does_what'
export const WHO_DOES_EACH_STEP = 'who_does_each_step'

const ANYTHING_ELSE = 'anything_else'

/** One policy that answers a task with whoever it is for. */
const routing = (described: Pick<ChoicePolicy, 'id' | 'title' | 'purpose' | 'notes' | 'lead'>, fact: { id: Id; label: string }, tasks: readonly Task[], other: Omit<Task, 'says' | 'id'> | { who: string }): ChoicePolicy => {
  const outcomes = new Map<string, { id: Id; label: string; authority?: Authority }>()
  const outcomeFor = (who: string, authority?: Authority) => {
    const at = authority ?? who
    const known = outcomes.get(at)
    if (known) return known.id
    const id = idFrom(authority?.replace(/^.*:/, '') ?? who, [...outcomes.values()].map((outcome) => outcome.id), 'somebody')
    outcomes.set(at, { id, label: who, ...(authority ? { authority } : {}) })
    return id
  }
  const byOutcome = new Map<Id, Task[]>()
  for (const task of tasks) {
    const outcome = outcomeFor(task.who, task.authority)
    byOutcome.set(outcome, [...(byOutcome.get(outcome) ?? []), task])
  }
  const otherwise = outcomeFor(other.who, 'authority' in other ? other.authority : undefined)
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
  const add = (id: string, says: string, authority: Authority, who: string) => tasks.push({ id: idFrom(id, [ANYTHING_ELSE, ...tasks.map((task) => task.id)], 'task'), says, authority, who })
  for (const { id, title, duties } of Object.values(handbook.positions)) {
    for (const task of tasksIn(duties ?? '')) add(task.slice(0, 50), task, `position:${id}`, `the ${title}`)
  }
  for (const { id, name, handles = [] } of Object.values(handbook.committees)) {
    for (const task of handles.flatMap(tasksIn)) add(task.slice(0, 50), task, `committee:${id}`, `the ${name}`)
  }
  for (const policy of Object.values(handbook.policies)) {
    // "The members may change these bylaws": theirs to do, and how is what it goes on to say.
    if (policy.kind === 'permission' && policy.verb !== 'is') {
      const authority = authorityIn(handbook, policy.subject)
      if (authority) add(policy.id, capitalize(policy.action), authority, policy.subject.charAt(0).toLowerCase() + policy.subject.slice(1))
    }
    // Whose it is turns on something, so it is another policy's to say.
    if (policy.kind === 'choice' && policy.cases.length > 0 && policy.outcomes.some(({ label }) => authorityIn(handbook, label))) {
      add(policy.id, policy.title, `policy:${policy.id}`, `whoever “${policy.title}” says`)
    }
  }
  return tasks
}

const leader = ({ organization }: Handbook): { authority: Authority; who: string } =>
  leadOf(organization) === 'board' ? { authority: 'board', who: `the ${boardName(organization)}` } : { authority: 'executive', who: `the ${executiveName(organization)}` }

/** The same, for each step of each procedure. */
const stepsOf = (handbook: Handbook) => {
  const taken: Id[] = [ANYTHING_ELSE]
  return Object.values(handbook.procedures).flatMap((procedure) =>
    procedure.steps.map((step) => {
      const id = idFrom(`${procedure.id} ${step.id}`, taken, 'step')
      taken.push(id)
      return { id, says: `${procedure.title}: ${step.action}`, who: step.actor.charAt(0).toLowerCase() + step.actor.slice(1), authority: authorityIn(handbook, step.actor) }
    })
  )
}

/**
 * The policies of some documents as they are compiled and asked: every answer
 * that is a role says which, and beside them are the two that say whose each
 * task is. Nothing is kept of it: it is worked out from what is.
 */
export const policiesOf = (handbook: Handbook): Record<Id, Policy> => {
  const policies: Record<Id, Policy> = Object.fromEntries(
    Object.entries(handbook.policies).map(([id, policy]) => [
      id,
      policy.kind === 'choice'
        ? {
            ...policy,
            outcomes: policy.outcomes.map((outcome) => {
              const authority = authorityIn(handbook, outcome.label)
              return authority ? { ...outcome, authority } : outcome
            }),
          }
        : policy,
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
      { who: 'nobody in particular' }
    )
  }
  return policies
}

/** Those two, which nobody wrote. */
export const isWorkedOut = (handbook: Pick<Handbook, 'policies'>, id: Id): boolean => (id === WHO_DOES_WHAT || id === WHO_DOES_EACH_STEP) && !Object.hasOwn(handbook.policies, id)
