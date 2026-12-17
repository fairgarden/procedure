import { BASICS, type Basic } from './basics.ts'
import { inTheirWords } from './bodies.ts'
import { pathOf } from './files.ts'
import { holderOf } from './inherit.ts'
import type { Handbook, Id, Policy, Procedure, Source } from './model.ts'
import { freshIn, readAnswers, saidFor, usualAnswers, type Question } from './questions.ts'
import { saidAs, STARTERS, type Starter } from './starters.ts'
import { digestOfThing, thingAt, type Kind } from './written.ts'

/**
 * What has been improved in the basics of the bylaws, and in the examples,
 * since a group wrote something from them: for the group to look over, and
 * take or leave. Nothing changes until they say.
 *
 * A basic or an example has been improved where, for the same answers, it
 * would write something else than it did. What it wrote is noted as it writes
 * (`written.ts`), so what the group changed by hand afterwards is theirs, and
 * never taken for an update. Where nothing was noted, as in documents written
 * before there was this, what it would write is set beside what is there, and
 * which of the two moved cannot be told.
 *
 * A question it asks now, that the group was never asked, is an update too.
 *
 * What a group chose not to have is kept apart from the documents, by `keyOf`
 * (see `kept.ts`), and is not offered again until there is something newer.
 */

/** One thing that would be written otherwise now. */
export interface Changed {
  /** What it is kept by, if the group chooses not to have it. */
  key: string
  path: string
  kind: Kind
  id: Id
  title: string
  now: Policy | Procedure
  next: Policy | Procedure
  /** Whether the group has changed it since it was written: `unknown` where that was never noted. */
  edited: 'no' | 'yes' | 'unknown'
}

/** What one basic or example would have the group look at again. */
export interface Update {
  by: Source
  title: string
  /** Where its questions are, under a draft: `checklist/meetings`, `starters/tools`. None for an example that asks nothing. */
  asked?: string
  /** Questions it asks now that the group never answered. */
  questions: Question[]
  things: Changed[]
}

type Template = { basic: Basic; said: string } | { starter: Starter; said: string | undefined }

const templateOf = (by: Source): Template | undefined => {
  const [kind, id] = by.split(':')
  if (kind === 'basic') {
    const basic = BASICS.find((candidate) => candidate.id === id)
    return basic && { basic, said: basic.id }
  }
  const starter = STARTERS.find((candidate) => candidate.id === id)
  return starter && { starter, said: starter.questions && starter.fill ? saidAs(starter) : undefined }
}

const questionsOf = (template: Template): readonly Question[] => ('basic' in template ? template.basic.questions : (template.starter.questions ?? []))

/** What it would write now, for what the group answered it, in the group's own words: the policies and procedures that are its to write. */
const writes = (handbook: Handbook, template: Template): { policies: Policy[]; procedures: Procedure[] } => {
  const said = template.said === undefined ? undefined : saidFor(handbook, template.said)
  const questions = questionsOf(template)
  const answers = said ? readAnswers(questions, (id) => said[id]) : usualAnswers(questions)
  if ('basic' in template) {
    const built = inTheirWords(handbook, structuredClone(template.basic.build(answers)))
    return { policies: built.policies, procedures: built.procedures ?? [] }
  }
  const { starter } = template
  const written = starter.fill ? starter.fill(answers, handbook) : starter
  // What another writes too, or the bylaws settle, is not this one's to write over: see `buildStarter`.
  const settled = new Set([...(starter.shares ?? []), ...(written.bylaws?.sections.flatMap(({ policy }) => policy ?? []) ?? [])])
  const { policies, procedures } = inTheirWords(handbook, structuredClone({ policies: written.policies, procedures: written.procedures }))
  return { policies: policies.filter(({ id }) => !settled.has(id)), procedures }
}

/** Every basic and example that wrote something here: as noted, or, where nothing was, those that were answered. */
const sourcesIn = (handbook: Handbook): Source[] => {
  const noted = Object.values(handbook.written ?? {}).map(({ by }) => by)
  const answered = [
    ...BASICS.filter(({ id }) => saidFor(handbook, id)).map(({ id }): Source => `basic:${id}`),
    ...STARTERS.filter((starter) => starter.questions && saidFor(handbook, saidAs(starter))).map(({ id }): Source => `starter:${id}`),
  ]
  return [...new Set([...noted, ...answered])]
}

/** What something offered is known by, if the group chooses not to have it: what it would be, or which question it is. */
export const keyOf = {
  thing: (path: string, next: Policy | Procedure) => `${path}@${digestOfThing(next)}`,
  question: (by: Source, id: Id) => `${by}?${id}`,
}

/** Everything there is to look at again, one basic or example at a time, but for what the group chose not to have. */
export const updatesIn = (handbook: Handbook, kept: ReadonlySet<string> = new Set()): Update[] => {
  const claimed = new Set<string>()
  const updates: Update[] = []
  for (const by of sourcesIn(handbook)) {
    const template = templateOf(by)
    if (!template) continue
    const written = writes(handbook, template)
    const things: Changed[] = []
    for (const [kind, next] of [...written.policies.map((thing) => ['policies', thing] as const), ...written.procedures.map((thing) => ['procedures', thing] as const)]) {
      const path = pathOf(kind, next.id)
      const now = thingAt(handbook, kind, next.id)
      const known = handbook.written?.[path]
      // Gone, a parent's, another's, or already somebody else's here.
      if (!now || holderOf(handbook, { kind, id: next.id }) || (known && known.by !== by) || (!known && claimed.has(path))) continue
      claimed.add(path)
      const [was, is, would] = [known?.digest, digestOfThing(now), digestOfThing(next)]
      const key = keyOf.thing(path, next)
      // Nothing new: as it is, as it was written, or what they chose not to have.
      if (would === is || would === was || kept.has(key)) continue
      things.push({ key, path, kind, id: next.id, title: next.title, now, next, edited: was === undefined ? 'unknown' : was === is ? 'no' : 'yes' })
    }
    const questions = template.said === undefined ? [] : freshIn(questionsOf(template), saidFor(handbook, template.said)).filter(({ id }) => !kept.has(keyOf.question(by, id)))
    if (things.length === 0 && questions.length === 0) continue
    const asked = 'basic' in template ? `checklist/${template.basic.id}` : template.said ? `starters/${template.starter.id}` : undefined
    const title = 'basic' in template ? template.basic.title : template.starter.title
    updates.push({ by, title, ...(asked ? { asked } : {}), questions, things })
  }
  return updates
}

/** How many there are to look at: each thing, and each set of new questions. */
export const countOf = (updates: readonly Update[]): number => updates.reduce((count, { things, questions }) => count + things.length + (questions.length > 0 ? 1 : 0), 0)

const find = (handbook: Handbook, path: string): { update: Update; changed: Changed } | undefined => {
  for (const update of updatesIn(handbook)) {
    const changed = update.things.find((thing) => thing.path === path)
    if (changed) return { update, changed }
  }
  return undefined
}

/** Changes `handbook`: the thing at `path` as it would be written now. False where there is no such update. */
export const takeUpdate = (handbook: Handbook, path: string): boolean => {
  const found = find(handbook, path)
  if (!found) return false
  const { update, changed } = found
  // Which item of the checklist it settles is the group's to say, and stays.
  const covers = changed.now.covers
  const taken = { ...changed.next, ...(covers ? { covers } : {}) }
  if (changed.kind === 'policies') handbook.policies[changed.id] = taken as Policy
  else handbook.procedures[changed.id] = taken as Procedure
  handbook.written = { ...handbook.written, [path]: { by: update.by, digest: digestOfThing(changed.next) } }
  return true
}

/**
 * What to keep, for the group to keep what it has: `keep <path>` for a thing,
 * `usual <source>` for the usual answers to a basic's or an example's new
 * questions, which are what it was written with. Only what is offered now: none
 * for anything else.
 */
export const keysToKeep = (updates: readonly Update[], [verb, what]: readonly string[]): string[] => {
  if (verb === 'keep') return updates.flatMap(({ things }) => things.filter(({ path }) => path === what).map(({ key }) => key))
  if (verb === 'usual') return updates.filter(({ by }) => by === what).flatMap(({ by, questions }) => questions.map(({ id }) => keyOf.question(by, id)))
  return []
}
