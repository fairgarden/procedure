import type { Deciding } from './bodies.ts'
import { factsIn } from './conditions.ts'
import { reasonFor, termInEnglish } from './english.ts'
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

/** A vote that nobody may have counted: with how many were there instead. */
export interface Announced extends Counted {
  present?: number | null
  /** The chair asked whether anybody objects, and nobody did. */
  consent?: boolean | null
}

/**
 * How a vote can have gone that nobody counted: by voice, or by a show of
 * hands, where the chair announced that it carried. All that is known of it is
 * how many were there, and that more were for it than against it. So it is
 * whatever each of these is: one for it and nobody else voting; everybody for
 * it; and as close as it can be. What holds for all three holds for anything
 * between them, and what does not is for a count to show.
 *
 * Where nobody objected, it is as if everybody who was there had voted for it,
 * and nobody else: so there have to be as many there as for any vote.
 */
export const couldBe = <V extends Announced>(vote: V): V[] => {
  const { present, consent } = vote
  if (present === undefined || present === null) return [vote]
  if (present === 0 || consent) return [{ ...vote, inFavor: present, against: 0, abstained: 0 }]
  const less = Math.floor((present - 1) / 2)
  return [
    { ...vote, inFavor: present, against: 0, abstained: 0 },
    { ...vote, inFavor: 1, against: 0, abstained: present - 1 },
    { ...vote, inFavor: less + 1, against: less, abstained: present - 2 * less - 1 },
  ]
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

export type Known = Record<Id, FactValue>

/** Undefined where it turns on something nobody said. */
export const holds = (condition: Condition, known: Known): boolean | undefined => {
  const tests = condition.tests.map((test) => {
    const one: Condition = { match: 'all', tests: [test] }
    return factsIn(one).every((id) => Object.hasOwn(known, id)) ? conditionHolds(one, known) : undefined
  })
  const settles = condition.match === 'any'
  if (tests.includes(settles)) return settles
  return tests.includes(undefined) ? undefined : !settles
}

/** What a rule asks that is not so, in its own words; and whether it asks something nobody said. */
export const unmetOf = ({ organization }: Pick<Handbook, 'organization'>, policy: PermissionPolicy, known: Known): { because: string[]; unsaid: boolean } => {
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
      const { because, unsaid } = unmetOf(handbook, by, knownTo(by, [...asking, policy.id]))
      if (because.length > 0) known[fact.id] = false
      else if (!unsaid) known[fact.id] = true
    }
    policy.facts.forEach(answer)
    return known
  }
  const answers = rules.map((policy) => ({ policy, ...unmetOf(handbook, policy, knownTo(policy)) }))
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

/** The same of a vote that nobody may have counted: `uncounted` where all it lacks is a count, since a rule asks for a share of the votes, or for so many of them. */
export const decidedOn = (handbook: Pick<Handbook, 'organization' | 'policies'>, vote: Announced, how: { again: boolean; told: boolean }): Decided & { uncounted: boolean } => {
  // Everybody for it first: what is in the way of that is in the way of it however it went.
  const [best, ...others] = couldBe(vote).map((counted) => decidedBy(handbook, counted, how))
  const uncounted = best.passed && others.some(({ passed }) => !passed)
  return { ...best, passed: best.passed && !uncounted, uncounted }
}

/** The standard that says how many of a board, or of an executive committee, are enough. */
const OF_THE_BOARD = 'meetings.fairgarden.org/policies/board-quorum'
/** The policies that say in words how many of a body have to be there, as the templates write them, each with that as a value called `quorum`. */
const SAYS_HOW_MANY = { committee: 'what-committees-decide', lead: 'acting-between-meetings' } as const

/** Whether too few of a board or a committee were there for it to decide anything, by what the documents say of that: why, in words. Nothing, where they say nothing of it. */
export const tooFewOf = (handbook: Pick<Handbook, 'organization' | 'policies'>, body: Exclude<Deciding, 'membership'>, vote: Announced): string[] => {
  const [{ inFavor, against, abstained, entitled }] = couldBe(vote)
  const there = inFavor + against + abstained
  const ofBoard = body.startsWith('committee:') ? undefined : standardsIn(handbook).get(OF_THE_BOARD)
  if (ofBoard?.kind === 'permission') return unmetOf(handbook, ofBoard, { present: there, 'entire-body': entitled }).because
  const id = SAYS_HOW_MANY[body.startsWith('committee:') ? 'committee' : 'lead']
  const said = Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined
  const enough = said?.terms?.find((term) => term.id === 'quorum')
  if (enough?.type !== 'share') return []
  const { numerator, denominator, atLeast } = enough.value
  const [is, asked] = [there * denominator, entitled * numerator]
  return (atLeast ? is >= asked : is > asked) ? [] : [`To decide anything, it takes ${termInEnglish(enough, { currency: handbook.organization.currency })} of the people on it being there.`]
}
