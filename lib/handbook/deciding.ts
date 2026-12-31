import { hasBoard, hasExecutive, type Deciding } from './bodies.ts'
import { factsIn } from './conditions.ts'
import { reasonFor, termInEnglish } from './english.ts'
import { conditionHolds } from './examples.ts'
import type { Condition, Fact, FactValue, Handbook, Id, PermissionPolicy, Policy } from './model.ts'
import { standardsIn } from './standards.ts'

/**
 * Whether a vote of the members decided something, by the group's own rules
 * for it: how many have to be there, and how many have to be for it. It is what
 * adopting anything the members adopt takes, but for the bylaws, which say
 * themselves what changing them does: see `besideTheNumbers`.
 *
 * The rules are read as they are written, and told what a count of the votes
 * says. A rule can ask more than that, such as whether somebody who left the
 * room was asked to: that is for whoever wrote the vote down to have seen, and
 * is said to be asked rather than held against it.
 *
 * Whoever holds the meeting asks the same of `policies/votes.rego`, which is
 * delivered with the documents. A test holds the two together.
 */

/** The standards that say how many are enough. */
const QUORUM = 'meetings.fairgarden.org/policies/quorum'
const DECIDING = 'meetings.fairgarden.org/policies/deciding'
/** What going back on something takes, where a group has that: see `library/order.ts`. */
const CHANGING = 'meetings.fairgarden.org/policies/changing-a-decision'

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

/** What a rule asks, in its own words: that is not so, and that turns on something nobody said. */
export interface Unmet {
  because: string[]
  unsaid: string[]
}

/** `turnsOn` is what that asks which nobody has said, with whatever else it reads. */
export const unmetOf = ({ organization }: Pick<Handbook, 'organization'>, policy: PermissionPolicy, known: Known): Unmet & { turnsOn: Id[] } => {
  const [because, unsaid, turnsOn]: [string[], string[], Id[]] = [[], [], []]
  for (const requirement of policy.requirements) {
    const { condition, unless } = requirement
    const [met, waived] = [holds(condition, known), unless ? holds(unless, known) : false]
    if (met || waived) continue
    const reason = reasonFor(requirement, policy, { currency: organization.currency })
    if (met === false && waived === false) because.push(reason)
    else {
      unsaid.push(reason)
      turnsOn.push(...[condition, ...(unless ? [unless] : [])].flatMap(factsIn))
    }
  }
  return { because, unsaid, turnsOn }
}

/** The rules a vote is held to: `again` where it goes back on something the members decided before. */
export const rulesForDeciding = (handbook: Pick<Handbook, 'policies'>, { again }: { again: boolean }): PermissionPolicy[] => {
  const standards = standardsIn(handbook)
  return [...new Set([standards.get(QUORUM), standards.get(DECIDING), again ? standards.get(CHANGING) : undefined])].flatMap((policy) => (policy?.kind === 'permission' ? [policy] : []))
}

/**
 * What a vote of the members on a change is about, by the names that
 * `enough-votes` is asked it by: the bylaws, which say themselves what changing
 * them takes; a decision as any other; and one that goes back on another,
 * where the group has a rule for that.
 */
export type Matter = 'bylaws' | 'decision' | 'again'

/** What such a vote is held to: `asked` where the members have to vote on it whatever it is, for more than the bylaws that it changes. */
export const heldTo = (handbook: Pick<Handbook, 'policies'>, { bylaws, asked, again }: { bylaws: boolean; asked: boolean; again: boolean }): Matter[] => {
  const rules = rulesForDeciding(handbook, { again })
  // One vote is of all that a change has. Where that is the bylaws too, and nothing else says what a vote takes, they have said it.
  const decision = bylaws ? asked && rules.length > 0 : true
  return [...(bylaws ? ['bylaws' as const] : []), ...(decision ? ['decision' as const] : []), ...(decision && again && standardsIn(handbook).has(CHANGING) ? ['again' as const] : [])]
}

/** What a count of the members' votes says, by the names that the rules have for it. */
const countOf = ({ inFavor, against, abstained, entitled }: Counted, told: boolean): Known => {
  const there = inFavor + against + abstained
  return {
    'votes-for': inFavor,
    'votes-against': against,
    'votes-cast': inFavor + against,
    'members-present': there,
    'members-taking-part': there,
    'voting-members': entitled,
    'members-told': told,
  }
}

/** Which of the group's other policies answers a yes or no that one asks. */
const answeredBy = (handbook: Pick<Handbook, 'policies'>, fact: Fact): PermissionPolicy | undefined => {
  if (fact.type !== 'yes-no') return undefined
  const by = fact.policy ? handbook.policies[fact.policy] : fact.id === 'quorum-present' ? standardsIn(handbook).get(QUORUM) : undefined
  return by?.kind === 'permission' ? by : undefined
}

/** What a rule asks that turns on when everyone who votes had what they vote on. */
const OF_NOTICE: ReadonlySet<Id> = new Set(['members-told', 'change-notice'])

/** Whether anything that these rules ask turns on that. */
export const turnOnNotice = (handbook: Pick<Handbook, 'policies'>, rules: readonly PermissionPolicy[]): boolean => {
  const asked = new Set<Id>()
  const asks = (policy: PermissionPolicy): boolean => {
    if (asked.has(policy.id)) return false
    asked.add(policy.id)
    return policy.facts.some((fact) => {
      const by = answeredBy(handbook, fact)
      return OF_NOTICE.has(fact.id) || (by !== undefined && asks(by))
    })
  }
  return rules.some(asks)
}

/** Everything a rule is told: with what one of the group's other policies answers from the same count, as whether there was a quorum. */
const knowing = (handbook: Pick<Handbook, 'organization' | 'policies'>, counted: Known) => {
  const knownTo = (policy: PermissionPolicy, asking: readonly Id[] = []): Known => {
    const known = { ...counted }
    const answer = (fact: Fact) => {
      const by = Object.hasOwn(known, fact.id) ? undefined : answeredBy(handbook, fact)
      if (!by || by === policy || asking.includes(by.id)) return
      const { because, unsaid } = unmetOf(handbook, by, knownTo(by, [...asking, policy.id]))
      if (because.length > 0) known[fact.id] = false
      else if (unsaid.length === 0) known[fact.id] = true
    }
    policy.facts.forEach(answer)
    return known
  }
  return knownTo
}

/** `told` is whether everyone who votes knew what was coming before the day of the meeting. */
export const decidedBy = (handbook: Pick<Handbook, 'organization' | 'policies'>, vote: Counted, { again, told }: { again: boolean; told: boolean }): Decided => {
  const { inFavor, against } = vote
  const rules = rulesForDeciding(handbook, { again })
  const knownTo = knowing(handbook, countOf(vote, told))
  const answers = rules.map((policy) => ({ policy, ...unmetOf(handbook, policy, knownTo(policy)) }))
  // Whatever a rule asks, nothing passes that more were against than for.
  const lost = inFavor <= against
  const because = [...new Set(answers.flatMap((answer) => answer.because))]
  return {
    rules: rules.map(({ id }) => id),
    because,
    lost: lost && because.length === 0,
    alsoAsk: answers.flatMap(({ policy, unsaid }) => (unsaid.length > 0 ? [policy.id] : [])),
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

/** How many votes make a quorum, by the name a rule asks for it. */
const AS_MANY = 'quorum-votes'

/**
 * The fewest that have to be there for a quorum, for a rule that asks for as
 * many votes; and one more than there are, where all of them would be too few.
 * Where so many are a quorum, more of them are one too. Not known, where that
 * turns on more than how many there are.
 */
const quorumOf = (handbook: Pick<Handbook, 'organization' | 'policies'>, counted: Known): number | undefined => {
  const rule = standardsIn(handbook).get(QUORUM)
  if (rule?.kind !== 'permission') return undefined
  const isOne = (there: number) => {
    const { because, unsaid } = unmetOf(handbook, rule, { ...counted, 'members-present': there })
    return because.length + unsaid.length === 0
  }
  const all = Number(counted['voting-members'])
  if (!isOne(all)) return isOne(1_000_000_000) ? all + 1 : undefined
  let [few, enough] = [0, all]
  while (enough - few > 1) {
    const between = Math.floor((few + enough) / 2)
    if (isOne(between)) enough = between
    else few = between
  }
  return enough
}

/**
 * What a rule on changing the bylaws makes of a vote, as `enough-votes` asks
 * it. `because` is what is in the way however it went, `ofTheVotes` how much
 * of that would not be if everybody there had been for it, and `uncounted`
 * that nothing is but the want of a count.
 */
export const heldToRule = (handbook: Pick<Handbook, 'organization' | 'policies'>, rule: PermissionPolicy, vote: Announced, { told, ...known }: { told: boolean } & Record<string, FactValue>): Unmet & { turnsOn: Id[]; ofTheVotes: string[]; uncounted: boolean } => {
  const asked = (counted: Counted) => {
    const count = { ...known, ...countOf(counted, told) }
    const quorum = rule.facts.some(({ id }) => id === AS_MANY) ? quorumOf(handbook, count) : undefined
    return unmetOf(handbook, rule, knowing(handbook, quorum === undefined ? count : { ...count, [AS_MANY]: quorum })(rule))
  }
  const [best, ...others] = couldBe(vote).map((counted) => ({ counted, ...asked(counted) }))
  const { inFavor, against, abstained, entitled } = best.counted
  const { because: anyway } = asked({ inFavor: inFavor + against + abstained, against: 0, abstained: 0, entitled })
  return {
    because: best.because,
    unsaid: [...new Set([best, ...others].flatMap(({ unsaid }) => unsaid))],
    turnsOn: [best, ...others].flatMap(({ turnsOn }) => turnsOn),
    ofTheVotes: best.because.filter((reason) => !anyway.includes(reason)),
    uncounted: best.because.length === 0 && others.some(({ because }) => because.length > 0),
  }
}

/** The standards that say how many of a board, or of an executive committee, are enough, and how many of a board's votes. */
const OF_THE_BOARD = 'meetings.fairgarden.org/policies/board-quorum'
const BOARD_DECIDING = 'meetings.fairgarden.org/policies/board-decisions'
/** How many of an executive committee have to be there, by the name its template has: where there is a board as well, it is of that committee, and of nobody else. */
const OF_THE_EXECUTIVE = 'a-quorum-of-the-executive'
/** The policies that say in words how many of a body have to be there, as the templates write them, each with that as a value called `quorum`. */
const SAYS_HOW_MANY = { committee: 'what-committees-decide', lead: 'acting-between-meetings' } as const

type NotTheMembers = Exclude<Deciding, 'membership'>

/** Whether there are both, and the documents have no quorum but the executive committee's: a board is not held to that. For whoever asks a program, which can't see whose it is. */
export const isTheExecutivesAlone = (handbook: Pick<Handbook, 'organization' | 'policies'>): boolean =>
  hasBoard(handbook.organization) && hasExecutive(handbook.organization) && standardsIn(handbook).get(OF_THE_BOARD)?.id === OF_THE_EXECUTIVE

/** What is in the way of a vote of a board or a committee, by what the documents say of that body and of no other: why, in words. Nothing, where they say nothing of it. And which of those rules ask something that no count says. */
const inTheWayOf = (handbook: Pick<Handbook, 'organization' | 'policies'>, body: NotTheMembers, { inFavor, against, abstained, entitled }: Counted): { because: string[]; alsoAsk: Id[] } => {
  const standards = standardsIn(handbook)
  const there = inFavor + against + abstained
  const counted: Known = { present: there, 'entire-body': entitled, 'votes-for': inFavor, 'votes-against': against, 'votes-cast': inFavor + against }

  const isCommittee = body.startsWith('committee:')
  const [withBoard, isBeside] = [hasBoard(handbook.organization), !isCommittee && body !== 'board' && hasBoard(handbook.organization) && hasExecutive(handbook.organization)]
  // Whoever acts between the members' meetings: the board where there is one, and else the executive committee, as which the officers meet.
  const leads = !isCommittee && (body === 'board') === withBoard
  const theirs = isBeside && Object.hasOwn(handbook.policies, OF_THE_EXECUTIVE) ? handbook.policies[OF_THE_EXECUTIVE] : undefined
  const quorum = leads && !isTheExecutivesAlone(handbook) ? standards.get(OF_THE_BOARD) : theirs
  const answers = [quorum, body === 'board' ? standards.get(BOARD_DECIDING) : undefined].flatMap((rule) => (rule?.kind === 'permission' ? [{ id: rule.id, ...unmetOf(handbook, rule, counted) }] : []))
  const because = answers.flatMap((answer) => answer.because)

  const id = isCommittee ? SAYS_HOW_MANY.committee : leads && !quorum ? SAYS_HOW_MANY.lead : undefined
  const enough = id !== undefined && Object.hasOwn(handbook.policies, id) ? handbook.policies[id].terms?.find((term) => term.id === 'quorum') : undefined
  if (enough?.type === 'share') {
    const { numerator, denominator, atLeast } = enough.value
    const [is, asked] = [there * denominator, entitled * numerator]
    if (!(atLeast ? is >= asked : is > asked)) because.unshift(`To decide anything, it takes ${termInEnglish(enough, { currency: handbook.organization.currency })} of the people on it being there.`)
  }
  return { because: [...new Set(because)], alsoAsk: answers.flatMap(({ id: rule, unsaid }) => (unsaid.length > 0 ? [rule] : [])) }
}

/** Whether too few of a board or a committee were there for it to decide anything: what is in the way though everybody there had been for it. */
export const tooFewOf = (handbook: Pick<Handbook, 'organization' | 'policies'>, body: NotTheMembers, vote: Announced): string[] => {
  const [counted] = couldBe(vote)
  const there = counted.inFavor + counted.against + counted.abstained
  return inTheWayOf(handbook, body, { ...counted, inFavor: there, against: 0, abstained: 0 }).because
}

/** Whether a vote of a board or a committee decided something, as `decidedOn` says it of the members. */
export const decidedByBody = (handbook: Pick<Handbook, 'organization' | 'policies'>, body: NotTheMembers, vote: Announced): Pick<Decided, 'because' | 'alsoAsk' | 'passed'> & { uncounted: boolean } => {
  const [best, ...others] = couldBe(vote).map((counted) => {
    const { because, alsoAsk } = inTheWayOf(handbook, body, counted)
    return { because, alsoAsk, passed: because.length === 0 && counted.inFavor > counted.against }
  })
  const uncounted = best.passed && others.some(({ passed }) => !passed)
  return { because: best.because, alsoAsk: best.alsoAsk, passed: best.passed && !uncounted, uncounted }
}
