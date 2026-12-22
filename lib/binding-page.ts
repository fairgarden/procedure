import { factOfTerm, factsBound, isBinding, boundTitles, type BindingPolicy } from './handbook/bindings.ts'
import type { Fact, FactValue, Handbook } from './handbook/model.ts'

/** What the pages of a draft that bind somebody have to pick from. */

export interface Picked {
  value: string
  label: string
}

/** How deep a heading can be and still be offered: a document's parts, and not every clause under them. */
const DEEPEST = 3

/** What somebody can be bound to by its heading: with what there is by now, however deep that is. */
export const documentsToBind = (handbook: Handbook, already: readonly string[] = []): Picked[] =>
  [...boundTitles(handbook)].flatMap(([value, label]) => (value.split('/').length <= DEEPEST && !already.includes(value) ? [{ value, label }] : []))

/** Every policy by itself. */
export const policiesToBind = ({ policies }: Handbook, already: readonly string[] = []): Picked[] =>
  Object.values(policies)
    .flatMap((policy) => (isBinding(policy) || already.includes(`policies/${policy.id}`) ? [] : [{ value: `policies/${policy.id}`, label: policy.title || policy.id }]))
    .sort((one, other) => one.label.localeCompare(other.label, 'en'))

/** Whom a policy can bind: each affiliate, and everyone that is one kind of them, as `each` says it. */
export const whomToBind = ({ affiliations, affiliates }: Handbook, each: (name: string) => string): Picked[] => [
  ...Object.values(affiliates)
    .map(({ id, name }) => ({ value: `affiliate:${id}`, label: name || id }))
    .sort((one, other) => one.label.localeCompare(other.label, 'en')),
  ...Object.values(affiliations).map(({ id, name }) => ({ value: `affiliation:${id}`, label: each(name || id) })),
]

/** What of what those policies ask it settles, and what it leaves to be asked. */
export const settledIn = (handbook: Handbook, binding: BindingPolicy): { settled: { fact: Fact; value: FactValue }[]; open: { title: string; facts: Fact[] }[] } => {
  const values = new Map((binding.terms ?? []).map((term) => [term.id, factOfTerm(term)]))
  const asked = factsBound(handbook, binding)
  return {
    settled: asked.flatMap(({ facts }) => facts.flatMap((fact) => (values.get(fact.id) === undefined ? [] : [{ fact, value: values.get(fact.id)! }]))),
    open: asked.flatMap(({ policy, facts }) => {
      const left = facts.filter((fact) => values.get(fact.id) === undefined)
      return left.length > 0 ? [{ title: policy.title || policy.id, facts: left }] : []
    }),
  }
}
