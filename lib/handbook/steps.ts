import { inTheirWords } from './bodies.ts'
import { pathOf } from './files.ts'
import { isFixed } from './repository.ts'
import type { Handbook, Id, Procedure, Source } from './model.ts'
import { writtenBy } from './usual.ts'
import { digestOfThing } from './written.ts'

/**
 * A procedure a basic or an example wrote, which the group has worked on
 * since: more steps, or a step said otherwise. When its questions are answered
 * again, what they wrote changes, and what the group did stays.
 */

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other)

/** Each part as the group has it where the group changed it from what it `was`, and as it is written now where not. */
const merged = <T extends object>(mine: T, was: T, fresh: T, always: readonly string[]): T => {
  const [ours, before, now] = [mine, was, fresh] as Record<string, unknown>[]
  const keys = [...new Set([...Object.keys(now), ...Object.keys(ours)])]
  return Object.fromEntries(keys.map((key) => [key, always.includes(key) || same(ours[key], before[key]) ? now[key] : ours[key]] as const).filter(([, value]) => value !== undefined)) as T
}

/** `fresh`, with what the group did to `mine` since it was written as `was`. */
export const withTheirs = (mine: Procedure, was: Procedure, fresh: Procedure): Procedure => {
  const named = ({ steps }: Procedure, id: Id) => steps.find((step) => step.id === id)
  const steps = fresh.steps.flatMap((step) => {
    const [ours, before] = [named(mine, step.id), named(was, step.id)]
    // One they took out stays out; one there was none of before is new.
    if (!ours) return before ? [] : [step]
    return [before ? merged(ours, before, step, ['id']) : step]
  })
  for (const [index, step] of mine.steps.entries()) {
    if (named(was, step.id) || named(fresh, step.id)) continue
    // After whichever they put it after, of those that are still there.
    const after = mine.steps.slice(0, index).findLast(({ id }) => steps.some((other) => other.id === id))
    steps.splice(after ? steps.findIndex(({ id }) => id === after.id) + 1 : 0, 0, step)
  }
  return { ...merged(mine, was, fresh, ['id', 'steps', 'carriesOut']), steps }
}

/** What there was before `by` is answered again: the procedures it wrote that the group has worked on since, each as it was written and as it is. */
export type Before = ReadonlyMap<Id, { mine: Procedure; was?: Procedure }>

export const stepsBefore = (handbook: Handbook, by: Source): Before => {
  const worked = Object.values(handbook.procedures).filter((procedure) => {
    const note = handbook.written?.[pathOf('procedures', procedure.id)]
    return note?.by === by && note.digest !== digestOfThing(procedure) && !isFixed(handbook, { kind: 'procedures', id: procedure.id })
  })
  if (worked.length === 0) return new Map()
  const { procedures = [] } = (inTheirWords(handbook, writtenBy(handbook, by)) ?? {}) as { procedures?: Procedure[] }
  return new Map(worked.map((mine) => [mine.id, { mine, was: procedures.find(({ id }) => id === mine.id) }]))
}

/** Changes `handbook`, where `written` has just been written: what the group had done to them is there again, and still known as theirs. */
export const keepSteps = (handbook: Handbook, before: Before, written: readonly Procedure[]): void => {
  for (const fresh of written) {
    const known = before.get(fresh.id)
    // The note is of what was written: with what they did beside it, it is not as written, and so theirs.
    if (known) handbook.procedures[fresh.id] = withTheirs(known.mine, known.was ?? fresh, fresh)
  }
}
