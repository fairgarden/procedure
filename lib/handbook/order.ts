import type { Handbook, Policy } from './model.ts'

/**
 * The database keeps what the documents say, and not in which order they name
 * it: the facts of an example come back from it in one of its own. That says
 * nothing else, and compares as the same (see `digestOf`), until it is written
 * as files: then every file with an example in it would be another one, around
 * the few that somebody changed.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Named = Record<string, unknown>
const isNamed = (value: unknown): value is Named => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Which of a list something was, before: by its name, where it has one. */
const wasOf = (before: readonly unknown[], one: unknown, index: number): unknown =>
  isNamed(one) && 'id' in one ? before.find((other) => isNamed(other) && other.id === one.id) : before[index]

const inOrder = (before: unknown, next: unknown): unknown => {
  if (Array.isArray(next)) return Array.isArray(before) ? next.map((one, index) => inOrder(wasOf(before, one, index), one)) : next
  if (!isNamed(next) || !isNamed(before)) return next
  const names = [...Object.keys(before).filter((name) => Object.hasOwn(next, name)), ...Object.keys(next).filter((name) => !Object.hasOwn(before, name))]
  return Object.fromEntries(names.map((name) => [name, inOrder(before[name], next[name])]))
}

/** An example's facts, in the order that its policy asks for them. */
const asAsked = (policy: Policy): Policy => {
  if (!('facts' in policy) || !('examples' in policy)) return policy
  const examples = policy.examples.map((example) => {
    const asked = policy.facts.map(({ id }) => id).filter((id) => Object.hasOwn(example.facts, id))
    return { ...example, facts: Object.fromEntries([...new Set([...asked, ...Object.keys(example.facts)])].map((id) => [id, example.facts[id]])) }
  })
  return { ...policy, examples } as Policy
}

/** `next`, naming everything in the order `before` does; and what is new, as it would be written first. */
export const inOrderOf = (before: Handbook | undefined, next: Handbook): Handbook =>
  inOrder(before, { ...next, policies: Object.fromEntries(Object.entries(next.policies).map(([id, policy]) => [id, asAsked(policy)])) }) as Handbook
