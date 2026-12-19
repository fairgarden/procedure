import { conditionsOf, factsIn } from './conditions.ts'
import type { Answer, FactValue, Id, Policy } from './model.ts'

/**
 * Policies that go by one another. Who may vote turns on who is in good
 * standing, which is a policy too; and a fact can say so. Each is still
 * compiled and asked by itself, and none calls another: the link is something
 * a program reads, here or in the bundle's own annotations, to know what else
 * to ask and in which order. This is what does that: somebody who wants one
 * answer is asked for what every policy behind it has to know, all at once.
 */

export interface Link {
  kind: Policy['kind']
  /** The facts it asks for. */
  facts: readonly Id[]
  /** Of those, the ones that another policy answers, and which. */
  answeredBy: Readonly<Record<Id, Id>>
}
export type Links = ReadonlyMap<Id, Link>

export const linksIn = (policies: Readonly<Record<Id, Policy>>): Links =>
  new Map(
    Object.values(policies).map((policy): [Id, Link] => {
      if (policy.kind === 'statement') return [policy.id, { kind: policy.kind, facts: [], answeredBy: {} }]
      const used = new Set(conditionsOf(policy).flatMap(factsIn))
      const facts = policy.facts.filter(({ id }) => used.has(id))
      return [
        policy.id,
        {
          kind: policy.kind,
          facts: facts.map(({ id }) => id),
          answeredBy: Object.fromEntries(facts.flatMap((fact) => (fact.type === 'yes-no' && fact.policy ? [[fact.id, fact.policy]] : []))),
        },
      ]
    })
  )

/** What has to be known, and the policy that asks. */
export interface Need {
  fact: Id
  policy: Id
  /**
   * There is no answer without it. Not so for what only tells somebody more:
   * whether a purchase was approved is theirs to say, and who approves one of
   * that size is there to say it by.
   */
  required: boolean
}

/** The policy a fact is answered by, where there is one to ask that is not already being asked. */
const behind = (links: Links, link: Link, fact: Id, path: readonly Id[]): Id | undefined => {
  const policy = Object.hasOwn(link.answeredBy, fact) ? link.answeredBy[fact] : undefined
  return policy !== undefined && links.has(policy) && !path.includes(policy) ? policy : undefined
}

/** A yes or no is a permission's to give. What anything else says is for a person to go by. */
const decidesIt = (links: Links, policy: Id) => links.get(policy)!.kind === 'permission'

/** Everything that has to be known for one answer, and every policy it takes, the ones that others go by first. */
export const needsFor = (links: Links, id: Id): { needs: Need[]; policies: Id[] } => {
  const needs = new Map<Id, Need>()
  const policies: Id[] = []
  const visit = (policy: Id, path: readonly Id[], required: boolean) => {
    const link = links.get(policy)
    if (!link) return
    for (const fact of link.facts) {
      const other = behind(links, link, fact, [...path, policy])
      if (other) visit(other, [...path, policy], required && decidesIt(links, other))
      if (other && decidesIt(links, other)) continue
      const known = needs.get(fact)
      if (!known) needs.set(fact, { fact, policy, required })
      else if (required && !known.required) needs.set(fact, { ...known, required })
    }
    if (!policies.includes(policy)) policies.push(policy)
  }
  visit(id, [], true)
  return { needs: [...needs.values()], policies }
}

/** An answer, and what each policy it went by said on the way. */
export interface Reached {
  answer: Answer
  behind: { policy: Id; answer: Answer }[]
}

/**
 * Ask one policy, and first whatever it goes by. Something that is already
 * known can be told as it is: a service that keeps who is in good standing has
 * no reason to say how. What nobody said is in `missing`, as what would have
 * to be known rather than as what it decides.
 */
export const reach = (links: Links, id: Id, facts: Readonly<Record<string, unknown>>, ask: (policy: Id, facts: Record<string, unknown>) => Answer): Reached => {
  const asked = new Map<Id, Answer>()
  const visit = (policy: Id, path: readonly Id[]): Answer => {
    const before = asked.get(policy)
    if (before) return before
    const link = links.get(policy)
    const told: Record<string, unknown> = { ...facts }
    const instead = new Map<Id, Id[]>()
    for (const fact of link?.facts ?? []) {
      const other = behind(links, link!, fact, [...path, policy])
      if (!other || (decidesIt(links, other) && Object.hasOwn(facts, fact))) continue
      const answer = visit(other, [...path, policy])
      if (answer.kind !== 'permission') continue
      if (answer.missing.length === 0) told[fact] = answer.allow satisfies FactValue
      else instead.set(fact, answer.missing)
    }
    const answer = ask(policy, told)
    const missing = [...new Set(answer.missing.flatMap((fact) => instead.get(fact) ?? [fact]))]
    const full = { ...answer, missing } as Answer
    asked.set(policy, full)
    return full
  }
  const answer = visit(id, [])
  return {
    answer,
    // One that could not say, and that nothing hung on, is no part of the answer.
    behind: [...asked].flatMap(([policy, said]) => (policy !== id && (said.missing.length === 0 || decidesIt(links, policy)) ? [{ policy, answer: said }] : [])),
  }
}
