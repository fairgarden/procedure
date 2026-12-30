import { agreeing, knobsIn, turn } from './adjust.ts'
import { askedFor, formFor, itemIn, questionsIn, type Form } from './checklist.ts'
import { readsAs } from './examples.ts'
import { canonical, differingIn, filesOf } from './files.ts'
import { BESIDE_THE_RULE, mergeHandbooks, settledTogether, withRuleOf, type Conflict, type Side } from './merge.ts'
import { decides, type DecidingPolicy, type Handbook, type Id, type Policy, type Said } from './model.ts'
import { saidFor } from './questions.ts'
import { answersOf, answeredWith, formAt } from './settings.ts'
import { STARTERS } from './starters.ts'

/**
 * A merge that knows what questions are. Two meetings raised what the
 * treasurer can approve, and one of them what the committee can: the two went
 * against each other in one answer, and in nothing else. By its parts alone,
 * that rule would be taken whole from one side, and what the committee can
 * approve would go back to what it was, which nobody decided. So it is written
 * again from its questions: each as whoever changed it answered it, and only
 * where both did, as the side that was chosen has it.
 *
 * So is a rule in which they didn’t go against each other. Put together by its
 * parts, two answers that each add a case would have the one that was adopted
 * last come first, and which comes first decides.
 *
 * And of a rule that nobody wrote from questions, or not any more, the numbers
 * are known by where they are. Two sides that each changed another number, and
 * nothing else in it, go against each other in no more than how much its
 * examples are of, and what they come to with the one or the other. With both,
 * that is something else again, and is found by reading the rule. So it is
 * where one side has answered a question, and somebody turned a number since.
 *
 * And what is noted beside a policy, what it was answered from and who wrote
 * it, is what these documents say, and not what one of the sides said.
 */

type Three = Readonly<Record<'base' | 'mine' | 'theirs', Handbook>>

const isLike = (one: unknown, other: unknown): boolean => canonical(one ?? null) === canonical(other ?? null)

/** A rule alone, without what the policy says about itself. */
const isSameRule = (one: Policy | undefined, other: Policy | undefined): boolean => one !== undefined && other !== undefined && isLike(withRuleOf(one, {}), withRuleOf(other, {}))

const policyIn = ({ policies }: Handbook, id: Id): Policy | undefined => (Object.hasOwn(policies, id) ? policies[id] : undefined)

/** Of what both can have changed: whose it is, or neither’s, where both changed it, each to something else, and nobody has said which to take. */
const whose = (was: unknown, ours: unknown, others: unknown, side: Side | undefined): Side | undefined => (isLike(ours, others) || isLike(was, others) ? 'mine' : isLike(was, ours) ? 'theirs' : side)

/** The rule of one policy, where both sides have what its questions wrote: from the answers of both. Without a `side`, only where no question was answered by both. */
const answeredBy = (merged: Handbook, { base, mine, theirs }: Three, id: Id, side: Side | undefined): Policy | undefined => {
  const at = askedFor(mine, 'policies', id)
  if (at === undefined || at !== askedFor(theirs, 'policies', id)) return undefined
  const said = [base, mine, theirs].map((documents) => {
    const form = formAt(documents, at)
    if (!form) return undefined
    const questions = questionsIn(documents, form)
    const answers = answersOf(questions)
    const written = policyIn(answeredWith(documents, form, questions, answers) ?? documents, id)
    return { form, questions, answers, written, isWritten: isSameRule(policyIn(documents, id), written) }
  })
  const [was, ours, others] = said
  if (!ours?.isWritten || !others?.isWritten || !isLike([...ours.answers.keys()].toSorted(), [...others.answers.keys()].toSorted())) return undefined
  const answers = new Map<Id, unknown>()
  for (const [question, answer] of ours.answers) {
    const other = others.answers.get(question)
    const its = whose(was?.answers.get(question), answer, other, side)
    if (!its) return undefined
    answers.set(question, its === 'mine' ? answer : other)
  }
  const again = answeredWith(merged, ours.form, ours.questions, answers)
  const written = again && policyIn(again, id)
  if (!written) return undefined
  // What it says about itself was written from the answers too, where nobody has put it otherwise.
  const policy = withRuleOf(written, policyIn(merged, id) ?? {})
  const partOf = (one: Policy | undefined, key: string): unknown => one && (one as unknown as Record<string, unknown>)[key]
  for (const key of BESIDE_THE_RULE) {
    if (!isLike(partOf(policyIn(mine, id), key), partOf(ours.written, key)) || !isLike(partOf(policyIn(theirs, id), key), partOf(others.written, key))) continue
    const part = partOf(written, key)
    if (part === undefined) delete policy[key]
    else policy[key] = part
  }
  return policy as unknown as Policy
}

const rulesIn = (policy: DecidingPolicy): readonly unknown[] => (policy.kind === 'permission' ? policy.requirements : policy.cases)
/** Each number in its rules, by where it is. */
const numbersIn = (policy: DecidingPolicy): Map<string, number> => new Map(rulesIn(policy).flatMap((_, index) => knobsIn(policy, index).map(({ at, value }): [string, number] => [at, value])))

/** An example that nobody wrote: it was found for a rule that had none to show what it does. */
const isFound = ({ id }: { id: Id }): boolean => /^shown(?:-\d+)?$/.test(id)

/** What its own examples are about, but for how much each is of: that goes with the numbers in the rule. */
const examplesOf = (policy: DecidingPolicy) =>
  policy.examples
    .filter((example) => !isFound(example))
    .map(({ expect: _expect, facts, ...example }) => ({ ...example, facts: Object.fromEntries(Object.entries(facts).map(([fact, value]) => [fact, typeof value === 'number' ? null : value])) }))

/** The rule of one policy, where neither side changed more in it than numbers: with those of both, and with its examples as whoever changed each has it. Without a `side`, only where no number was changed by both. */
const turnedBy = (merged: Handbook, sides: Three, id: Id, side: Side | undefined): Policy | undefined => {
  const [was, ours, others] = [sides.base, sides.mine, sides.theirs].map((documents) => policyIn(documents, id))
  if (!was || !ours || !others || !decides(was) || !decides(ours) || !decides(others)) return undefined
  const [before, mine, theirs] = [was, ours, others].map(numbersIn)
  const isTurned = (policy: DecidingPolicy, numbers: ReadonlyMap<string, number>) => isSameRule({ ...policy, examples: [] } as Policy, { ...turn(was, numbers), examples: [] } as Policy) && isLike(examplesOf(policy), examplesOf(was))
  if (!isTurned(ours, mine) || !isTurned(others, theirs)) return undefined
  const numbers = new Map<string, number>()
  for (const [at, number] of mine) {
    const its = whose(before.get(at), number, theirs.get(at), side)
    if (!its) return undefined
    numbers.set(at, its === 'mine' ? number : theirs.get(at)!)
  }
  // All of them one side's: so is the rule, with the examples that go with it.
  const whole = isLike([...numbers], [...theirs]) ? others : isLike([...numbers], [...mine]) ? ours : undefined
  if (whole) return withRuleOf(whole, policyIn(merged, id) ?? {}) as unknown as Policy
  const policy = turn(ours, numbers)
  for (const example of policy.examples.filter((each) => !isFound(each))) {
    const [before, now, other] = [was, ours, others].map(({ examples }) => examples.find(({ id }) => id === example.id)!.facts)
    if (whose(before, now, other, side) === 'theirs') example.facts = other
  }
  return withRuleOf(agreeing(policy, (facts) => readsAs(policy, facts), merged.organization.currency), policyIn(merged, id) ?? {}) as unknown as Policy
}

const ruleFrom = (...of: Parameters<typeof answeredBy>): Policy | undefined => answeredBy(...of) ?? turnedBy(...of)

/** As many ways to answer are tried: with more, all that was answered apart is one side's. */
const MOST_WAYS = 32

const formOf = (handbook: Handbook, id: Id): Form | undefined => {
  const forms = [itemIn(handbook, id)?.form, ...STARTERS.map(formFor)]
  return forms.find((form) => form?.saidAs === id)
}

/** An answer of several parts, as the rows of a budget, with what each side changed in it; and what both did as that `side` has it. */
const bothIn = (was: unknown, ours: unknown, others: unknown, side: Side): unknown => {
  const isMany = [was, ours, others].every((one) => typeof one === 'object' && one !== null)
  const keys = isMany ? [was, ours, others].map((one) => Object.keys(one as object)) : []
  if (!isMany || keys.some((its) => !isLike(its, keys[0]))) return whose(was, ours, others, side) === 'theirs' ? others : ours
  const parts = keys[0].map((key) => [key, bothIn(...([was, ours, others].map((one) => (one as Record<string, unknown>)[key]) as [unknown, unknown, unknown]), side)] as const)
  return Array.isArray(ours) ? parts.map(([, part]) => part) : Object.fromEntries(parts)
}

/** Every way to answer what they answered apart: as one of the two did, or with what each of them changed in it. What only one of them was asked is not answered on the other. */
const waysIn = (merged: Said, was: Said | undefined, mine: Said, theirs: Said): Said[] => {
  const apart = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter((question) => !isLike(mine[question], theirs[question]))
  const answersTo = apart.map((question) => {
    const [before, ours, others] = [was, mine, theirs].map((said) => said?.[question])
    const all = [ours, others, ...(['mine', 'theirs'] as const).map((side) => bothIn(before, ours, others, side))]
    return all.filter((answer, nth) => all.findIndex((other) => isLike(answer, other)) === nth)
  })
  if (answersTo.reduce((ways, { length }) => ways * length, 1) > MOST_WAYS) return [merged, mine, theirs]
  const ways = answersTo.reduce<unknown[][]>((all, answers) => all.flatMap((way) => answers.map((answer) => [...way, answer])), [[]])
  return [
    merged,
    ...ways.map((way) => {
      const said = { ...merged }
      apart.forEach((question, nth) => {
        if (way[nth] === undefined) delete said[question]
        else said[question] = way[nth] as Said[string]
      })
      return said
    }),
  ]
}

/**
 * Merged documents, with the answers and the notes of who wrote what as they
 * are for what these say. Where no answers of the two sides write it, both
 * stay as they were merged: the rule has been changed since it was written,
 * which is what a note that doesn’t fit it says. Without the note, it would
 * pass for one that was never written here, and *Updates* would offer to write
 * it over.
 */
export const answeredTogether = (merged: Handbook, { base, mine, theirs }: Three): Handbook => {
  let documents = merged
  for (const id of Object.keys(merged.answers ?? {})) {
    const [was, ours, others] = [base, mine, theirs].map((side) => saidFor(side, id))
    if (!ours || !others || isLike(ours, others) || isLike(was, ours) || isLike(was, others)) continue
    const form = formOf(documents, id)
    if (!form) continue
    const files = filesOf(documents)
    for (const said of waysIn(documents.answers![id], was, ours, others)) {
      const so = { ...documents, answers: { ...documents.answers, [id]: said } }
      const questions = questionsIn(so, form)
      const again = answeredWith(so, form, questions, answersOf(questions))
      if (!again || differingIn(files, filesOf(again)).length > 0) continue
      documents = { ...documents, answers: again.answers, written: again.written }
      break
    }
  }
  return documents
}

/** Whether both have changed the rule of a policy, each in its own way. */
const isApart = ({ base, mine, theirs }: Three, id: Id): boolean => {
  const [was, ours, others] = [base, mine, theirs].map((documents) => policyIn(documents, id))
  return ours !== undefined && others !== undefined && !isSameRule(ours, others) && !isSameRule(was, ours) && !isSameRule(was, others)
}

/**
 * Two versions that started from `base`, as `mergeHandbooks` has them, with
 * each rule that was written from questions as its answers together write it.
 * Where no question was answered by both, there is nothing to choose in it,
 * though their answers changed the same part of the rule.
 */
export const mergeAnswered = (base: Handbook, mine: Handbook, theirs: Handbook, settled?: Readonly<Record<string, Side>>): { handbook: Handbook; conflicts: Conflict[] } => {
  const { handbook, conflicts, rules } = mergeHandbooks(base, mine, theirs, settled)
  const sides = { base, mine, theirs }
  const [policies, agreed] = [{ ...handbook.policies }, new Set<string>()]
  for (const id of Object.keys(handbook.policies)) {
    if (!isApart(sides, id)) continue
    const [path, both] = [`policies/${id}.json`, ruleFrom(handbook, sides, id, undefined)]
    const rule = both ?? (Object.hasOwn(rules, path) ? ruleFrom(handbook, sides, id, rules[path]) : undefined)
    if (!rule) continue
    policies[id] = rule
    if (both) agreed.add(path)
  }
  return {
    handbook: answeredTogether({ ...handbook, policies }, sides),
    conflicts: conflicts.length === 0 ? conflicts : settledTogether(conflicts).flatMap(({ at, inRule, conflicts: together }) => (inRule && agreed.has(at) ? [] : together)),
  }
}
