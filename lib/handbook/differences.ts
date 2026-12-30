import { canonical, fileIn, withFile } from './files.ts'
import type { Handbook } from './model.ts'

/**
 * Each thing that differs between two sets of data, one by one: a number, a
 * word, an item more on a list. The words of a document are for people, and
 * can read the same where the data does not; these are what says so.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */
export interface Difference {
  /** Where it is, by its name in the data, and by the id of anything that has one: `/articles/plots/title`. */
  at: string
  was: unknown
  is: unknown
  /** The first, with this alone as the second has it. */
  forth: unknown
  /** The second, with this alone as the first has it. */
  back: unknown
}

export type Data = Readonly<Record<string, unknown>>
type Named = Data & { id: string }

export const isData = (value: unknown): value is Data => value !== null && typeof value === 'object' && !Array.isArray(value)
export const isListed = (value: unknown): value is readonly Named[] =>
  Array.isArray(value) && value.every((one) => isData(one) && typeof one.id === 'string') && new Set(value.map(({ id }: Named) => id)).size === value.length

/** What says which of several shapes something has. With another, it is something else as a whole. */
const SHAPE = ['kind', 'type', 'often']
const sameShape = (was: Data, is: Data): boolean => SHAPE.every((key) => was[key] === is[key])

const put = (into: Data, key: string, value: unknown): Data => {
  const { [key]: _before, ...rest } = into
  return value === undefined ? rest : { ...rest, [key]: value }
}
/** With one more on the list, after whichever it comes after where it is from, of those that are here. */
const withOne = (list: readonly Named[], one: Named, from: readonly Named[]): Named[] => {
  const above = new Set(from.slice(0, from.findIndex(({ id }) => id === one.id)).map(({ id }) => id))
  const at = list.findLastIndex(({ id }) => above.has(id)) + 1
  return [...list.slice(0, at), one, ...list.slice(at)]
}

export const differencesOf = (was: unknown, is: unknown): Difference[] => {
  if (canonical(was ?? null) === canonical(is ?? null)) return []
  if (isData(was) && isData(is) && sameShape(was, is)) {
    return [...new Set([...Object.keys(was), ...Object.keys(is)])].sort().flatMap((key) =>
      differencesOf(was[key], is[key]).map((one) => ({ ...one, at: `/${key}${one.at}`, forth: put(was, key, one.forth), back: put(is, key, one.back) }))
    )
  }
  if (isListed(was) && isListed(is)) {
    const [had, has] = [was, is].map((list) => new Map(list.map((one) => [one.id, one])))
    const [stayed, stays] = [was.filter(({ id }) => has.has(id)), is.filter(({ id }) => had.has(id))].map((list) => list.map(({ id }) => id))
    const inOrderOf = (list: readonly Named[], order: readonly string[]) => {
      const left = [...order]
      const all = new Map(list.map((one) => [one.id, one]))
      return list.map((one) => (order.includes(one.id) ? all.get(left.shift()!)! : one))
    }
    return [
      ...was.flatMap((one) => (has.has(one.id) ? [] : [{ at: `/${one.id}`, was: one, is: undefined, forth: was.filter(({ id }) => id !== one.id), back: withOne(is, one, was) }])),
      ...is.flatMap((one) => (had.has(one.id) ? [] : [{ at: `/${one.id}`, was: undefined, is: one, forth: withOne(was, one, is), back: is.filter(({ id }) => id !== one.id) }])),
      ...stays.flatMap((id) =>
        differencesOf(had.get(id), has.get(id)).map((one) => ({
          ...one,
          at: `/${id}${one.at}`,
          forth: was.map((other) => (other.id === id ? one.forth : other)),
          back: is.map((other) => (other.id === id ? one.back : other)),
        }))
      ),
      ...(canonical(stayed) === canonical(stays) ? [] : [{ at: '', was: stayed, is: stays, forth: inOrderOf(was, stays), back: inOrderOf(is, stayed) }]),
    ]
  }
  return [{ at: '', was, is, forth: is, back: was }]
}

/** What differs in one file of the documents. */
export const differencesIn = (before: Handbook, after: Handbook, path: string): Difference[] => differencesOf(fileIn(before, path), fileIn(after, path))

/**
 * Whether something in a file differs that `said`, all of its words, says
 * nothing of: alone, it would be read the same on either side.
 */
export const differsUnsaid = (before: Handbook, after: Handbook, path: string, said: (handbook: Handbook) => string): boolean => {
  const [was, is] = [said(before), said(after)]
  if (was === is) return true
  return differencesIn(before, after, path).some(({ forth, back }) => said(withFile(before, path, forth)) === was && said(withFile(after, path, back)) === is)
}
