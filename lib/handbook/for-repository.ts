import { digestOf } from './files.ts'
import { mergeHandbooks } from './merge.ts'
import type { Handbook } from './model.ts'
import { calledIn, thingsIn, withoutRepository } from './repository.ts'
import { problemsIn } from './structure.ts'

/** Something adopted here that would have to be in the repository too: its key, `policies/plot-fees`, and what it is called. */
export interface Needed {
  key: string
  title: string
}

const RECORDS = ['policies', 'procedures', 'committees', 'positions', 'affiliations', 'affiliates', 'origins', 'inconsistencies', 'articles', 'chapters']
const idOf = (key: string) => key.slice(key.indexOf('/') + 1)

/** Every id some documents mention: a name alone, as `plot-fees`, or after what it is of, as `committee:garden`. Prose mentions none. */
const mentionedIn = (value: unknown, found = new Set<string>()): Set<string> => {
  const add = (text: string) => {
    if (!/\s/.test(text)) for (const id of text.split(/[:/]/)) found.add(id)
  }
  if (typeof value === 'string') add(value)
  else if (Array.isArray(value)) for (const one of value) mentionedIn(one, found)
  else if (value && typeof value === 'object')
    for (const [key, one] of Object.entries(value)) {
      add(key)
      mentionedIn(one, found)
    }
  return found
}

/** These documents without those things of theirs. */
const lacking = (handbook: Handbook, keys: ReadonlySet<string>): Handbook => {
  const record = <T>(kind: string, things: Record<string, T>) => Object.fromEntries(Object.entries(things).filter(([id]) => !keys.has(`${kind}/${id}`)))
  const list = <T extends { id: string }>(kind: string, things: readonly T[]) => things.filter(({ id }) => !keys.has(`${kind}/${id}`))
  return {
    ...handbook,
    policies: record('policies', handbook.policies),
    procedures: record('procedures', handbook.procedures),
    committees: record('committees', handbook.committees),
    positions: record('positions', handbook.positions),
    affiliations: record('affiliations', handbook.affiliations),
    affiliates: record('affiliates', handbook.affiliates),
    origins: record('origins', handbook.origins),
    bylaws: { ...handbook.bylaws, articles: list('articles', handbook.bylaws.articles) },
    pnp: { ...handbook.pnp, chapters: list('chapters', handbook.pnp.chapters) },
    ...(handbook.inconsistencies ? { inconsistencies: list('inconsistencies', handbook.inconsistencies) } : {}),
  }
}

/**
 * The documents a repository would have with a draft's changes in it: what it
 * has now, and whatever the draft adds, changes or takes out, all of it. What
 * was adopted here besides, and the draft leaves alone, stays here: anybody
 * may be able to read what is there, and nobody said they could read this.
 *
 * The repository's documents have to hold by themselves, though, and a rule in
 * them may go by one that was adopted here. Then that one goes with it, and is
 * in `needs`, and so does whatever that one goes by: as little as will do.
 * Somebody has to say so before any of it is sent (`pulls.ts`).
 */
export const forRepository = (documents: { /** What the draft started from. */ base: Handbook; mine: Handbook; /** What the repository has, alone. */ given: Handbook }): { handbook: Handbook; needs: Needed[] } => {
  const [base, mine, given] = [documents.base, documents.mine, documents.given].map(withoutRepository)
  const [started, now, there] = [base, mine, given].map(thingsIn)
  // Adopted here, and the draft does nothing about it.
  const ours = [...started].flatMap(([key, thing]) => (RECORDS.includes(key.slice(0, key.indexOf('/'))) && !there.has(key) && now.has(key) && digestOf(now.get(key)) === digestOf(thing) ? [key] : []))

  // What was adopted here is missing from the repository's: as if they had taken it out, which holds for what the draft did not touch.
  // What is to go as well is as if the draft had written it.
  const having = (keys: ReadonlySet<string>): Handbook => {
    const { handbook } = mergeHandbooks(lacking(base, keys), mine, given)
    const stays = (kind: string) => (id: string) => keys.has(`${kind}/${id}`) || !ours.includes(`${kind}/${id}`)
    // A chapter goes with what of it goes: the rest of it stays here.
    const chapters = handbook.pnp.chapters.map((chapter) => (keys.has(`chapters/${chapter.id}`) ? { ...chapter, policies: chapter.policies.filter(stays('policies')), procedures: chapter.procedures.filter(stays('procedures')) } : chapter))
    return { ...handbook, pnp: { ...handbook.pnp, chapters } }
  }
  const errors = (handbook: Handbook) => problemsIn(handbook).flatMap((problem) => (problem.level === 'error' ? [JSON.stringify(problem)] : []))
  const known = new Set([...errors(mine), ...errors(given)])
  const holds = (handbook: Handbook) => errors(handbook).every((error) => known.has(error))
  const needing = (keys: ReadonlySet<string>) => ({ handbook: having(keys), needs: [...keys].map((key) => ({ key, title: calledIn(key, now.get(key)) })) })

  const needed = new Set<string>()
  for (let handbook = having(needed); !holds(handbook); handbook = having(needed)) {
    const { answers: _answers, written: _written, ...said } = handbook
    const mentioned = mentionedIn(said)
    const placed = new Set([...handbook.bylaws.articles, ...handbook.pnp.chapters].flatMap((place) => [...mentionedIn(place)]))
    const homeless = [...Object.keys(handbook.policies), ...Object.keys(handbook.procedures)].filter((id) => !placed.has(id))
    const isHome = (key: string) => /^(articles|chapters)\//.test(key) && homeless.some((id) => mentionedIn(now.get(key)).has(id))
    const more = ours.filter((key) => !needed.has(key) && (mentioned.has(idOf(key)) || isHome(key)))
    if (more.length === 0) return needing(new Set(ours))
    for (const key of more) needed.add(key)
  }
  // Two things may have one name, and be mentioned by it: what it holds without is not needed.
  for (let before = -1; before !== needed.size; ) {
    before = needed.size
    for (const key of [...needed]) {
      needed.delete(key)
      if (!holds(having(needed))) needed.add(key)
    }
  }
  return needing(needed)
}
