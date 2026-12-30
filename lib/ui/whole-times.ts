import type { TextDiffRow } from '@fairgarden/design/content/text-diff'

/**
 * Words as a page and a sheet of paper have them: with a no-break space in each
 * time, so that no line ends at "6:30" and the next begins with "p.m." Only
 * where they are shown. Kept, compared, searched, and written to a file, they
 * have the space that anybody types.
 */
export const wholeTimes = <T>(shown: T): T => {
  if (typeof shown === 'string') return shown.replace(/(\d) (?=[ap](?:m\b|\.m\.))/gi, '$1\u00a0') as T
  if (Array.isArray(shown)) return shown.map(wholeTimes) as T
  if (shown && typeof shown === 'object') return Object.fromEntries(Object.entries(shown).map(([key, inner]) => [key, wholeTimes(inner)])) as T
  return shown
}

/**
 * The same of a paragraph with some of its words changed, where a time can be
 * in pieces: "6:30" taken out, "7:00" put in, and " p.m." as it was. So it is
 * looked for in each of the two texts. Each piece stays as long as it is, and
 * what is marked in it, or selected of it, is counted as before.
 */
export const wholeTimesIn = (row: TextDiffRow): TextDiffRow => {
  if (row.type !== 'changed') return wholeTimes(row)
  const texts = row.segments.map(({ text }) => text)
  for (const other of ['inserted', 'deleted']) {
    const own = row.segments.flatMap(({ type }, index) => (type === other ? [] : [index]))
    const all = wholeTimes(own.map((index) => texts[index]).join(''))
    let at = 0
    for (const index of own) {
      texts[index] = all.slice(at, at + texts[index].length)
      at += texts[index].length
    }
  }
  return { ...row, segments: row.segments.map((segment, index) => ({ ...segment, text: texts[index] })) }
}
