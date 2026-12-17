import { holderOf } from './inherit.ts'
import type { Handbook } from './model.ts'

/**
 * The basics and the examples say "the executive committee". A group that
 * calls it something else, or has a board in its place, reads its own name
 * for it, in what they write and in what it had before it chose the name.
 */

const everywhere = <T>(value: T, change: (text: string) => string): T => {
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
  if (changing(names).size === 0) return
  const change = renaming(names)
  for (const kind of ['policies', 'procedures'] as const) {
    const things = handbook[kind] as Record<string, unknown>
    for (const id of Object.keys(things)) if (!holderOf(handbook, { kind, id })) things[id] = everywhere(things[id], change)
  }
  const { bylaws, pnp } = handbook
  bylaws.articles = bylaws.articles.map((article) => (holderOf(handbook, { kind: 'articles', id: article.id }) ? article : everywhere(article, change)))
  pnp.chapters = pnp.chapters.map((chapter) => (holderOf(handbook, { kind: 'chapters', id: chapter.id }) ? chapter : everywhere(chapter, change)))
  for (const kind of ['positions', 'committees'] as const) {
    const things = handbook[kind] as Record<string, unknown>
    for (const id of Object.keys(things)) things[id] = everywhere(things[id], change)
  }
}
