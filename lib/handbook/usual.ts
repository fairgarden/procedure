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
