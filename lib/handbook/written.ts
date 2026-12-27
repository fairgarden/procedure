import { digestOf, pathOf } from './files.ts'
import type { Handbook, Id, Policy, Procedure, Source } from './model.ts'

/**
 * Keeping note of what each basic of the bylaws, and each example, wrote: a
 * digest of it, by its path. When one of them would write something else for
 * the same answers, it has been improved since, and `updates.ts` says so. What
 * a group changed by hand is never taken for that, since what it is compared
 * with is what was written, and not what is there.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type Kind = 'policies' | 'procedures'

/** A policy or a procedure, without which item of the checklist it settles: something said of it afterwards, and not what wrote it. */
export const digestOfThing = (thing: Policy | Procedure): string => {
  const { covers: _settles, ...written } = thing
  return digestOf(written)
}

export const thingAt = (handbook: Pick<Handbook, Kind>, kind: Kind, id: Id): Policy | Procedure | undefined =>
  Object.hasOwn(handbook[kind], id) ? handbook[kind][id] : undefined

/** Whether something is there still as `by` wrote it, and as nobody has changed it since. */
export const isAsWritten = (handbook: Pick<Handbook, Kind | 'written'>, kind: Kind, id: Id, by: Source): boolean => {
  const [there, note] = [thingAt(handbook, kind, id), handbook.written?.[pathOf(kind, id)]]
  return there !== undefined && note?.by === by && note.digest === digestOfThing(there)
}

/**
 * Changes `handbook`: note that release `of` of `by` wrote these, wherever what
 * is there now is what it wrote. Something another wrote the same before is
 * left as that one's: the first to write it is what it came from. What `by`
 * wrote before and writes no more is no longer noted as its.
 */
export const noteWritten = (handbook: Handbook, by: Source, of: string, things: { policies?: readonly Policy[]; procedures?: readonly Procedure[] }): void => {
  const each = [...(things.policies ?? []).map((thing) => ['policies', thing] as const), ...(things.procedures ?? []).map((thing) => ['procedures', thing] as const)]
  const writes = new Set(each.map(([kind, { id }]) => pathOf(kind, id)))
  const before = Object.entries(handbook.written ?? {}).filter(([path, { by: writer }]) => writer !== by || writes.has(path))
  if (handbook.written && before.length !== Object.keys(handbook.written).length) handbook.written = Object.fromEntries(before)
  for (const [kind, thing] of each) {
    const there = thingAt(handbook, kind, thing.id)
    if (!there) continue
    const digest = digestOfThing(thing)
    if (digestOfThing(there) !== digest) continue
    const path = pathOf(kind, thing.id)
    const known = handbook.written?.[path]
    if (known && known.by !== by && known.digest === digest) continue
    handbook.written = { ...handbook.written, [path]: { by, digest, of } }
  }
}
