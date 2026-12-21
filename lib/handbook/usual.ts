import type { Handbook, Source } from './model.ts'

/**
 * What is already in the fields of the basics and the examples, before
 * anybody types: ours, and not the group's. The two say so of themselves, as
 * they are put together, since they cannot be asked from here: what they are
 * written with asks for this in turn.
 */
const words = new Set<string>()

export const knowUsual = (asked: readonly { questions?: readonly { value: unknown; elsewhere?: unknown }[] }[]): void => {
  const look = (value: unknown): void => {
    if (typeof value === 'string') words.add(value.trim())
    else if (value && typeof value === 'object') Object.values(value).forEach(look)
  }
  for (const { questions = [] } of asked) for (const { value, elsewhere } of questions) look([value, elsewhere])
}

export const usualWords = (): ReadonlySet<string> => words

/** Everything one basic or example writes, in the library's own words, for what the group answered it; nothing, where it never did. */
type Writer = (handbook: Handbook) => unknown
const writers = new Map<Source, Writer>()

export const knowWriter = (by: Source, write: Writer): void => {
  writers.set(by, write)
}

/** What `by` writes here, before it is in the group's words. */
export const writtenBy = (handbook: Handbook, by: Source): unknown => {
  try {
    return writers.get(by)?.(handbook)
  } catch {
    // Answered in another release, with something it cannot write from any more.
    return undefined
  }
}
