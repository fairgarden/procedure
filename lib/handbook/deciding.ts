import { factsIn } from './conditions.ts'
import { reasonFor } from './english.ts'
import { conditionHolds } from './examples.ts'
import type { Condition, Fact, FactValue, Handbook, Id, PermissionPolicy } from './model.ts'
import { standardsIn } from './standards.ts'

/**
 * Whether a vote of the members decided something, by the group's own rules
 * for it: how many have to be there, and how many have to be for it. It is what
 * adopting anything the members adopt takes, but for the bylaws, which say
 * themselves what changing them does (`bylaws.changes`).
 *
 * The rules are read as they are written, and told what a count of the votes
 * says. A rule can ask more than that, such as whether somebody who left the
 * room was asked to: that is for whoever wrote the vote down to have seen, and
 * is said to be asked rather than held against it.
 */

/** The standards that say how many are enough. */
const QUORUM = 'meetings.fairgarden.org/policies/quorum'
const DECIDING = 'meetings.fairgarden.org/policies/deciding'
/** What going back on something takes, where a group has that: see `library/order.ts`. */
const CHANGING = 'changing-a-decision'

export interface Counted {
  inFavor: number
  against: number
  abstained: number
  entitled: number
}

export interface Decided {
  /** The rules it was held to, in the order they are asked: none, where the documents have none. */
  rules: Id[]
  /** What stands in the way, in the words of those rules. */
  because: string[]
  /** There were not more votes for it than against it, where no rule says how many it takes. */
  lost: boolean
  /** The rules that ask something the count does not say. */
  alsoAsk: Id[]
  passed: boolean
}

type Known = Record<Id, FactValue>

/** Undefined where it turns on something nobody said. */
const holds = (condition: Condition, known: Known): boolean | undefined => {
  const tests = condition.tests.map((test) => {
    const one: Condition = { match: 'all', tests: [test] }
    return factsIn(one).every((id) => Object.hasOwn(known, id)) ? conditionHolds(one, known) : undefined
  })
  const settles = condition.match === 'any'
  if (tests.includes(settles)) return settles
  return tests.includes(undefined) ? undefined : !settles
}

const read = ({ organization }: Pick<Handbook, 'organization'>, policy: PermissionPolicy, known: Known): { because: string[]; unsaid: boolean } => {
  const because: string[] = []
  let unsaid = false
  for (const requirement of policy.requirements) {
    const { condition, unless } = requirement
    const [met, waived] = [holds(condition, known), unless ? holds(unless, known) : false]
    if (met || waived) continue
    if (met === false && waived === false) because.push(reasonFor(requirement, policy, { currency: organization.currency }))
    else unsaid = true
  }
  return { because, unsaid }
}

/** The rules a vote is held to: `again` where it goes back on something the members decided before. */
export const rulesForDeciding = (handbook: Pick<Handbook, 'policies'>, { again }: { again: boolean }): PermissionPolicy[] => {
  const standards = standardsIn(handbook)
  const changing = again && Object.hasOwn(handbook.policies, CHANGING) ? handbook.policies[CHANGING] : undefined
  return [...new Set([standards.get(QUORUM), standards.get(DECIDING), changing])].flatMap((policy) => (policy?.kind === 'permission' ? [policy] : []))
}

/** `told` is whether everyone who votes knew what was coming before the day of the meeting. */
export const decidedBy = (handbook: Pick<Handbook, 'organization' | 'policies'>, { inFavor, against, abstained, entitled }: Counted, { again, told }: { again: boolean; told: boolean }): Decided => {
  const rules = rulesForDeciding(handbook, { again })
  const there = inFavor + against + abstained
  const counted: Known = {
    'votes-for': inFavor,
    'votes-against': against,
    'votes-cast': inFavor + against,
    'members-present': there,
    'members-taking-part': there,
    'voting-members': entitled,
    'members-told': told,
  }
  /** With what one of the group's other policies answers from the same count: whether there was a quorum. */
  const knownTo = (policy: PermissionPolicy, asking: readonly Id[] = []): Known => {
    const known = { ...counted }
    const answer = (fact: Fact) => {
      if (fact.type !== 'yes-no' || Object.hasOwn(known, fact.id)) return
      const by = fact.policy ? handbook.policies[fact.policy] : fact.id === 'quorum-present' ? standardsIn(handbook).get(QUORUM) : undefined
      if (by?.kind !== 'permission' || by === policy || asking.includes(by.id)) return
      const { because, unsaid } = read(handbook, by, knownTo(by, [...asking, policy.id]))
      if (because.length > 0) known[fact.id] = false
      else if (!unsaid) known[fact.id] = true
    }
    policy.facts.forEach(answer)
    return known
  }
  const answers = rules.map((policy) => ({ policy, ...read(handbook, policy, knownTo(policy)) }))
  // Whatever a rule asks, nothing passes that more were against than for.
  const lost = inFavor <= against
  const because = [...new Set(answers.flatMap((answer) => answer.because))]
  return {
    rules: rules.map(({ id }) => id),
    because,
    lost: lost && because.length === 0,
    alsoAsk: answers.flatMap(({ policy, unsaid }) => (unsaid ? [policy.id] : [])),
    passed: !lost && because.length === 0,
  }
}
