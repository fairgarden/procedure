import { policiesOf } from './authority.ts'
import { linksIn, needsFor } from './links.ts'
import { decides, type Fact, type Handbook, type Id, type Policy } from './model.ts'

/** A policy's questions, as they are put to somebody trying one out. */
export interface Asking {
  policy: Id
  title: string
  facts: { fact: Fact; required: boolean }[]
}

export interface Simulation {
  policy: Policy
  /** What it asks itself, and then what every policy it goes by does. */
  asking: Asking[]
  /** What each policy in it is called. */
  titles: Record<Id, string>
}

/** Everything there is to ask for one answer, whichever policies it takes. Undefined where there is no such policy. */
export const simulationOf = (handbook: Handbook, id: Id): Simulation | undefined => {
  const policies = policiesOf(handbook)
  if (!Object.hasOwn(policies, id)) return undefined
  const { needs, policies: run } = needsFor(linksIn(policies), id)
  const factOf = (policy: Policy, fact: Id) => (decides(policy) ? policy.facts.find((candidate) => candidate.id === fact) : undefined)
  const asking = [id, ...run.filter((other) => other !== id)].flatMap((policy): Asking[] => {
    const facts = needs.flatMap((need) => {
      const fact = need.policy === policy ? factOf(policies[policy], need.fact) : undefined
      return fact ? [{ fact, required: need.required }] : []
    })
    return facts.length > 0 ? [{ policy, title: policies[policy].title, facts }] : []
  })
  return { policy: policies[id], asking, titles: Object.fromEntries(run.map((policy) => [policy, policies[policy].title])) }
}
