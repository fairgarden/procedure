import { authorityIn } from './authority.ts'
import type { BudgetLineTerm } from './budget.ts'
import { canonical } from './files.ts'
import type { Handbook, Id, Policy, Term } from './model.ts'

/**
 * What of a budget changed, for who approves it: whoever adopted it, or the
 * committee whose own part of it is all that did. See `changes.ts`.
 */

const yearIn = (policy: Policy | undefined): unknown => policy?.terms?.find((term) => term.type === 'fiscal-year')?.value

/** Where a list of the budget's lines names one of them: "- {the-spring-fair}", a line to itself. */
const NAMES_A_LINE = /^[ \t]*[-*+][ \t]+\{([^{}]+)\}[ \t]*$/

/** A budget as it is without the lines a committee was given, and those lines, by the committee. */
const partedOf = (handbook: Pick<Handbook, 'organization' | 'positions' | 'committees'>, policy: Policy): { rest: unknown; given: Map<Id, BudgetLineTerm[]> } => {
  const given = new Map<Id, BudgetLineTerm[]>()
  for (const term of policy.terms ?? []) {
    if (term.type !== 'budget-line' || term.flow !== 'expense' || !term.spentBy) continue
    const committee = /^committee:(.+)$/.exec(authorityIn(handbook, term.spentBy) ?? '')?.[1]
    if (committee) given.set(committee, [...(given.get(committee) ?? []), term])
  }
  // By the line itself, and not what it is called: another could be called the same.
  const theirs = new Set<Term>([...given.values()].flat())
  const lines = new Set([...theirs].map(({ id }) => id))
  const { terms = [], ...said } = policy
  const text = 'text' in said ? said.text.split('\n').filter((line) => !lines.has(NAMES_A_LINE.exec(line)?.[1] ?? '')).join('\n') : undefined
  return { given, rest: { ...said, text, terms: terms.filter((term) => !theirs.has(term)) } }
}

/** Whether a committee was given a line of it to spend. */
export const linesGiven = (handbook: Pick<Handbook, 'organization' | 'positions' | 'committees'>, policy: Policy): boolean => partedOf(handbook, policy).given.size > 0

const comesTo = (lines: readonly BudgetLineTerm[] = []): number => lines.reduce((sum, { value }) => sum + Math.round(value * 100), 0)

/**
 * The committees whose own lines of a budget are all that changed in it: what
 * the members gave a committee to spend is its to lay out, as one line or
 * several, for as long as they come to no more than it was given. Undefined
 * where anything else changed as well, which is for whoever adopted the budget.
 */
export const committeesWithin = (before: Handbook, after: Handbook, id: Id): Id[] | undefined => {
  const [was, is] = [before, after].map(({ policies }) => (Object.hasOwn(policies, id) ? policies[id] : undefined))
  if (!was || !is || before.organization.currency !== after.organization.currency) return undefined
  const [old, now] = [partedOf(before, was), partedOf(after, is)]
  if (canonical(old.rest) !== canonical(now.rest)) return undefined
  const changed = [...new Set([...old.given.keys(), ...now.given.keys()])].filter((committee) => canonical(old.given.get(committee) ?? []) !== canonical(now.given.get(committee) ?? []))
  return changed.length > 0 && changed.every((committee) => comesTo(now.given.get(committee)) <= comesTo(old.given.get(committee))) ? changed.sort() : undefined
}

/** Who is to spend each line of a budget, as the documents have it. */
const spendersIn = (handbook: Handbook, policy: Policy): Map<Id, string | undefined> =>
  new Map((policy.terms ?? []).flatMap((term) => (term.type === 'budget-line' && term.spentBy ? [[term.id, authorityIn(handbook, term.spentBy)] as const] : [])))

/**
 * Whether a budget nobody touched comes to say something else all the same: a
 * line of it is somebody else's to spend, as where two committees change
 * names, or its amounts are in another currency. A line whose name is nobody's
 * any more is only that, until somebody takes the name.
 */
export const meansOtherwise = (before: Handbook, after: Handbook, id: Id): boolean => {
  const [was, is] = [before, after].map(({ policies }) => (Object.hasOwn(policies, id) ? policies[id] : undefined))
  if (!was || !is?.terms?.some(({ type }) => type === 'budget-line')) return false
  if (before.organization.currency !== after.organization.currency) return true
  const spent = spendersIn(before, was)
  return [...spendersIn(after, is)].some(([line, spender]) => spender !== undefined && spent.has(line) && spent.get(line) !== spender)
}

/** Whether what a policy said is changed, or taken out: not where a budget makes room for a later year's, and is itself as it was, or its time is over. */
export const goesBackOn = (before: Handbook, after: Handbook, id: Id): boolean => {
  const [was, is] = [before, after].map(({ policies }) => (Object.hasOwn(policies, id) ? policies[id] : undefined))
  if (!was) return false
  const year = yearIn(was)
  if (typeof year !== 'string' || yearIn(is) === year) return canonical(was) !== canonical(is ?? null)
  const kept = Object.values(after.policies).find((policy) => yearIn(policy) === year)
  if (kept) return canonical({ ...kept, id }) !== canonical(was)
  return !Object.values(after.policies).some((policy) => String(yearIn(policy) ?? '') > year)
}
