/**
 * The ends of lines, as they are kept everywhere here: one character each. A
 * browser sends two for every one that somebody typed in a box, and what looks
 * for the end of a line then finds one more letter there.
 */
export const withLines = (words: string): string => words.replace(/\r\n?/g, '\n')

/** The same in everything that something says, however deep. */
export const linesIn = <T>(value: T): T => {
  if (typeof value === 'string') return withLines(value) as T
  if (Array.isArray(value)) return value.map(linesIn) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, linesIn(inner)])) as T
  return value
}
