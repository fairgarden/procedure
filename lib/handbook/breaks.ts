/**
 * Where a line of words breaks, when it is too long for its width: where it
 * reads best, after a sentence, then a clause, then a phrase, then before a
 * word that starts one, as long as the line is not much shorter than the
 * width; and otherwise where it fills, though never leaving the last word on a
 * line by itself where it can have company. Pages (see `markdown.ts`) and
 * METADATA (see `rego.ts`) break their words the same way. Where a person has
 * chosen other breaks for a page's words, those are kept: see `layoutsIn`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

const ENDS_SENTENCE = /[.!?]["”’)]*$/
const ENDS_CLAUSE = /[;:]["”’)]*$/
const ENDS_PHRASE = /[,—–]["”’)]*$/
const STARTS_CLAUSE = /^(?:and|or|but|nor|which|who|whom|whose|that|unless|until|if|when|where|while|because|so|then|including|except)$/

/**
 * Words joined by single spaces onto lines of at most `width`: the first
 * starting with `first`, the rest with `rest`. A line may end before a word
 * only where `breakable` says it may. A word too long for any line, as a long
 * link, stays beside the few words before it, rather than leave them on a
 * line of their own.
 */
export const breakWords = (words: readonly string[], width: number, first = '', rest = '', breakable: (at: number) => boolean = () => true): string[] => {
  const lines: string[] = []
  const fits = (word: string) => rest.length + word.length <= width
  /** The first place after `at` a line may end, or the end. */
  const nextBreak = (at: number) => {
    let next = at + 1
    while (next < words.length && !breakable(next)) next += 1
    return next
  }
  let start = 0
  let prefix = first
  const take = (end: number) => {
    lines.push(`${prefix}${words.slice(start, end).join(' ')}`)
    start = end
    prefix = rest
  }
  while (start < words.length) {
    // The words this line can hold.
    let end = start + 1
    let length = prefix.length + words[start].length
    while (end < words.length && length + 1 + words[end].length <= width) {
      length += 1 + words[end].length
      end += 1
    }
    if (end === words.length) {
      take(end)
      break
    }
    const before = (at: number) => prefix.length + words.slice(start, at).join(' ').length
    // A word no line can hold, after a few short ones: it stays with them.
    if (!fits(words[end]) && before(end) - prefix.length < 20) {
      take(nextBreak(end))
      continue
    }
    const candidates: number[] = []
    for (let at = start + 1; at <= end; at += 1) if (breakable(at) && fits(words[at])) candidates.push(at)
    if (candidates.length === 0) {
      take(nextBreak(end))
      continue
    }
    const long = candidates.filter((at) => before(at) >= width * 0.6)
    const best =
      [ENDS_SENTENCE, ENDS_CLAUSE, ENDS_PHRASE].map((ending) => long.findLast((at) => ending.test(words[at - 1]))).find((at) => at !== undefined) ??
      long.findLast((at) => STARTS_CLAUSE.test(words[at])) ??
      candidates.at(-1)!
    // Not one word left alone on the last line, where the word before it can go down with it.
    const alone = best === end && end === words.length - 1 && candidates.includes(end - 1)
    take(alone ? end - 1 : best)
  }
  return lines
}
