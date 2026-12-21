import type { Handbook, Id, Inconsistency } from './model.ts'

/**
 * Where the documents disagree with themselves, or say too little for two
 * people to apply them alike. Documents a group had before it wrote them down
 * here often do: one section says an expense above $60 takes two officers,
 * another that it takes the Executive Committee. Whoever writes them down
 * keeps every word as it is, has the policies keep to one reading, and notes
 * the rest here, so that the group sees it and can settle it when it can.
 *
 * Settling one is changing the words, in a draft, so that they agree, and
 * then saying it is settled: which takes it off the list. When the draft is
 * adopted it is gone from what is in force too. Nothing here is binding.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Everything still to settle, in the order it was noted. */
export const inconsistenciesOf = ({ inconsistencies }: Pick<Handbook, 'inconsistencies'>): Inconsistency[] => inconsistencies ?? []

export const inconsistencyIn = (handbook: Pick<Handbook, 'inconsistencies'>, id: Id): Inconsistency | undefined =>
  inconsistenciesOf(handbook).find((inconsistency) => inconsistency.id === id)

/** Say it is settled: it comes off the list. */
export const settleInconsistency = (handbook: Handbook, id: Id): void => {
  const rest = inconsistenciesOf(handbook).filter((inconsistency) => inconsistency.id !== id)
  if (rest.length > 0) handbook.inconsistencies = rest
  else delete handbook.inconsistencies
}

/**
 * Not settled after all: back on the list as `before` has it, among the rest
 * in the order they had there. Nothing, where `before` has no such thing or it
 * is on the list already.
 */
export const reopenInconsistency = (handbook: Handbook, id: Id, before: Pick<Handbook, 'inconsistencies'>): void => {
  const found = inconsistencyIn(before, id)
  if (!found || inconsistencyIn(handbook, id)) return
  const order = inconsistenciesOf(before).map((inconsistency) => inconsistency.id)
  // Anything noted since is after whatever was there before.
  const place = (inconsistency: Inconsistency) => (order.includes(inconsistency.id) ? order.indexOf(inconsistency.id) : order.length)
  handbook.inconsistencies = [...inconsistenciesOf(handbook), found].sort((a, b) => place(a) - place(b))
}

/** What `base` had to settle, and these documents have settled: in its order. */
export const settledSince = (handbook: Pick<Handbook, 'inconsistencies'>, base: Pick<Handbook, 'inconsistencies'>): Inconsistency[] =>
  inconsistenciesOf(base).filter(({ id }) => !inconsistencyIn(handbook, id))

/** The policies it names that the documents have: one may have been taken out since. */
export const policiesNamed = (handbook: Pick<Handbook, 'policies'>, { policies }: Pick<Inconsistency, 'policies'>): Id[] =>
  policies.filter((id) => Object.hasOwn(handbook.policies, id))
