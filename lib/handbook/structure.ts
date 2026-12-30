import { addressOf } from './affiliates.ts'
import { AMENDING, changesSaidBy, numbersIn, sameChanges } from './amending.ts'
import { bindingsIn, boundIn, factOfTerm, misfitTerms, policiesAt, policiesBoundBy } from './bindings.ts'
import { isList } from './committee-names.ts'
import { conditionsOf, factsIn } from './conditions.ts'
import type { Finding } from './consistent.ts'
import { authorityIn, committeeRoles } from './authority.ts'
import { budgetsOf, fiscalYearAbove, fiscalYearIn, startsFiscalYear } from './budget.ts'
import { bodyExists } from './bodies.ts'
import { withArticle } from './calling.ts'
import { collectedOtherwise, paidOtherwise, wholeOnlyThough } from './dues-ways.ts'
import { placedInPolicy, placesIn } from './english.ts'
import { isForm, isQuestion, partsOfForm, unplacedIn, type FormPolicy } from './form.ts'
import { seatsAppointedIn } from './library/directors.ts'
import type { Affiliate, Condition, DecidingPolicy, Fact, Handbook, Id, Policy, Procedure, Section } from './model.ts'
import { decides, factOfQuantity, headingsOf, ownPoliciesIn, partsOf, policiesIn, yearEnding } from './model.ts'
import { notIn } from './passages.ts'
import { changedFrom, holderOf } from './inherit.ts'
import { changedInRepository, inRepository, type KeptThing } from './repository.ts'
import { adviceFor, homesOf, usesOf, votesOutsideMeeting } from './placement.ts'
import { namesFounders } from './readers.ts'
import { routinesOf, scheduleOf } from './routines.ts'
import { agendaProblems } from './the-year.ts'
import { leftToIn, leftToNobody } from './left-to.ts'
import { colorsOfNobody, nameTagsIn, saidOtherwise } from './name-tags.ts'
import { titledAlike } from './positions.ts'
import { AGENDA_KEPT, agreementNamed, DUES_KEPT, LOOKED_AFTER, PLACE_BOOKED, POSITIONS_KEPT, standardNamed, STANDARDS, standardsIn, untoldIn } from './standards.ts'
import type { TagGround } from './tag-colors.ts'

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
  | { kind: 'committee'; id: Id }
  | { kind: 'affiliation'; id: Id }
  | { kind: 'affiliate'; id: Id }
  | { kind: 'origin'; id: Id }
  | { kind: 'inconsistencies' }
  | { kind: 'repository' }

export const PROBLEMS = {
  'organization-unnamed': 'error',
  'organization-without-time-zone': 'advice',
  'policy-untitled': 'error',
  'policy-unfinished-sentence': 'error',
  'policy-empty': 'error',
  'policy-unplaced': 'error',
  'policy-placed-twice': 'error',
  'policy-unused': 'advice',
  'answer-reworded': 'error',
  'answer-unknown': 'error',
  'who-is-nobody': 'advice',
  'who-is-several': 'advice',
  'color-is-nobodys': 'advice',
  'color-said-otherwise': 'advice',
  'value-missing': 'advice',
  'fact-unlabelled': 'error',
  'fact-without-choices': 'error',
  'fact-unused': 'advice',
  'requirement-empty': 'error',
  'condition-stale': 'error',
  'permission-without-requirements': 'error',
  'choice-without-outcomes': 'error',
  'choice-without-otherwise': 'error',
  'case-without-outcome': 'error',
  'example-incomplete': 'error',
  'example-stale': 'error',
  'example-untitled': 'advice',
  'examples-need-yes': 'error',
  'examples-need-no': 'error',
  'examples-need-outcome': 'error',
  'examples-skip-requirement': 'advice',
  'inherited-changed': 'error',
  'repository-changed': 'error',
  'belongs-in-bylaws': 'advice',
  'belongs-in-pnp': 'advice',
  'votes-outside-meeting': 'advice',
  'bylaws-long': 'advice',
  'bylaws-changes-differ': 'error',
  'bylaws-changes-unread': 'advice',
  'standard-unknown': 'error',
  'standard-twice': 'error',
  'agreement-unknown': 'error',
  'agreement-twice': 'error',
  'set-in-unknown': 'error',
  'set-by-unknown': 'error',
  'routine-twice': 'error',
  'routine-without-procedure': 'advice',
  'carries-out-unknown': 'error',
  'agenda-about-unknown': 'error',
  'agenda-body-unknown': 'error',
  'agenda-from-unknown': 'error',
  'agenda-to-unknown': 'error',
  'agenda-line-twice': 'error',
  'agenda-without-month': 'advice',
  'agenda-month-not-its': 'error',
  'dues-paid-otherwise': 'advice',
  'dues-collected-otherwise': 'advice',
  'dues-whole-to-vote': 'advice',
  'dues-whole-to-stand': 'advice',
  'budget-spender-unknown': 'advice',
  'budget-without-year': 'error',
  'budget-off-fiscal-year': 'error',
  'budget-without-fiscal-year': 'advice',
  'budget-year-twice': 'error',
  'budgets-kept': 'advice',
  'question-unplaced': 'error',
  'question-without-options': 'error',
  'question-after-nothing': 'error',
  'spending-rule-unknown': 'error',
  'spending-rule-twice': 'error',
  'spending-rule-kind': 'error',
  'standard-kind': 'error',
  'standard-untold': 'advice',
  'procedure-untitled': 'error',
  'procedure-unplaced': 'error',
  'procedure-placed-twice': 'error',
  'procedure-without-steps': 'error',
  'step-empty': 'error',
  'step-unknown-policy': 'error',
  'step-unknown-goto': 'error',
  'step-no-otherwise': 'advice',
  'position-untitled': 'error',
  'position-unknown-body': 'error',
  'position-on-nothing': 'advice',
  'position-titled-alike': 'advice',
  'more-appointed-than-directors': 'error',
  'committee-without-head': 'advice',
  'committee-head-unknown': 'error',
  'affiliate-unnamed': 'error',
  'affiliate-unknown-affiliation': 'error',
  'affiliate-is-nothing': 'advice',
  'affiliate-same-address': 'error',
  'binding-unknown-who': 'error',
  'binding-unknown-policy': 'error',
  'binding-to-nothing': 'error',
  'binding-signed-by-many': 'error',
  'binding-term-misfit': 'error',
  'binding-terms-differ': 'error',
  'chapter-untitled': 'error',
  'chapter-unknown-owner': 'error',
  'chapter-unowned': 'advice',
  'chapter-unknown-content': 'error',
  'section-empty': 'error',
  'section-unknown-policy': 'error',
  'section-also-without-words': 'error',
  'passage-not-in-words': 'error',
  'passage-named-twice': 'error',
  'passage-unknown-policy': 'error',
  'passage-without-rule': 'advice',
  'inconsistency-twice': 'error',
  'inconsistency-unknown-policy': 'advice',
  'policies-disagree': 'advice',
  'policies-inconsistent': 'advice',
} as const satisfies Record<string, 'error' | 'advice'>

export type ProblemCode = keyof typeof PROBLEMS

export interface Problem {
  code: ProblemCode
  level: 'error' | 'advice'
  about: Subject
  /** What in it: a fact's words, a step's, an outcome's. */
  what?: string
  /** For two policies that disagree: who this one has decide, and who the other, by its title, does. See `overlaps.ts`. */
  disagrees?: { says: string; other: string; otherSays: string }
  /** For what a policy says that cannot be so beside another: what each of them has. See `consistent.ts`. */
  finding?: Finding
  /** What an answer said before its words were changed. */
  before?: string
  /** What does not go with the rest is in words of the group's own, which its questions would write over. */
  own?: true
  /** The color that is for `what`, who is nobody here; or that the apps go by, where the words say another. */
  color?: TagGround
  /** The color that the words say. */
  said?: TagGround
}

type Found = Omit<Problem, 'level' | 'about'>

/** Whether a condition still makes sense with the facts there are: one may have been taken away, or changed type. */
const stale = (condition: Condition, facts: Map<Id, Fact>): boolean =>
  condition.tests.some((test) => {
    const fact = facts.get(test.fact)
    if (!fact) return true
    if ('is' in test) return fact.type !== 'yes-no'
    if ('among' in test) {
      return fact.type !== 'choice' || test.among.some((id) => !fact.choices.some((choice) => choice.id === id))
    }
    if (fact.type !== 'number' && fact.type !== 'money') return true
    const other = factOfQuantity(test.to)
    // Dollars are held against dollars, and a count against a count.
    return other !== undefined && facts.get(other)?.type !== fact.type
  })

const suits = (fact: Fact, value: unknown): boolean =>
  fact.type === 'yes-no'
    ? typeof value === 'boolean'
    : fact.type === 'choice'
      ? fact.choices.some(({ id }) => id === value)
      : typeof value === 'number' && Number.isFinite(value)

/** What is wrong with the rule itself: with any of these it cannot be compiled, or not as anything meant. */
const ruleProblems = (policy: Policy): Found[] => {
  const found: Found[] = []
  if (!policy.title) found.push({ code: 'policy-untitled' })
  if (policy.kind === 'statement') {
    if (!policy.text) found.push({ code: 'policy-empty' })
    return found
  }

  const facts = new Map(policy.facts.map((fact) => [fact.id, fact]))
  for (const fact of policy.facts) {
    if (!fact.label || (fact.type === 'yes-no' && !fact.negative)) found.push({ code: 'fact-unlabelled', what: fact.label })
    if (fact.type === 'choice' && (fact.choices.length < 2 || fact.choices.some(({ label }) => !label))) {
      found.push({ code: 'fact-without-choices', what: fact.label })
    }
  }
  const conditions = conditionsOf(policy)
  if (conditions.some((condition) => condition.tests.length === 0)) found.push({ code: 'requirement-empty' })
  if (conditions.some((condition) => stale(condition, facts))) found.push({ code: 'condition-stale' })

  if (policy.kind === 'permission') {
    if (!policy.subject || !policy.action) found.push({ code: 'policy-unfinished-sentence' })
    if (policy.requirements.length === 0 && !policy.always) found.push({ code: 'permission-without-requirements' })
  } else {
    if (!policy.lead) found.push({ code: 'policy-unfinished-sentence' })
    const outcomes = new Set(policy.outcomes.map(({ id }) => id))
    // One answer is enough for what is always so: every expense is approved by the members.
    const always = policy.cases.length === 0 && outcomes.size === 1
    if ((outcomes.size < 2 && !always) || policy.outcomes.some(({ label }) => !label)) found.push({ code: 'choice-without-outcomes' })
    if (!policy.otherwise || !outcomes.has(policy.otherwise)) found.push({ code: 'choice-without-otherwise' })
    if (policy.cases.some(({ outcome }) => !outcomes.has(outcome))) found.push({ code: 'case-without-outcome' })
  }
  return found
}

/** Whether a policy says something definite enough to compile and try out. */
export const isComplete = (policy: Policy): boolean => ruleProblems(policy).every(({ code }) => PROBLEMS[code] !== 'error')

/** What its examples leave out. Every answer it can give has to be shown by one; that is what makes it mean something. */
const exampleProblems = (policy: DecidingPolicy): Found[] => {
  const found: Found[] = []
  for (const example of policy.examples) {
    if (!example.title) found.push({ code: 'example-untitled' })
    if (policy.facts.some((fact) => !suits(fact, example.facts[fact.id]))) {
      found.push({ code: 'example-incomplete', what: example.title })
    }
  }
  if (policy.kind === 'permission') {
    const requirements = new Set(policy.requirements.map(({ id }) => id))
    for (const { title, expect } of policy.examples) {
      if (expect.because?.some((id) => !requirements.has(id))) found.push({ code: 'example-stale', what: title })
    }
    // Nothing to try out where nothing is asked.
    if (policy.requirements.length > 0) {
      if (!policy.examples.some(({ expect }) => expect.allow)) found.push({ code: 'examples-need-yes' })
      if (!policy.examples.some(({ expect }) => !expect.allow)) found.push({ code: 'examples-need-no' })
    }
  } else if (policy.cases.length > 0) {
    for (const { title, expect } of policy.examples) {
      if (!policy.outcomes.some(({ id }) => id === expect.outcome)) found.push({ code: 'example-stale', what: title })
    }
    const possible = new Set([...policy.cases.map(({ outcome }) => outcome), policy.otherwise])
    for (const { id, label } of policy.outcomes) {
      if (possible.has(id) && !policy.examples.some(({ expect }) => expect.outcome === id)) {
        found.push({ code: 'examples-need-outcome', what: label })
      }
    }
  }
  return found
}

/** What would leave somebody with a question of a form they are never asked, or cannot answer. */
const questionProblems = (policy: FormPolicy): Found[] => {
  const found: Found[] = unplacedIn(policy).map(({ label }) => ({ code: 'question-unplaced', what: label }))
  const asked = partsOfForm(policy, { currency: 'USD' }).flatMap((part) => ('question' in part ? [part.question] : []))
  const questions = new Map(policy.terms.filter(isQuestion).map((question) => [question.id, question]))
  for (const { id, label, value, options, when } of questions.values()) {
    if ((value === 'one' || value === 'several') && !options?.length) found.push({ code: 'question-without-options', what: label })
    const other = when && questions.get(when.question)
    const answers = other?.value === 'yes-no' ? ['yes', 'no'] : other?.value === 'one' ? (other.options ?? []).map((option) => option.id) : []
    if (when && (asked.indexOf(when.question) >= asked.indexOf(id) || !when.is.every((answer) => answers.includes(answer)))) found.push({ code: 'question-after-nothing', what: label })
  }
  return found
}

export const policyProblems = (policy: Policy): Problem[] => {
  const found = [...ruleProblems(policy)]
  // Read as `{notice}`, by everybody.
  const called = placesIn(policy.terms)
  const empty = [...placedInPolicy(policy)].filter((id) => !called.has(id))
  if (empty.length > 0) found.push({ code: 'value-missing', what: empty.map((id) => `{${id}}`).join(', ') })
  if (isForm(policy)) found.push(...questionProblems(policy))
  if (decides(policy)) {
    const used = new Set(conditionsOf(policy).flatMap(factsIn))
    for (const fact of policy.facts) if (!used.has(fact.id)) found.push({ code: 'fact-unused', what: fact.label })
    found.push(...exampleProblems(policy))
  }
  return found.map((problem) => ({ ...problem, level: PROBLEMS[problem.code], about: { kind: 'policy', id: policy.id } }))
}

const procedureProblems = (procedure: Procedure, handbook: Handbook): Found[] => {
  const found: Found[] = []
  if (!procedure.title) found.push({ code: 'procedure-untitled' })
  if (procedure.steps.length === 0) found.push({ code: 'procedure-without-steps' })
  const steps = new Set(procedure.steps.map(({ id }) => id))
  procedure.steps.forEach((step, index) => {
    const what = String(index + 1)
    if (!step.actor || !step.action) found.push({ code: 'step-empty', what })
    for (const { policy, goTo, otherwise } of step.policies) {
      const used = handbook.policies[policy]
      if (!used) found.push({ code: 'step-unknown-policy', what })
      if (goTo && goTo !== 'end' && !steps.has(goTo)) found.push({ code: 'step-unknown-goto', what })
      if (used?.kind === 'permission' && !otherwise && !goTo) found.push({ code: 'step-no-otherwise', what })
    }
  })
  return found
}

/** One place where the documents do not go together on how the dues are paid, by the policy to change. */
export interface OnDues {
  policy: Id
  code: 'dues-paid-otherwise' | 'dues-collected-otherwise' | 'dues-whole-to-vote' | 'dues-whole-to-stand'
  what?: string
  own?: true
}

/**
 * Where the documents do not go together on how the dues are paid: what the
 * dues are says it another way; the rule for collecting them goes by other
 * ways or months than there are now; or what a member keeps up takes all of
 * the year's, though they can be paid in parts, with whether nobody who pays
 * so could vote before the last. Each of the last two is the group's `own`
 * where its questions did not write it or no longer say all of it. A parent's
 * is its own to think about; what is kept in the repository, and changed only
 * there, is among them, for whoever looks after that.
 */
export const onDues = (handbook: Handbook): OnDues[] => {
  const [otherwise, collected, whole] = [paidOtherwise(handbook), collectedOtherwise(handbook), wholeOnlyThough(handbook)]
  // In a federation it is an organization that pays, and somebody it sends who votes.
  const { sends } = handbook.organization
  const found: OnDues[] = [
    ...(otherwise ? [{ policy: otherwise.dues.id, code: 'dues-paid-otherwise' as const, what: otherwise.paid.title }] : []),
    ...(collected ? [{ policy: collected.collecting.id, code: 'dues-collected-otherwise' as const, what: collected.paid.title, ...(collected.own ? { own: collected.own } : {}) }] : []),
    ...(whole ? [{ policy: whole.standing.id, code: whole.votes ? ('dues-whole-to-vote' as const) : ('dues-whole-to-stand' as const), ...(sends ? { what: withArticle(sends.one) } : {}), ...(whole.own ? { own: whole.own } : {}) }] : []),
  ]
  return found.filter(({ policy }) => holderOf(handbook, { kind: 'policies', id: policy }) === undefined)
}

/** Sections past which nobody reads the bylaws, and any change to them is a fight. */
const LONG_BYLAWS = 50

/** Everything wrong, or worth a thought, in the documents as they stand. */
export const problemsIn = (handbook: Handbook): Problem[] => {
  const problems: Problem[] = []
  const add = (about: Subject, found: Found[]) =>
    problems.push(...found.map((problem) => ({ ...problem, level: PROBLEMS[problem.code], about })))

  if (!handbook.organization.name) add({ kind: 'organization' }, [{ code: 'organization-unnamed' }])

  if (!handbook.organization.timeZone) add({ kind: 'organization' }, [{ code: 'organization-without-time-zone' }])

  // Where the documents disagree with themselves: each noted once, about policies there are. One taken out since may have settled it.
  const noted = new Set<Id>()
  for (const inconsistency of handbook.inconsistencies ?? []) {
    if (noted.has(inconsistency.id)) add({ kind: 'inconsistencies' }, [{ code: 'inconsistency-twice', what: inconsistency.title }])
    noted.add(inconsistency.id)
    if (inconsistency.policies.some((id) => !Object.hasOwn(handbook.policies, id))) add({ kind: 'inconsistencies' }, [{ code: 'inconsistency-unknown-policy', what: inconsistency.title }])
  }

  for (const origin of Object.values(handbook.origins)) {
    if (origin.kind !== 'parent') continue
    for (const { kind, id } of changedFrom(handbook, origin)) {
      const thing = kind === 'policies' || kind === 'procedures' ? handbook[kind][id]?.title : undefined
      add({ kind: 'origin', id: origin.id }, [{ code: 'inherited-changed', what: thing ?? id.replaceAll('-', ' ') }])
    }
  }

  if (!handbook.repository?.changeable) for (const { title } of changedInRepository(handbook)) add({ kind: 'repository' }, [{ code: 'repository-changed', what: title }])

  // One that another policy goes by is used, whatever no step says.
  const goneBy = new Set(Object.values(handbook.policies).flatMap((policy) => (decides(policy) ? policy.facts.flatMap((fact) => (fact.type === 'yes-no' && fact.policy ? [fact.policy] : [])) : [])))
  // Nor does a step say who looks after an app: the app asks.
  const looked = standardsIn(handbook).get(LOOKED_AFTER)
  if (looked) goneBy.add(looked.id)
  // Nor who keeps the record of dues, where no steps collect them; who keeps the agenda and who books the place, which Meetings asks; nor who writes down who holds which position, which id does.
  for (const kept of [DUES_KEPT, AGENDA_KEPT, PLACE_BOOKED, POSITIONS_KEPT]) {
    const keeping = standardsIn(handbook).get(kept)
    if (keeping) goneBy.add(keeping.id)
  }
  // Whom something is left to can be the board, and that says nothing of the board.
  const left = new Set(leftToIn(handbook).keys())
  // Nor does whose name tags are which color.
  const tags = nameTagsIn(handbook)
  if (tags) left.add(tags.policy.id)
  const homes = homesOf(handbook)
  const sections = handbook.bylaws.articles.flatMap(({ sections }) => sections)
  const count = (id: Id) =>
    sections.flatMap(policiesIn).filter((policy) => policy === id).length +
    handbook.pnp.chapters.flatMap((chapter) => [...chapter.policies, ...policiesIn(chapter), ...partsOf(chapter).flatMap(({ part }) => policiesIn(part))]).filter((policy) => policy === id).length

  for (const policy of Object.values(handbook.policies)) {
    // What is worth a thought about a parent's rule is the parent's to think about.
    const theirs = holderOf(handbook, { kind: 'policies', id: policy.id }) !== undefined
    problems.push(...policyProblems(policy).filter(({ level }) => !theirs || level === 'error'))
    const about: Subject = { kind: 'policy', id: policy.id }
    const home = homes.get(policy.id)
    if (!home) add(about, [{ code: 'policy-unplaced' }])
    else {
      if (count(policy.id) > 1) add(about, [{ code: 'policy-placed-twice' }])
      if (theirs) continue
      // Which committees there are is for whoever creates them to say, wherever else they are governed; whom a group started with, for its founding agreement; and what somebody who wants to join is asked, for whoever asks them.
      const advice = isList(policy, 'members') || isList(policy, 'board') || namesFounders(policy) || isForm(policy) || left.has(policy.id) ? undefined : adviceFor(policy, home.place)
      if (advice) add(about, [{ code: advice.place === 'bylaws' ? 'belongs-in-bylaws' : 'belongs-in-pnp', what: advice.word }])
      // Only the bylaws can allow it, so there it is a decision, and anywhere else a slip.
      if (home.place === 'pnp' && votesOutsideMeeting(policy)) add(about, [{ code: 'votes-outside-meeting' }])
      if (home.place === 'pnp' && decides(policy) && usesOf(handbook, policy.id).length === 0 && !goneBy.has(policy.id)) add(about, [{ code: 'policy-unused' }])
    }
  }

  const placed = handbook.pnp.chapters.flatMap(({ procedures }) => procedures)
  for (const procedure of Object.values(handbook.procedures)) {
    const about: Subject = { kind: 'procedure', id: procedure.id }
    add(about, procedureProblems(procedure, handbook))
    const times = placed.filter((id) => id === procedure.id).length
    if (times !== 1) add(about, [{ code: times ? 'procedure-placed-twice' : 'procedure-unplaced' }])
  }

  for (const position of Object.values(handbook.positions)) {
    const about: Subject = { kind: 'position', id: position.id }
    if (!position.title) add(about, [{ code: 'position-untitled' }])
    if (position.on.length === 0) add(about, [{ code: 'position-on-nothing' }])
    if (position.on.some((body) => !bodyExists(handbook, body))) add(about, [{ code: 'position-unknown-body' }])
  }

  // The first of them is where it is said, once: most often a committee took another name, and its head did not.
  for (const [position] of titledAlike(handbook)) add({ kind: 'position', id: position.id }, [{ code: 'position-titled-alike' }])

  for (const committee of Object.values(handbook.committees)) {
    const about: Subject = { kind: 'committee', id: committee.id }
    // A head and a secretary are positions on it, and two of them: the head is the secretary where there is no other.
    const { head, secretary } = committeeRoles(handbook, committee)
    if (!committee.head) add(about, [{ code: 'committee-without-head' }])
    if ((committee.head && !head) || (committee.secretary && !secretary)) add(about, [{ code: 'committee-head-unknown', what: [committee.head, committee.secretary].filter(Boolean).join(', ') }])
  }

  // Said in two places in a group its board alone runs, and in one where the members elect it: with nobody left for them to choose, either way.
  const policyOf = (id: Id) => (Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined)
  const [appointing, counting, directors] = handbook.organization.boardRun ? ['appointed-directors', 'the-directors', 'most'] : ['acting-between-meetings', 'acting-between-meetings', 'directors']
  const [appointed, most] = [seatsAppointedIn(policyOf(appointing)), policyOf(counting)?.terms?.find(({ id }) => id === directors)]
  if (appointed !== undefined && most?.type === 'number' && appointed >= most.value) add({ kind: 'policy', id: appointing }, [{ code: 'more-appointed-than-directors', what: String(most.value) }])

  for (const affiliation of Object.values(handbook.affiliations)) if (!affiliation.name) add({ kind: 'affiliation', id: affiliation.id }, [{ code: 'affiliate-unnamed' }])
  const addresses = new Map<string, Affiliate>()
  for (const affiliate of Object.values(handbook.affiliates)) {
    const about: Subject = { kind: 'affiliate', id: affiliate.id }
    if (!affiliate.name) add(about, [{ code: 'affiliate-unnamed' }])
    const gone = affiliate.affiliations.filter((id) => !Object.hasOwn(handbook.affiliations, id))
    if (gone.length > 0) add(about, [{ code: 'affiliate-unknown-affiliation', what: gone.map((id) => id.replaceAll('-', ' ')).join(', ') }])
    if (affiliate.affiliations.length === 0) add(about, [{ code: 'affiliate-is-nothing' }])
    // The first of them would be told, and sign, as either.
    const address = addressOf(affiliate)
    const first = address === undefined ? undefined : addresses.get(address)
    if (address !== undefined && !first) addresses.set(address, affiliate)
    if (first) add(about, [{ code: 'affiliate-same-address', what: first.name || first.id }])
  }

  // A binding policy binds somebody there is to something there is, and settles what those policies ask as they ask it.
  const settled = new Map<string, string>()
  for (const binding of bindingsIn(handbook)) {
    const about: Subject = { kind: 'policy', id: binding.id }
    const { who, to } = binding.binds
    if (!boundIn(handbook, who)) add(about, [{ code: 'binding-unknown-who', what: who.split(':')[1].replaceAll('-', ' ') }])
    const gone = to.filter((one) => policiesAt(handbook, one) === undefined)
    if (gone.length > 0) add(about, [{ code: 'binding-unknown-policy', what: gone.join(', ') }])
    if (to.length === 0) add(about, [{ code: 'binding-to-nothing' }])
    if (binding.binds.signings && who.startsWith('affiliation:')) add(about, [{ code: 'binding-signed-by-many' }])
    const misfits = misfitTerms(handbook, binding)
    if (misfits.length > 0) add(about, [{ code: 'binding-term-misfit', what: misfits.map(({ label }) => label).join('; ') }])
    // Two that bind the same ones to the same policy, each on terms of its own that the other does not have.
    for (const term of binding.terms ?? []) {
      const value = factOfTerm(term)
      if (value === undefined) continue
      for (const policy of policiesBoundBy(handbook, binding)) {
        const key = `${who} ${policy} ${term.id}`
        const before = settled.get(key)
        settled.set(key, before ?? JSON.stringify(value))
        if (before === undefined || before === JSON.stringify(value)) continue
        add(about, [{ code: 'binding-terms-differ', what: term.label }])
        break
      }
    }
  }

  // Each passage is in the words it is of, once, and has a name of its own there.
  const made = [handbook.positions, handbook.committees, handbook.procedures, handbook.affiliations].flatMap((all) => Object.values<{ setIn?: string }>(all))
  const madeIn = new Set(made.flatMap(({ setIn: where }) => (where ? [where] : [])))
  const passagesOf = (about: Subject, at: string, { text, passages }: Pick<Section, 'text' | 'passages'>, taken: readonly Id[] = []) => {
    for (const { title, id } of notIn(text, passages)) add(about, [{ code: 'passage-not-in-words', what: title || id }])
    for (const { title, id, readWith = [], ...rest } of passages ?? []) {
      if (readWith.some((policy) => !Object.hasOwn(handbook.policies, policy))) add(about, [{ code: 'passage-unknown-policy', what: title || id }])
      // One that makes a position, or a committee, has that.
      if (readWith.length === 0 && ownPoliciesIn(rest).length === 0 && !madeIn.has(`${at}/${id}`)) add(about, [{ code: 'passage-without-rule', what: title || id }])
    }
    const names = [...taken, ...(passages ?? []).map(({ id }) => id)]
    for (const id of new Set(names.filter((name, index) => names.indexOf(name) !== index))) add(about, [{ code: 'passage-named-twice', what: id }])
  }
  for (const chapter of handbook.pnp.chapters) {
    const about: Subject = { kind: 'chapter', id: chapter.id }
    if (!chapter.title) add(about, [{ code: 'chapter-untitled' }])
    if (!chapter.owner) {
      if (!holderOf(handbook, { kind: 'chapters', id: chapter.id })) add(about, [{ code: 'chapter-unowned' }])
    } else if (!handbook.committees[chapter.owner]) add(about, [{ code: 'chapter-unknown-owner' }])
    if (
      chapter.procedures.some((id) => !handbook.procedures[id]) ||
      chapter.policies.some((id) => !handbook.policies[id]) ||
      [chapter, ...partsOf(chapter).map(({ part }) => part)].some((holder) => policiesIn(holder).some((id) => !Object.hasOwn(handbook.policies, id)))
    ) {
      add(about, [{ code: 'chapter-unknown-content' }])
    }
    passagesOf(about, `pnp/${chapter.id}`, { ...chapter, text: [chapter.intro, chapter.closing].filter(Boolean).join('\n\n') }, (chapter.parts ?? []).map(({ id }) => id))
    for (const { part, above } of partsOf(chapter)) {
      if (part.also?.length && !part.text) add(about, [{ code: 'section-also-without-words', what: part.title }])
      passagesOf(about, ['pnp', chapter.id, ...above.map(({ id }) => id), part.id].join('/'), part, (part.parts ?? []).map(({ id }) => id))
    }
  }

  if (sections.length > LONG_BYLAWS) add({ kind: 'bylaws' }, [{ code: 'bylaws-long', what: String(sections.length) }])

  // What it takes to change the bylaws is said twice, and a change is held to the numbers: the words cannot say other ones,
  // nor ones the bylaws could not keep. A parent's is its own business.
  if (Object.hasOwn(handbook.policies, AMENDING) && !holderOf(handbook, { kind: 'policies', id: AMENDING })) {
    const policy = handbook.policies[AMENDING]
    const [numbers, said] = [numbersIn(policy), changesSaidBy(policy)]
    const about: Subject = { kind: 'policy', id: AMENDING }
    if (!numbers) add(about, [{ code: 'bylaws-changes-unread' }])
    else if (!said || !sameChanges(said, handbook.bylaws.changes)) add(about, [{ code: 'bylaws-changes-differ' }])
  }

  // What an app lets somebody do goes by what an answer says: as it was written, and as whoever it names is called here.
  for (const { policy, ...problem } of leftToNobody(handbook)) add({ kind: 'policy', id: policy }, [problem])
  for (const { policy, ...problem } of [...colorsOfNobody(handbook), ...saidOtherwise(handbook)]) add({ kind: 'policy', id: policy }, [problem])

  // A standard is filled by one policy of the kind it asks for, which reads what the services tell it.
  for (const policy of Object.values(handbook.policies)) {
    if (!policy.standard) continue
    const about: Subject = { kind: 'policy', id: policy.id }
    const standard = standardNamed(policy.standard)
    if (!standard) add(about, [{ code: 'standard-unknown', what: policy.standard }])
    else if (Object.values(handbook.policies).some((other) => other !== policy && other.standard === policy.standard)) add(about, [{ code: 'standard-twice', what: standard.title }])
    else if (standard.kind !== policy.kind) add(about, [{ code: 'standard-kind', what: standard.title }])
  }
  // A chapter is one standard agreement, of those the services know, and no other chapter is the same one.
  for (const chapter of handbook.pnp.chapters) {
    if (!chapter.standard) continue
    const agreement = agreementNamed(chapter.standard)
    const about: Subject = { kind: 'chapter', id: chapter.id }
    if (!agreement) add(about, [{ code: 'agreement-unknown', what: chapter.standard }])
    else if (handbook.pnp.chapters.some((other) => other !== chapter && other.standard === chapter.standard)) add(about, [{ code: 'agreement-twice', what: agreement.title }])
  }
  // What is set in the documents is set somewhere in them, and what a policy leaves for another to set is a policy.
  const headings = headingsOf(handbook)
  const setIn = (about: Subject, where: string | undefined) => {
    if (where !== undefined && !headings.has(where)) add(about, [{ code: 'set-in-unknown', what: where }])
  }
  for (const position of Object.values(handbook.positions)) setIn({ kind: 'position', id: position.id }, position.setIn)
  for (const procedure of Object.values(handbook.procedures)) setIn({ kind: 'procedure', id: procedure.id }, procedure.setIn)
  for (const committee of Object.values(handbook.committees)) setIn({ kind: 'organization' }, committee.setIn)
  for (const affiliation of Object.values(handbook.affiliations)) setIn({ kind: 'affiliation', id: affiliation.id }, affiliation.setIn)
  setIn({ kind: 'bylaws' }, handbook.bylaws.changes.setIn)
  for (const policy of Object.values(handbook.policies)) {
    // What its words leave open is set by a policy, or by a procedure: how a routine is done, by the body it is left to.
    const gone = (policy.setBy ?? []).filter((id) => !Object.hasOwn(handbook.policies, id) && !Object.hasOwn(handbook.procedures, id))
    if (gone.length > 0) add({ kind: 'policy', id: policy.id }, [{ code: 'set-by-unknown', what: gone.join(', ') }])
  }

  // Each routine is one, by its id, and something says how it is done; each procedure that carries one out names one there is.
  const routineAt = new Map<Id, Id>()
  for (const routine of routinesOf(handbook)) {
    const about: Subject = { kind: 'policy', id: routine.policy }
    if (routineAt.has(routine.id)) add(about, [{ code: 'routine-twice', what: routine.id }])
    routineAt.set(routine.id, routine.policy)
    // What a meeting takes up needs no steps of its own, beside those of the meeting.
    if (routine.procedures.length === 0 && routine.agenda.length === 0) add(about, [{ code: 'routine-without-procedure', what: routine.label }])
  }
  for (const { policy, ...problem } of agendaProblems(handbook)) add({ kind: 'policy', id: policy }, [problem])
  for (const { policy, ...problem } of onDues(handbook)) add({ kind: 'policy', id: policy }, [problem])
  // Each budget is for one fiscal year, as the organization's starts, and no other is; two are kept at most. A line given to somebody is given to a role there is.
  const budgets = budgetsOf(handbook)
  const fiscalYear = fiscalYearIn(handbook)
  // Of two whose years overlap, the second: which budget a service means, asked by the year one starts in, or by today, is then never two.
  const dated: string[] = []
  for (const budget of budgets) {
    const about: Subject = { kind: 'policy', id: budget.policy }
    if (!budget.starts) add(about, [{ code: 'budget-without-year' }])
    else if (!fiscalYear) add(about, fiscalYearAbove(handbook) ? [] : [{ code: 'budget-without-fiscal-year' }])
    else if (!startsFiscalYear(budget.starts, fiscalYear)) add(about, [{ code: 'budget-off-fiscal-year', what: budget.starts }])
    const overlapping = budget.starts && dated.find((other) => other <= yearEnding(budget.starts!) && budget.starts! <= yearEnding(other))
    if (overlapping) add(about, [{ code: 'budget-year-twice', what: overlapping }])
    if (budget.starts) dated.push(budget.starts)
    for (const line of budget.lines) if (line.spentBy && !authorityIn(handbook, line.spentBy)) add(about, [{ code: 'budget-spender-unknown', what: `${line.label}: ${line.spentBy}` }])
  }
  if (budgets.length > 2) for (const budget of budgets.slice(2)) add({ kind: 'policy', id: budget.policy }, [{ code: 'budgets-kept', what: budget.title }])
  // A committee's own rule on who approves what it spends: one for a committee there is, which answers with a role.
  const ruleFor = new Set<Id>()
  for (const policy of Object.values(handbook.policies)) {
    if (!policy.spendingOf) continue
    const about: Subject = { kind: 'policy', id: policy.id }
    if (!Object.hasOwn(handbook.committees, policy.spendingOf)) add(about, [{ code: 'spending-rule-unknown', what: policy.spendingOf }])
    if (ruleFor.has(policy.spendingOf)) add(about, [{ code: 'spending-rule-twice', what: policy.spendingOf }])
    ruleFor.add(policy.spendingOf)
    if (policy.kind !== 'choice') add(about, [{ code: 'spending-rule-kind' }])
  }
  for (const procedure of Object.values(handbook.procedures)) {
    if (procedure.carriesOut && !scheduleOf(handbook, procedure)) {
      add({ kind: 'procedure', id: procedure.id }, [{ code: 'carries-out-unknown', what: `${procedure.carriesOut.policy}, ${procedure.carriesOut.term}` }])
    }
  }

  // One a template writes is what the standard's facts are drawn from; one that says it fills a standard is held to them.
  for (const standard of STANDARDS) {
    const filling = Object.values(handbook.policies).filter((policy) => policy.standard === standard.name)
    for (const policy of filling.length === 1 ? filling : []) {
      const untold = untoldIn(standard, policy)
      if (untold.length > 0) add({ kind: 'policy', id: policy.id }, [{ code: 'standard-untold', what: untold.join(', ') }])
    }
  }

  for (const article of handbook.bylaws.articles) {
    const about: Subject = { kind: 'article', id: article.id }
    for (const section of article.sections) {
      if (!section.text && !section.policy) add(about, [{ code: 'section-empty', what: section.title }])
      if (policiesIn(section).some((policy) => !Object.hasOwn(handbook.policies, policy))) add(about, [{ code: 'section-unknown-policy', what: section.title }])
      if (section.also?.length && !section.text) add(about, [{ code: 'section-also-without-words', what: section.title }])
      passagesOf(about, `bylaws/${article.id}/${section.id}`, section)
    }
  }
  // What is worth a thought about what the repository has is thought about there: nobody here could do anything about it.
  return problems.filter(({ level, about }) => level === 'error' || handbook.repository?.changeable || !isRepositorys(handbook, about))
}

const KEPT_AS: Partial<Record<Subject['kind'], KeptThing['kind']>> = { policy: 'policies', procedure: 'procedures', chapter: 'chapters', article: 'articles', position: 'positions', committee: 'committees', affiliation: 'affiliations', affiliate: 'affiliates' }

const isRepositorys = (handbook: Handbook, about: Subject): boolean => {
  if (about.kind === 'organization') return inRepository(handbook, 'organization')
  if (about.kind === 'bylaws') return handbook.bylaws.articles.length > 0 && handbook.bylaws.articles.every(({ id }) => inRepository(handbook, { kind: 'articles', id }))
  const kind = KEPT_AS[about.kind]
  return kind !== undefined && 'id' in about && inRepository(handbook, { kind, id: about.id })
}
