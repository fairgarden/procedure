import { authorityIn } from './authority.ts'
import { budgetsOf } from './budget.ts'
import { decidingName, type Deciding } from './bodies.ts'
import { holds, unmetOf, type Known } from './deciding.ts'
import { moneyInEnglish } from './english.ts'
import type { Authority, ChoiceAnswer, ChoicePolicy, Handbook, Id } from './model.ts'
import { disagreementsIn } from './overlaps.ts'
import { standardsIn } from './standards.ts'

/**
 * Whether what a meeting decided goes against a document that is in force:
 * more spent than the rule on spending leaves to whoever decided, an event
 * sooner than the rule on events lets anybody hold one, or a number that has
 * two policies say different things. It is not put into force before that is
 * settled: by changing the one or the other, or by whoever the rule says
 * deciding it.
 *
 * A meeting says little of what a rule asks: whether a cost is in the budget,
 * or who is in charge on the day. So a decision goes against a rule only where
 * nothing that could be said would have the rule allow it. What is in a
 * motion's own words no program can tell: that is for somebody to read.
 */

export interface Against {
  /** What it goes against. */
  policy: Id
  title: string
  /** How, in a sentence. */
  says: string
}

/** A decision, as far as this has to know it. */
export interface DecidedOn {
  body: Deciding
  heldOn: string
  /** The policy a setting is in, where that is what was changed. */
  setting?: Id
  /** What is bought, taken on or held: what it can cost, and its day. */
  event?: true
  budget?: number
  day?: string
}

const SPENDING = 'finances.fairgarden.org/policies/spending-approval'
const EVENTS = 'events.fairgarden.org/policies/event-approval'

/** Who decides over whom: whoever comes first can decide what those after it can. */
const RANK: readonly string[] = ['membership', 'board', 'executive']

/**
 * Whether a rule that leaves something to `theirs` takes it from `body`. An
 * officer it is left to still has their part to do, whoever decided it.
 */
const takesFrom = (theirs: Authority | undefined, body: Deciding): boolean => {
  if (theirs === undefined || theirs === body) return false
  const [above, here] = [RANK.indexOf(theirs), RANK.indexOf(body)]
  if (above === -1) return theirs.startsWith('committee:') && body.startsWith('committee:')
  return here === -1 || above < here
}

/** Every answer a policy can give, by what is known: only the one, where that settles it. */
const possible = ({ cases, otherwise }: ChoicePolicy, known: Known): Id[] => {
  const found: Id[] = []
  for (const { condition, outcome } of cases) {
    const met = holds(condition, known)
    if (met === false) continue
    found.push(outcome)
    if (met) return found
  }
  return [...new Set(otherwise === undefined ? found : [...found, otherwise])]
}

/** Whether a line of the budget is that body's to spend, and has as much in it. */
const isTheirsToSpend = (handbook: Handbook, body: Deciding, cost: number): boolean =>
  budgetsOf(handbook).some(({ lines }) => lines.some(({ flow, amount, spentBy }) => flow === 'expense' && amount >= cost && spentBy !== undefined && authorityIn(handbook, spentBy) === body))

const spending = (handbook: Handbook, { body, budget }: DecidedOn): Against[] => {
  const found = standardsIn(handbook).get(SPENDING)
  const policy = found && handbook.policies[found.id]
  if (budget === undefined || policy?.kind !== 'choice' || isTheirsToSpend(handbook, body, budget)) return []
  const outcomes = possible(policy, { 'expense-cost': budget }).map((id) => policy.outcomes.find((outcome) => outcome.id === id))
  if (outcomes.length === 0 || !outcomes.every((outcome) => outcome && takesFrom(outcome.authority ?? authorityIn(handbook, outcome.label), body))) return []
  const who = outcomes.map((outcome) => outcome!.label).join(', or by ')
  return [{ policy: policy.id, title: policy.title, says: `It costs ${moneyInEnglish(budget, handbook.organization.currency)}, which is approved by ${who}, and it was decided by ${decidingName(handbook, body)}.` }]
}

const daysBetween = (from: string, to: string): number => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))

const holding = (handbook: Handbook, { body, heldOn, event, day }: DecidedOn): Against[] => {
  const found = standardsIn(handbook).get(EVENTS)
  const policy = found && handbook.policies[found.id]
  if (!event || policy?.kind !== 'permission') return []
  const { because } = unmetOf(handbook, policy, { ...(day === undefined ? {} : { 'days-until-event': daysBetween(heldOn, day) }), ...(body === 'membership' ? { 'discussed-at-meeting': true } : {}) })
  return because.length > 0 ? [{ policy: policy.id, title: policy.title, says: because.join(' ') }] : []
}

/** A choice asked as it is written, for `disagreementsIn`: nothing is compiled for it, and what it takes from another policy is not known. */
const asWritten = ({ policies }: Handbook) => ({
  evaluate: (id: Id, facts: Record<string, unknown>): ChoiceAnswer => {
    const policy = policies[id]
    const [only, ...others] = policy?.kind === 'choice' ? possible(policy, facts as Known) : []
    const answer = policy?.kind === 'choice' && others.length === 0 ? policy.outcomes.find((outcome) => outcome.id === only) : undefined
    if (!answer) throw new Error(`What ${id} answers turns on something else`)
    return { kind: 'choice', outcome: answer.id, label: answer.label, missing: [], ...(answer.authority ? { authority: answer.authority } : {}) }
  },
})

/** Where two policies name somebody different since a setting was changed, which did not before. */
const disagreeing = (before: Handbook, after: Handbook, { setting }: DecidedOn): Against[] => {
  if (setting === undefined) return []
  const at = ({ policy, other, example }: ReturnType<typeof disagreementsIn>[number]) => `${policy} ${other} ${example.id}`
  const had = new Set(disagreementsIn(before, asWritten(before)).map(at))
  const found = disagreementsIn(after, asWritten(after)).filter((each) => !had.has(at(each)) && (each.policy === setting || each.other === setting))
  // One of a pair is enough to say that they disagree.
  return [...new Map(found.map((each) => [`${each.policy} ${each.other}`, each])).values()].map(({ policy, example, says, other, otherSays }) => {
    const against = policy === setting ? other : policy
    return { policy: against, title: after.policies[against].title, says: `“${example.title}” is for ${says} by “${after.policies[policy].title}”, and for ${otherSays} by “${after.policies[other].title}”.` }
  })
}

/**
 * What a decision goes against, in the documents as they would be with it in
 * force: what the same draft changes besides can have settled it. Nothing,
 * where it goes against none.
 */
export const goesAgainst = (before: Handbook, after: Handbook, decision: DecidedOn): Against[] => [...spending(after, decision), ...holding(after, decision), ...disagreeing(before, after, decision)]
