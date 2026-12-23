import type { Id, Passage } from './model.ts'

/**
 * The passages of a section's words, or a part's: which of its lines each is.
 *
 * The words are the section's, whole, and a passage has the same lines again
 * (see `Passage` in `model.ts`), so a passage is found where those lines are.
 * One that is not in the words any more is no passage: the checks say so, and
 * whatever changes the words carries the passages along (`carried`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** The mark an item of a list starts with, and the space after it: `2. `, `(7) `, `a) `, `- `. */
const MARK = /^([-*•]|\(?(?:\d{1,3}|[a-z]{1,3}|[A-Z]{1,3})[.)])( +)(?=\S)/

/** The mark a passage starts with, as it is written, or none. */
export const markOf = (text: string): string | undefined => MARK.exec(text)?.[1]

/** Whether some words are more than one item of a list: those are read as a list on their own page too, each with its mark. */
export const isItems = (text: string): boolean => markOf(text) !== undefined && text.split('\n').slice(1).some((line) => markOf(line) !== undefined)

/** How a list is counted, by one of its marks: in numbers, in letters, or not at all. */
const countedIn = (mark: string): string => (/\d/.test(mark) ? 'numbers' : /[a-z]/.test(mark) ? 'letters' : /[A-Z]/.test(mark) ? 'capitals' : 'bullets')

/** What an item is called by where it is: "2" for `2.`, "7" for `(7)`, with its own `a)` and `b)` under it or without. None for a bullet, which has no name, or for several. */
export const numberOf = (text: string): string | undefined => {
  const mark = markOf(text)
  if (!mark || countedIn(mark) === 'bullets') return undefined
  const others = text.split('\n').slice(1).flatMap((line) => markOf(line) ?? [])
  return others.some((other) => countedIn(other) === countedIn(mark)) ? undefined : mark.replace(/[().]/g, '')
}

/** A passage's words without its mark, and without the indent of its other lines under it, which is what is kept of the indent. */
export const unmarked = (text: string): { mark?: string; words: string; indent: number } => {
  const found = MARK.exec(text)
  if (!found || isItems(text)) return { words: text, indent: 0 }
  const [first, ...rest] = text.slice(found[0].length).split('\n')
  const indent = rest.some((line) => line.trim()) ? Math.min(...rest.filter((line) => line.trim()).map((line) => line.length - line.trimStart().length)) : 0
  return { mark: found[1], words: [first, ...rest.map((line) => line.slice(indent))].join('\n'), indent }
}

/** The same, put back. */
export const marked = (mark: string | undefined, words: string, indent: number): string => {
  if (!mark) return words
  const [first, ...rest] = words.split('\n')
  return [`${mark} ${first}`, ...rest.map((line) => (line.trim() ? `${' '.repeat(indent)}${line}` : line))].join('\n')
}

/** Where in the words a passage's lines are: from its first character to after its last. */
const placeIn = (text: string, passage: Pick<Passage, 'text'>, after = 0): [number, number] | undefined => {
  if (!passage.text) return undefined
  for (let at = text.indexOf(passage.text, after); at >= 0; at = text.indexOf(passage.text, at + 1)) {
    const end = at + passage.text.length
    if ((at === 0 || text[at - 1] === '\n') && (end === text.length || text[end] === '\n')) return [at, end]
  }
  return undefined
}

export interface Piece<P extends Pick<Passage, 'text'> = Passage> {
  text: string
  /** The passage it is, or none for the words between two. */
  passage?: P
}

/**
 * Some words, as their passages and what is between them, in order: with a
 * line break between each two, they are the words again. A passage that is not
 * in them, or is in another, is left out.
 */
export const piecesOf = <P extends Pick<Passage, 'text'>>(text: string, passages: readonly P[] = []): Piece<P>[] => {
  const placed: { from: number; to: number; passage: P }[] = []
  for (const passage of passages) {
    // The same words twice are two passages: each is the next place that has them.
    let at = placeIn(text, passage)
    while (at && placed.some(({ from, to }) => at![0] < to && from < at![1])) at = placeIn(text, passage, at[0] + 1)
    if (at) placed.push({ from: at[0], to: at[1], passage })
  }
  placed.sort((a, b) => a.from - b.from)
  const pieces: Piece<P>[] = []
  let done = 0
  for (const { from, to, passage } of placed) {
    if (from > done) pieces.push({ text: text.slice(done, from - 1) })
    pieces.push({ text: text.slice(from, to), passage })
    done = to + 1
  }
  if (done < text.length) pieces.push({ text: text.slice(done) })
  return pieces
}

/** Those of some passages that are not in the words, or are in another. */
export const notIn = (text: string | undefined, passages: readonly Passage[] = []): Passage[] => {
  const found = new Set(piecesOf(text ?? '', passages).map(({ passage }) => passage))
  return passages.filter((passage) => !found.has(passage))
}

/** A line as it is compared: without its mark, as an item keeps its words when one before it is taken out, and it is numbered again. */
const plain = (line: string): string => line.trim().replace(MARK, '').replace(/\s+/g, ' ')

/** Which line of `after` each line of `before` is, by the longest run of lines the two have in common, in order. */
const sameLines = (before: readonly string[], after: readonly string[]): Map<number, number> => {
  const longest = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1))
  for (let b = before.length - 1; b >= 0; b--) {
    for (let a = after.length - 1; a >= 0; a--) longest[b][a] = before[b] === after[a] ? longest[b + 1][a + 1] + 1 : Math.max(longest[b + 1][a], longest[b][a + 1])
  }
  const same = new Map<number, number>()
  for (let b = 0, a = 0; b < before.length && a < after.length; ) {
    if (before[b] === after[a]) same.set(b++, a++)
    else if (longest[b + 1][a] >= longest[b][a + 1]) b++
    else a++
  }
  return same
}

/**
 * The passages of some words, after a change to them: each is the lines it
 * was, with what is changed in them, and the number it has now. Where none of
 * it is left, it is gone, and what was read from it is read from the words as
 * a whole, for somebody to look at: a policy is never lost for an edit.
 */
export const carried = (before: string | undefined, after: string | undefined, passages: readonly Passage[] = []): { passages: Passage[]; loose: Id[] } => {
  if (passages.length === 0 || before === after) return { passages: [...passages], loose: [] }
  const [was, is] = [before ?? '', after ?? ''].map((text) => text.split('\n'))
  const same = sameLines(was.map(plain), is.map(plain))
  const loose: Id[] = []
  const kept: Passage[] = []
  let line = 0
  // Never a line that another passage is.
  const taken = new Set<number>()
  for (const { text, passage } of piecesOf(before ?? '', passages)) {
    const length = text.split('\n').length
    const [from, to] = [line, line + length]
    line = to
    if (!passage) continue
    // Its first line and its last, where they are still there; or else from after the line before it that is, to before the next one after it.
    const own = [...same].filter(([b]) => b >= from && b < to)
    const above = Math.max(-1, ...[...same].flatMap(([b, a]) => (b < from ? [a] : [])))
    const below = Math.min(is.length, ...[...same].flatMap(([b, a]) => (b >= to ? [a] : [])))
    const start = own.length > 0 ? Math.max(above + 1, own[0][1] - (own[0][0] - from)) : above + 1
    const end = own.at(-1)?.[0] === to - 1 ? own.at(-1)![1] + 1 : below
    let lines = Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index).filter((at) => !taken.has(at))
    while (lines.length > 0 && !is[lines[0]].trim()) lines.shift()
    // An item ends where the next one starts, as one put in after it does.
    if (lines.length > 0 && markOf(text) && markOf(is[lines[0]])) {
      const next = isItems(text) ? -1 : lines.findIndex((at, index) => index > 0 && markOf(is[at]) !== undefined)
      if (next > 0) lines = lines.slice(0, next)
    }
    while (lines.length > 0 && !is[lines.at(-1)!].trim()) lines.pop()
    if (lines.length === 0) {
      loose.push(...(passage.policy ? [passage.policy] : []), ...(passage.also ?? []))
      continue
    }
    lines.forEach((at) => taken.add(at))
    kept.push({ ...passage, text: is.slice(lines[0], lines.at(-1)! + 1).join('\n') })
  }
  // One that was not in the words before stays as it is, for the checks to say so.
  return { passages: [...kept, ...notIn(before, passages)], loose }
}
