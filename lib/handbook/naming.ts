import { pathOf } from './files.ts'
import { isFixed } from './repository.ts'
import type { Handbook } from './model.ts'
import { digestOfThing } from './written.ts'

/**
 * The basics and the examples say "the executive committee". A group that
 * calls it something else, or has a board in its place, reads its own name
 * for it, in what they write and in what it had before it chose the name.
 */

export const everywhere = <T>(value: T, change: (text: string) => string): T => {
  if (typeof value === 'string') return change(value) as T
  if (Array.isArray(value)) return value.map((item) => everywhere(item, change)) as T
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, everywhere(item, change)])) as T
}

/** What each body was called, and what it is now. */
export type Names = ReadonlyMap<string, string>

const renaming = (names: Names) => {
  const was = [...names.keys()].map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length)
  const written = new RegExp(`\\b([Tt])he (${was.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
  // In one pass: a name that one body gives up and another takes is changed once.
  return (text: string) => text.replace(written, (_, the: string, name: string) => `${the}he ${names.get(name)}`)
}

const changing = (names: Names): Names => new Map([...names].filter(([from, to]) => from !== to))

/** Something about to be written, or asked, with the bodies in it called as they are here. Ids never have a space, so they stay as they are. */
export const saying = <T>(written: T, names: Names): T => (changing(names).size === 0 ? written : everywhere(written, renaming(names)))

/** The same, for everything that is the group's own to change. */
export const rename = (handbook: Handbook, names: Names): void => {
  if (changing(names).size > 0) reword(handbook, renaming(names))
}

/** Everything that is the group's own to change, in other words. */
export const reword = (handbook: Handbook, change: (text: string) => string): void => {
  for (const kind of ['policies', 'procedures'] as const) {
    const things = handbook[kind]
    for (const id of Object.keys(things)) {
      if (isFixed(handbook, { kind, id })) continue
      // What a basic or an example wrote, it would write in the new name too: so it is still as it wrote it.
      const path = pathOf(kind, id)
      const known = handbook.written?.[path]
      const asWritten = known !== undefined && known.digest === digestOfThing(things[id])
      things[id] = everywhere(things[id], change)
      if (asWritten) handbook.written = { ...handbook.written, [path]: { ...known, digest: digestOfThing(things[id]) } }
    }
  }
  const { bylaws, pnp } = handbook
  bylaws.articles = bylaws.articles.map((article) => (isFixed(handbook, { kind: 'articles', id: article.id }) ? article : everywhere(article, change)))
  pnp.chapters = pnp.chapters.map((chapter) => (isFixed(handbook, { kind: 'chapters', id: chapter.id }) ? chapter : everywhere(chapter, change)))
  for (const kind of ['positions', 'committees'] as const) {
    const things = handbook[kind] as Record<string, unknown>
    for (const id of Object.keys(things)) if (!isFixed(handbook, { kind, id })) things[id] = everywhere(things[id], change)
  }
}
