import { changesBetween } from './changes.ts'
import type { Changed } from './correcting.ts'
import { differencesOf, isData, isListed } from './differences.ts'
import { fileIn, filesOf } from './files.ts'
import type { Handbook } from './model.ts'

/**
 * Whether the documents still say what a change made of them, by each thing
 * that it changed: a number, an answer, a paragraph. Whatever else is written
 * in the same policy since, a title, a note, or the paragraph after it, says
 * nothing against that. Nor does a period that was missing: words are the same
 * whatever is between them.
 */

/** All of it, a part of it, or nothing that it said any more. */
export type Still = 'all' | 'part' | 'none'

/** One thing, by its place: what stands there, or `GONE` where it was taken out. */
interface Expected {
  is: unknown
  /** How much it tells of what is left: what says something, before what that is called or where it is kept, and that before what was there in its place. */
  tells: 2 | 1 | 0
}

const GONE = Symbol('gone')

/** What something is called, what kind it is, and where it is kept. */
const ABOUT = new Set(['title', 'topic', 'kind', 'type', 'label', 'unit', 'policy', 'policies', 'procedures'])

/** The words alone: "No swimming." and "no swimming". A point within one, as in 2.5, is a part of it. */
const wordsIn = (text: string): string =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}{$]+|[^\p{L}\p{N}}%]+$/gu, ''))
    .filter(Boolean)
    .join(' ')

const PARAGRAPH = '¶'

/** What a file says, each thing by its place: whatever has an id by that, a test of a rule by what it is of, and a text by its paragraphs. */
const thingsIn = (value: unknown, at = '', found = new Map<string, unknown>()): Map<string, unknown> => {
  if (typeof value === 'string') {
    for (const paragraph of value.split(/\n\s*\n/)) found.set(`${at}${PARAGRAPH}${wordsIn(paragraph)}`, true)
  } else if (isListed(value)) {
    for (const one of value) thingsIn(one, `${at}/${one.id}`, found.set(`${at}/${one.id}`, true))
  } else if (Array.isArray(value)) {
    const names = value.map((one: unknown, index) => (isData(one) && typeof one.fact === 'string' ? `${one.fact} ${String(one.compare ?? '')}` : String(index)))
    const isAlone = (name: string) => names.indexOf(name) === names.lastIndexOf(name)
    value.forEach((one: unknown, index) => thingsIn(one, typeof one === 'string' ? at : `${at}/${isAlone(names[index]) ? names[index] : index}`, found))
  } else if (isData(value)) {
    for (const [key, inside] of Object.entries(value)) if (key !== 'id') thingsIn(inside, `${at}/${key}`, found)
  } else if (value !== undefined) found.set(at, value)
  return found
}

/** What an example of a rule comes to follows from the rule. */
const follows = (path: string, at: string): boolean => path.startsWith('policies/') && at.startsWith('/examples/')

const isAbout = (at: string): boolean => {
  const [place] = at.split(PARAGRAPH)
  return ABOUT.has(place.slice(place.lastIndexOf('/') + 1))
}

/** What a change made of one file, each thing by its place. */
const madeOf = (path: string, before: unknown, after: unknown): Map<string, Expected> => {
  const [had, has] = [before, after].map((content) => thingsIn(content))
  const isThere = (at: string) => !follows(path, at)
  const written = [...has].filter(([at, is]) => isThere(at) && (!had.has(at) || had.get(at) !== is))
  const gone = [...had.keys()].filter((at) => isThere(at) && !has.has(at))
  // One on a list is there for what is said in it.
  const isOnly = (at: string) => has.get(at) === true && !at.includes(PARAGRAPH) && [...has.keys()].some((other) => other.startsWith(`${at}/`))
  const saying = (at: string) => (isAbout(at) || isOnly(at) ? 1 : 2)
  const most = Math.max(0, ...written.map(([at]) => saying(at)))
  return new Map([
    ...written.map(([at, is]): [string, Expected] => [at, { is, tells: saying(at) }]),
    ...gone.map((at): [string, Expected] => {
      const tells = isAbout(at) ? 1 : 2
      return [at, { is: GONE, tells: tells > most ? tells : 0 }]
    }),
  ])
}

/** Whether it is there as it was made, or gone as it was taken out. */
const stands = (has: ReadonlyMap<string, unknown>, at: string, is: unknown): boolean => (is === GONE ? !has.has(at) : has.get(at) === is)

/** What was only put another way, or in another order, stands as long as nobody has changed the same again. */
const isAsPut = (before: unknown, after: unknown, now: unknown): boolean => {
  const since = new Set(differencesOf(after, now).map(({ at }) => at))
  return differencesOf(before, after).every(({ at }) => !since.has(at))
}

/**
 * How much of what these changes made of the documents they say. Of several,
 * as a decision and what minutes put right of it, the last has the last word
 * on each thing.
 */
export const stillSays = (changes: readonly Changed[], documents: Handbook): Still => {
  const now = filesOf(documents)
  const made = new Map<string, Map<string, Expected>>()
  let [holds, isAll] = [false, true]
  for (const { before, after } of changes) {
    const [was, is] = [filesOf(before), filesOf(after)]
    for (const { path } of changesBetween(before, after)) {
      const its = madeOf(path, was[path], is[path])
      made.set(path, new Map([...(made.get(path) ?? []), ...its]))
      if (its.size > 0) continue
      if (isAsPut(was[path], is[path], now[path])) holds = true
      else isAll = false
    }
  }
  const all = [...made].flatMap(([path, its]) => {
    const has = thingsIn(now[path])
    return [...its].map(([at, { is, tells }]) => ({ tells, holds: stands(has, at, is) }))
  })
  if (isAll && all.every((one) => one.holds)) return 'all'
  const most = Math.max(0, ...all.map(({ tells }) => tells))
  const telling = all.filter(({ tells }) => tells === most)
  return holds || telling.some((one) => one.holds) ? 'part' : 'none'
}

/** Whether one file says all that a change made of it. */
export const saysIn = (path: string, { before, after }: Changed, documents: Handbook): boolean => {
  const has = thingsIn(fileIn(documents, path))
  return [...madeOf(path, fileIn(before, path), fileIn(after, path))].every(([at, { is }]) => stands(has, at, is))
}

/** Where a text of a policy is, and not its rule or its numbers. */
const IN_WORDS = /^\/(?:text|notes|purpose)¶/

/**
 * Whether a policy has a value still that a change gave it, by whatever name
 * that goes now: by its rule and its numbers, and only where none of those say
 * it, by its words.
 */
export const stillHas = (policy: string, { before, after }: Changed, documents: Handbook): boolean => {
  const path = `policies/${policy}.json`
  const now = fileIn(documents, path)
  const made = [...madeOf(path, fileIn(before, path), fileIn(after, path))].filter(([, { tells }]) => tells === 2)
  const ruled = made.filter(([at]) => !IN_WORDS.test(at))
  const has = thingsIn(now)
  return now !== undefined && made.length > 0 && (ruled.length > 0 ? ruled : made).every(([at, { is }]) => stands(has, at, is))
}
