import { AMENDING, changesSaidBy, numbersIn, sameChanges } from './amending.ts'
import { conditionsOf, factsIn } from './conditions.ts'
import { bodyExists } from './bodies.ts'
import type { Condition, DecidingPolicy, Fact, Handbook, Id, Policy, Procedure } from './model.ts'
import { decides } from './model.ts'
import { changedFrom, holderOf } from './inherit.ts'
import { adviceFor, homesOf, usesOf, votesOutsideMeeting } from './placement.ts'

/**
 * What is wrong with the documents before any rule is run: a rule with a
 * blank in it, a step that turns on a policy that is gone, a policy that is
 * printed nowhere. An `error` has to be put right before the draft can be
 * saved or adopted; `advice` is for whoever is writing to weigh up.
 *
 * Each is a code and what it is about, for the page to put into words.
 */

export type Subject =
  | { kind: 'policy'; id: Id }
  | { kind: 'procedure'; id: Id }
  | { kind: 'chapter'; id: Id }
  | { kind: 'article'; id: Id }
  | { kind: 'organization' }
  | { kind: 'bylaws' }
  | { kind: 'position'; id: Id }
  | { kind: 'origin'; id: Id }

export const PROBLEMS = {
  organization_unnamed: 'error',
  organization_without_time_zone: 'advice',
  policy_untitled: 'error',
  policy_unfinished_sentence: 'error',
  policy_empty: 'error',
  policy_unplaced: 'error',
  policy_placed_twice: 'error',
  policy_unused: 'advice',
  fact_unlabelled: 'error',
  fact_without_choices: 'error',
  fact_unused: 'advice',
  requirement_empty: 'error',
  condition_stale: 'error',
  permission_without_requirements: 'error',
  choice_without_outcomes: 'error',
  choice_without_otherwise: 'error',
  case_without_outcome: 'error',
  example_incomplete: 'error',
  example_stale: 'error',
  example_untitled: 'advice',
  examples_need_yes: 'error',
  examples_need_no: 'error',
  examples_need_outcome: 'error',
  examples_skip_requirement: 'advice',
  inherited_changed: 'error',
  belongs_in_bylaws: 'advice',
  belongs_in_pnp: 'advice',
  votes_outside_meeting: 'advice',
  bylaws_long: 'advice',
  bylaws_changes_differ: 'error',
  bylaws_changes_unread: 'advice',
  procedure_untitled: 'error',
  procedure_unplaced: 'error',
  procedure_placed_twice: 'error',
  procedure_without_steps: 'error',
  step_empty: 'error',
  step_unknown_policy: 'error',
  step_unknown_goto: 'error',
  step_no_otherwise: 'advice',
  position_untitled: 'error',
  position_unknown_body: 'error',
  position_on_nothing: 'advice',
  chapter_untitled: 'error',
  chapter_unknown_owner: 'error',
  chapter_unowned: 'advice',
  chapter_unknown_content: 'error',
  section_empty: 'error',
  section_unknown_policy: 'error',
} as const satisfies Record<string, 'error' | 'advice'>

export type ProblemCode = keyof typeof PROBLEMS

export interface Problem {
  code: ProblemCode
  level: 'error' | 'advice'
  about: Subject
  /** What in it: a fact's words, a step's, an outcome's. */
  what?: string
}

type Found = Omit<Problem, 'level' | 'about'>

/** Whether a condition still makes sense with the facts there are: one may have been taken away, or changed type. */
const stale = (condition: Condition, facts: Map<Id, Fact>): boolean =>
  condition.tests.some((test) => {
    const fact = facts.get(test.fact)
    if (!fact) return true
    if ('is' in test) return fact.type !== 'yes_no'
    if ('among' in test) {
      return fact.type !== 'choice' || test.among.some((id) => !fact.choices.some((choice) => choice.id === id))
    }
    if (fact.type !== 'number' && fact.type !== 'money') return true
    const other = 'fact' in test.to ? test.to.fact : 'share' in test.to ? test.to.share.of : undefined
    // Dollars are held against dollars, and a count against a count.
    return other !== undefined && facts.get(other)?.type !== fact.type
  })

const suits = (fact: Fact, value: unknown): boolean =>
  fact.type === 'yes_no'
    ? typeof value === 'boolean'
    : fact.type === 'choice'
      ? fact.choices.some(({ id }) => id === value)
      : typeof value === 'number' && Number.isFinite(value)

/** What is wrong with the rule itself: with any of these it cannot be compiled, or not as anything meant. */
const ruleProblems = (policy: Policy): Found[] => {
  const found: Found[] = []
  if (!policy.title) found.push({ code: 'policy_untitled' })
  if (policy.kind === 'statement') {
    if (!policy.text) found.push({ code: 'policy_empty' })
    return found
  }

  const facts = new Map(policy.facts.map((fact) => [fact.id, fact]))
  for (const fact of policy.facts) {
    if (!fact.label || (fact.type === 'yes_no' && !fact.negative)) found.push({ code: 'fact_unlabelled', what: fact.label })
    if (fact.type === 'choice' && (fact.choices.length < 2 || fact.choices.some(({ label }) => !label))) {
      found.push({ code: 'fact_without_choices', what: fact.label })
    }
  }
  const conditions = conditionsOf(policy)
  if (conditions.some((condition) => condition.tests.length === 0)) found.push({ code: 'requirement_empty' })
  if (conditions.some((condition) => stale(condition, facts))) found.push({ code: 'condition_stale' })

  if (policy.kind === 'permission') {
    if (!policy.subject || !policy.action) found.push({ code: 'policy_unfinished_sentence' })
    if (policy.requirements.length === 0 && !policy.always) found.push({ code: 'permission_without_requirements' })
  } else {
    if (!policy.lead) found.push({ code: 'policy_unfinished_sentence' })
    const outcomes = new Set(policy.outcomes.map(({ id }) => id))
    // One answer is enough for what is always so: every expense is approved by the members.
    const always = policy.cases.length === 0 && outcomes.size === 1
    if ((outcomes.size < 2 && !always) || policy.outcomes.some(({ label }) => !label)) found.push({ code: 'choice_without_outcomes' })
    if (!policy.otherwise || !outcomes.has(policy.otherwise)) found.push({ code: 'choice_without_otherwise' })
    if (policy.cases.some(({ outcome }) => !outcomes.has(outcome))) found.push({ code: 'case_without_outcome' })
  }
  return found
}

/** Whether a policy says something definite enough to compile and try out. */
export const isComplete = (policy: Policy): boolean => ruleProblems(policy).every(({ code }) => PROBLEMS[code] !== 'error')

/** What its examples leave out. Every answer it can give has to be shown by one; that is what makes it mean something. */
const exampleProblems = (policy: DecidingPolicy): Found[] => {
  const found: Found[] = []
  for (const example of policy.examples) {
    if (!example.title) found.push({ code: 'example_untitled' })
    if (policy.facts.some((fact) => !suits(fact, example.facts[fact.id]))) {
      found.push({ code: 'example_incomplete', what: example.title })
    }
  }
  if (policy.kind === 'permission') {
    const requirements = new Set(policy.requirements.map(({ id }) => id))
    for (const { title, expect } of policy.examples) {
      if (expect.because?.some((id) => !requirements.has(id))) found.push({ code: 'example_stale', what: title })
    }
    // Nothing to try out where nothing is asked.
    if (policy.requirements.length > 0) {
      if (!policy.examples.some(({ expect }) => expect.allow)) found.push({ code: 'examples_need_yes' })
      if (!policy.examples.some(({ expect }) => !expect.allow)) found.push({ code: 'examples_need_no' })
    }
  } else if (policy.cases.length > 0) {
    for (const { title, expect } of policy.examples) {
      if (!policy.outcomes.some(({ id }) => id === expect.outcome)) found.push({ code: 'example_stale', what: title })
    }
    const possible = new Set([...policy.cases.map(({ outcome }) => outcome), policy.otherwise])
    for (const { id, label } of policy.outcomes) {
      if (possible.has(id) && !policy.examples.some(({ expect }) => expect.outcome === id)) {
        found.push({ code: 'examples_need_outcome', what: label })
      }
    }
  }
  return found
}

export const policyProblems = (policy: Policy): Problem[] => {
  const found = [...ruleProblems(policy)]
  if (decides(policy)) {
    const used = new Set(conditionsOf(policy).flatMap(factsIn))
    for (const fact of policy.facts) if (!used.has(fact.id)) found.push({ code: 'fact_unused', what: fact.label })
    found.push(...exampleProblems(policy))
  }
  return found.map((problem) => ({ ...problem, level: PROBLEMS[problem.code], about: { kind: 'policy', id: policy.id } }))
}

const procedureProblems = (procedure: Procedure, handbook: Handbook): Found[] => {
  const found: Found[] = []
  if (!procedure.title) found.push({ code: 'procedure_untitled' })
  if (procedure.steps.length === 0) found.push({ code: 'procedure_without_steps' })
  const steps = new Set(procedure.steps.map(({ id }) => id))
  procedure.steps.forEach((step, index) => {
    const what = String(index + 1)
    if (!step.actor || !step.action) found.push({ code: 'step_empty', what })
    for (const { policy, goTo, otherwise } of step.policies) {
      const used = handbook.policies[policy]
      if (!used) found.push({ code: 'step_unknown_policy', what })
      if (goTo && goTo !== 'end' && !steps.has(goTo)) found.push({ code: 'step_unknown_goto', what })
      if (used?.kind === 'permission' && !otherwise && !goTo) found.push({ code: 'step_no_otherwise', what })
    }
  })
  return found
}

/** Sections past which nobody reads the bylaws, and any change to them is a fight. */
const LONG_BYLAWS = 50

/** Everything wrong, or worth a thought, in the documents as they stand. */
export const problemsIn = (handbook: Handbook): Problem[] => {
  const problems: Problem[] = []
  const add = (about: Subject, found: Found[]) =>
    problems.push(...found.map((problem) => ({ ...problem, level: PROBLEMS[problem.code], about })))

  if (!handbook.organization.name) add({ kind: 'organization' }, [{ code: 'organization_unnamed' }])

  if (!handbook.organization.timeZone) add({ kind: 'organization' }, [{ code: 'organization_without_time_zone' }])

  for (const origin of Object.values(handbook.origins)) {
    if (origin.kind !== 'parent') continue
    for (const { kind, id } of changedFrom(handbook, origin)) {
      const thing = kind === 'policies' || kind === 'procedures' ? handbook[kind][id]?.title : undefined
      add({ kind: 'origin', id: origin.id }, [{ code: 'inherited_changed', what: thing ?? id.replaceAll('_', ' ') }])
    }
  }

  // One that another policy goes by is used, whatever no step says.
  const goneBy = new Set(Object.values(handbook.policies).flatMap((policy) => (decides(policy) ? policy.facts.flatMap((fact) => (fact.type === 'yes_no' && fact.policy ? [fact.policy] : [])) : [])))
  const homes = homesOf(handbook)
  const sections = handbook.bylaws.articles.flatMap(({ sections }) => sections)
  const count = (id: Id) =>
    sections.filter(({ policy }) => policy === id).length +
    handbook.pnp.chapters.flatMap(({ policies }) => policies).filter((policy) => policy === id).length

  for (const policy of Object.values(handbook.policies)) {
    // What is worth a thought about a parent's rule is the parent's to think about.
    const theirs = holderOf(handbook, { kind: 'policies', id: policy.id }) !== undefined
    problems.push(...policyProblems(policy).filter(({ level }) => !theirs || level === 'error'))
    const about: Subject = { kind: 'policy', id: policy.id }
    const home = homes.get(policy.id)
    if (!home) add(about, [{ code: 'policy_unplaced' }])
    else {
      if (count(policy.id) > 1) add(about, [{ code: 'policy_placed_twice' }])
      if (theirs) continue
      const advice = adviceFor(policy, home.place)
      if (advice) add(about, [{ code: advice.place === 'bylaws' ? 'belongs_in_bylaws' : 'belongs_in_pnp', what: advice.word }])
      // Only the bylaws can allow it, so there it is a decision, and anywhere else a slip.
      if (home.place === 'pnp' && votesOutsideMeeting(policy)) add(about, [{ code: 'votes_outside_meeting' }])
      if (home.place === 'pnp' && decides(policy) && usesOf(handbook, policy.id).length === 0 && !goneBy.has(policy.id)) add(about, [{ code: 'policy_unused' }])
    }
  }

  const placed = handbook.pnp.chapters.flatMap(({ procedures }) => procedures)
  for (const procedure of Object.values(handbook.procedures)) {
    const about: Subject = { kind: 'procedure', id: procedure.id }
    add(about, procedureProblems(procedure, handbook))
    const times = placed.filter((id) => id === procedure.id).length
    if (times !== 1) add(about, [{ code: times ? 'procedure_placed_twice' : 'procedure_unplaced' }])
  }

  for (const position of Object.values(handbook.positions)) {
    const about: Subject = { kind: 'position', id: position.id }
    if (!position.title) add(about, [{ code: 'position_untitled' }])
    if (position.on.length === 0) add(about, [{ code: 'position_on_nothing' }])
    if (position.on.some((body) => !bodyExists(handbook, body))) add(about, [{ code: 'position_unknown_body' }])
  }

  for (const chapter of handbook.pnp.chapters) {
    const about: Subject = { kind: 'chapter', id: chapter.id }
    if (!chapter.title) add(about, [{ code: 'chapter_untitled' }])
    if (!chapter.owner) {
      if (!holderOf(handbook, { kind: 'chapters', id: chapter.id })) add(about, [{ code: 'chapter_unowned' }])
    } else if (!handbook.committees[chapter.owner]) add(about, [{ code: 'chapter_unknown_owner' }])
    if (
      chapter.procedures.some((id) => !handbook.procedures[id]) ||
      chapter.policies.some((id) => !handbook.policies[id])
    ) {
      add(about, [{ code: 'chapter_unknown_content' }])
    }
  }

  if (sections.length > LONG_BYLAWS) add({ kind: 'bylaws' }, [{ code: 'bylaws_long', what: String(sections.length) }])

  // What it takes to change the bylaws is said twice, and a change is held to the numbers: the words cannot say other ones,
  // nor ones the bylaws could not keep. A parent's is its own business.
  if (Object.hasOwn(handbook.policies, AMENDING) && !holderOf(handbook, { kind: 'policies', id: AMENDING })) {
    const policy = handbook.policies[AMENDING]
    const [numbers, said] = [numbersIn(policy), changesSaidBy(policy)]
    const about: Subject = { kind: 'policy', id: AMENDING }
    if (!numbers) add(about, [{ code: 'bylaws_changes_unread' }])
    else if (!said || !sameChanges(said, handbook.bylaws.changes)) add(about, [{ code: 'bylaws_changes_differ' }])
  }

  for (const article of handbook.bylaws.articles) {
    const about: Subject = { kind: 'article', id: article.id }
    for (const section of article.sections) {
      if (!section.text && !section.policy) add(about, [{ code: 'section_empty', what: section.title }])
      if (section.policy && !handbook.policies[section.policy]) add(about, [{ code: 'section_unknown_policy', what: section.title }])
    }
  }
  return problems
}
