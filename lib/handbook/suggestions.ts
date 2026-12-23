import { isFixed } from './repository.ts'
import { idFrom, policiesIn, type Handbook, type Id } from './model.ts'
import { standardsIn } from './standards.ts'
import { problemsIn } from './structure.ts'

/** What the group is for stays where its members put it, whatever it is about. */
const STAYS = new Set(['procedure.fairgarden.org/policies/mission'])

/**
 * What would be easier to keep up to date somewhere else: a section of the
 * bylaws whose every rule is about running things rather than governing, or
 * holds a sum of money inflation alone will want changed. In the bylaws, each
 * change to it takes notice and a vote of the members; in the policies and
 * procedures, whoever adopts those can change it. A group sees each on its
 * home page, and moves it, in a draft, or puts it aside.
 *
 * Moving one moves its words as they are, never changed, with the policies
 * read from them: the section becomes a chapter of the P&P, its words the
 * chapter's own. It is still a change to the bylaws, so the members agree to
 * it as to any other.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface MoveSuggestion {
  /** What it is kept as, once put aside: `move:<article>/<section>`. */
  key: string
  article: Id
  section: Id
  /** Its heading as printed: the section's title, or else its article's. */
  title: string
  /** Its number in the bylaws: [article, section]. */
  number: [number, number]
  policies: Id[]
  /** Whether a sum of money in it is why, rather than what it is about. */
  amount: boolean
}

export const moveKey = (article: Id, section: Id): string => `move:${article}/${section}`

/** What is set in a section, as a position or a procedure set by its words: it would have to move too. */
const setIn = (handbook: Handbook, article: Id, section: Id): boolean => {
  const at = `bylaws/${article}/${section}`
  return [...Object.values(handbook.procedures), ...Object.values(handbook.positions), ...Object.values(handbook.committees), ...Object.values(handbook.affiliations)].some((thing) => 'setIn' in thing && (thing.setIn === at || thing.setIn?.startsWith(`${at}/`) === true))
}

/** Each section of the bylaws that would be easier to keep in the P&P, in the bylaws' order, but what was put aside. */
export const suggestionsIn = (handbook: Handbook, putAside: ReadonlySet<string> = new Set()): MoveSuggestion[] => {
  // What the checks advise keeping in the P&P: for what it is about, or for a sum of money in it.
  const advice = new Set(problemsIn(handbook).flatMap((problem) => (problem.code === 'belongs-in-pnp' && problem.about.kind === 'policy' ? [problem.about.id] : [])))
  for (const [name, policy] of standardsIn(handbook)) if (STAYS.has(name)) advice.delete(policy.id)
  return handbook.bylaws.articles.flatMap((article, a) =>
    article.from
      ? []
      : article.sections.flatMap((section, s): MoveSuggestion[] => {
          const policies = policiesIn(section)
          const key = moveKey(article.id, section.id)
          if (policies.length === 0 || putAside.has(key) || setIn(handbook, article.id, section.id)) return []
          if (!policies.every((id) => advice.has(id) && !isFixed(handbook, { kind: 'policies', id }))) return []
          return [{ key, article: article.id, section: section.id, title: section.title || article.title, number: [a + 1, s + 1], policies, amount: policies.some((id) => holdsSum(handbook, id)) }]
        })
  )
}

/** Whether a policy writes down a sum of money: the reason a rule about governing would still be better in the P&P. */
const holdsSum = (handbook: Handbook, id: Id): boolean => {
  const policy = handbook.policies[id]
  return policy !== undefined && policy.kind !== 'statement' && policy.facts.some(({ type }) => type === 'money')
}

/**
 * Move a section of the bylaws into the P&P, as a chapter of its own: its
 * heading, its words as they are and the policies read from them. An article
 * with nothing left in it goes too. Answers the chapter's id, or nothing where
 * there is no such section.
 */
export const moveToPnp = (handbook: Handbook, article: Id, section: Id): Id | undefined => {
  const from = handbook.bylaws.articles.find(({ id }) => id === article)
  const found = from?.sections.find(({ id }) => id === section)
  if (!from || !found) return undefined
  const title = found.title || from.title
  const id = idFrom(title, handbook.pnp.chapters.map((chapter) => chapter.id), 'from-the-bylaws')
  // Its words become the chapter's own, read as they were; with none, its policies' own words are printed in full there.
  handbook.pnp.chapters.push(
    found.text
      ? { id, title, intro: found.text, ...(found.policy ? { policy: found.policy } : {}), ...(found.also ? { also: found.also } : {}), ...(found.passages ? { passages: found.passages } : {}), procedures: [], policies: [] }
      : { id, title, procedures: [], policies: policiesIn(found) }
  )
  from.sections = from.sections.filter(({ id: other }) => other !== section)
  if (from.sections.length === 0) handbook.bylaws.articles = handbook.bylaws.articles.filter(({ id: other }) => other !== article)
  return id
}
