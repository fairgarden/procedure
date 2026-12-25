import { rowText, type TextDiffRow } from '@fairgarden/design/content/text-diff'
import type { ChangeKind } from './handbook/files.ts'

/**
 * What a draft changes, by its lines, for somebody to say something about one
 * of them. A line is a paragraph, as the design system's comparison has it:
 * the same in both, put in, taken out, or with some of its words changed. A
 * comment is on one of them, or on a few that follow each other, within one
 * part of what is changed: one rule, one procedure, the articles.
 *
 * A comment is on its paragraphs for as long as each of them reads exactly as
 * it did, in the same part: whatever is put in, taken out or changed beside
 * them, and whatever is in force by then. Once one of them reads any other way,
 * a comma included, there is no place for it among the changes any more. It is
 * not looked for anywhere else: what is most often done about a comment is to
 * change the words it is on, and another rule can say the same.
 *
 * Apart from `lines.ts`, which asks Node for the digests: it is the same rule
 * for a comment that somebody is still writing, and that is in the browser.
 */

export type Line = TextDiffRow

/** One thing a draft changes, a paragraph after another. */
export interface Part {
  /** Its file: `policies/dues.json`. */
  path: string
  change: ChangeKind
  /** What it is called, where it is one of several. */
  title?: string
  /** All of it is new, or gone, which is said over it: none of its lines is marked. See `wholeOf`. */
  whole?: 'new' | 'gone'
  lines: Line[]
}

/** The lines a comment is on, as they were when it was made. */
export interface Lines extends Pick<Part, 'title' | 'change' | 'whole'> {
  before: Line[]
  on: Line[]
  after: Line[]
  /** The words somebody chose, where it is not all of those lines. */
  chosen?: Chosen
}

/** From where in the first of some lines, and up to where in the last, counted in all that somebody sees of each, what is taken out of it with what is put in: see `rowText`, by which the design system marks them. */
export interface Chosen {
  from: number
  to: number
}

/** A line as the draft has it; or as it was, for one that is taken out. */
export const textOf = (line: Line): string => {
  if (line.type !== 'changed') return line.text
  const kept = line.segments.filter(({ type }) => type !== 'deleted')
  return (kept.length > 0 ? kept : line.segments).map(({ text }) => text).join('')
}

/** For each letter that somebody sees of a line, whether it is struck out. */
const struckIn = (line: Line): string => {
  const pieces = line.type === 'changed' ? line.segments : [line]
  return pieces.map(({ type, text }) => (type === 'deleted' ? 'x' : '.').repeat(text.length)).join('')
}

/** The two texts a line compares. */
export const sidesOfLine = (line: Line): { before: string; after: string } => {
  if (line.type === 'equal') return { before: line.text, after: line.text }
  if (line.type === 'deleted') return { before: line.text, after: '' }
  if (line.type === 'inserted') return { before: '', after: line.text }
  const side = (without: 'inserted' | 'deleted') => line.segments.flatMap(({ type, text }) => (type === without ? [] : [text])).join('')
  return { before: side('inserted'), after: side('deleted') }
}

/** A line, all of it, to tell it from any other: not as it is kept, since the database puts what is in it in an order of its own. */
export const asRead = (line: Line): string => JSON.stringify(line.type === 'changed' ? line.segments.map(({ type, text }) => [type, text]) : [line.type, line.text])

/** The words somebody says they chose, of those lines. Nothing where that is all of them, or not in them at all: it is on the lines then. */
export const readChosen = (on: readonly Line[], from: number | undefined, to: number | undefined): Chosen | undefined => {
  if (from === undefined || to === undefined || !Number.isInteger(from) || !Number.isInteger(to) || on.length === 0) return undefined
  const [starts, ends] = [rowText(on[0]).length, rowText(on.at(-1)!).length]
  if (from < 0 || from >= starts || to <= 0 || to > ends || (on.length === 1 && to <= from)) return undefined
  return from === 0 && to === ends ? undefined : { from, to }
}

/** Whether a paragraph is in the draft, or one that it takes out. */
export type Side = 'in' | 'out'
const sideOf = ({ type }: Line): Side => (type === 'deleted' ? 'out' : 'in')

/**
 * The paragraph that a line has on one side, if it has one there, however wide
 * its blanks are. One that is taken out can be drawn as one line with one that
 * is put in beside it, whatever the two say: that is how they are compared, and
 * each is the paragraph it was. But with none of its words struck out it is not
 * taken out: it is there, with more in it.
 */
const saysOn = (side: Side, line: Line | undefined): string | undefined => {
  if (!line || line.type === (side === 'in' ? 'deleted' : 'inserted') || (side === 'out' && line.type === 'equal')) return undefined
  if (side === 'out' && line.type === 'changed' && !line.segments.some(({ type, text }) => type === 'deleted' && /[\p{L}\p{N}]/u.test(text))) return undefined
  const { before, after } = sidesOfLine(line)
  return (side === 'in' ? after : before).replace(/\s+/g, ' ').trim()
}

/** Where each letter of that paragraph is, among all that is seen of the line. */
const lettersOn = (side: Side, line: Line): number[] => {
  const pieces = line.type === 'changed' ? line.segments : [line]
  const other = side === 'in' ? 'deleted' : 'inserted'
  let from = 0
  return pieces.flatMap(({ type, text }) => {
    const start = from
    from += text.length
    return type === other ? [] : [...text.matchAll(/\S/g)].map(({ index }) => start + index)
  })
}

export interface Place {
  part: Part
  first: number
  last: number
  /** The words it is on, where it is not all of those lines. */
  chosen?: Chosen
  /** Where they are drawn beside something else than they were: which side of each line it is on, and not the other. */
  sides?: Side[]
}

/** The words somebody chose, to be read: as the draft has them, or as they were, where all of them are taken out. */
export const chosenWords = ({ on, chosen }: Pick<Lines, 'on' | 'chosen'>): string | undefined => {
  if (!chosen) return undefined
  const pieces = on.map((line, index) => {
    const [from, to] = [index === 0 ? chosen.from : 0, index === on.length - 1 ? chosen.to : Infinity]
    const [seen, out] = [rowText(line).slice(from, to), struckIn(line).slice(from, to)]
    const kept = [...seen.split('')].filter((_, at) => out[at] === '.').join('')
    return (kept.trim() || seen).replace(/\s+/g, ' ').trim()
  })
  return pieces.filter(Boolean).join(' ')
}

/** Of a comment's lines, what says where it is: those it is on, and where that is known, those around them. */
export type Kept = Pick<Lines, 'on' | 'chosen'> & Partial<Pick<Lines, 'before' | 'after'>>

/** Whether a line reads as the one that was beside a comment did, or neither is there. */
const isSame = (was: Line | undefined, line: Line | undefined): boolean => (was ? saysOn(sideOf(was), line) === saysOn(sideOf(was), was) : line === undefined)

/** Where a comment is now, among what the draft changes: on the same paragraphs, one after another, the nearest to where they were if they are there more than once; and of two as near, the one that has the same paragraph before it, or else after it. */
export const placeOf = (parts: readonly Part[], { path, first, lines: { on, chosen, before, after } }: { path: string; first: number; lines: Kept }): Place | undefined => {
  const part = parts.find((one) => one.path === path)
  if (!part || on.length === 0) return undefined
  const sides = on.map(sideOf)
  const found = part.lines.flatMap((_, at) => (on.every((line, index) => saysOn(sides[index], part.lines[at + index]) === saysOn(sides[index], line)) ? [at] : []))
  if (found.length === 0) return undefined
  const near = Math.min(...found.map((one) => Math.abs(one - first)))
  const [one, other] = found.filter((one) => Math.abs(one - first) === near)
  const beside = [(at: number) => before !== undefined && isSame(before.at(-1), part.lines[at - 1]), (at: number) => after !== undefined && isSame(after[0], part.lines[at + on.length])]
  const at = other !== undefined && beside.find((isIt) => isIt(one) !== isIt(other))?.(other) ? other : one
  const now = part.lines.slice(at, at + on.length)
  const place = { part, first: at, last: at + on.length - 1 }
  // Drawn as they were, all of it is where it was.
  if (now.every((line, index) => asRead(line) === asRead(on[index]))) {
    const still = readChosen(on, chosen?.from, chosen?.to)
    return { ...place, ...(still ? { chosen: still } : {}) }
  }
  // Beside something else, each letter of theirs is still one of theirs, a little further along.
  const [starts, ends] = [0, on.length - 1].map((index) => ({ was: lettersOn(sides[index], on[index]), is: lettersOn(sides[index], now[index]) }))
  const from = chosen && starts.is[starts.was.findIndex((letter) => letter >= chosen.from)]
  const to = chosen && ends.is[ends.was.findLastIndex((letter) => letter < chosen.to)]
  return { ...place, sides, ...(from !== undefined && to !== undefined && (on.length > 1 || from <= to) ? { chosen: { from, to: to + 1 } } : {}) }
}

/** Some lines, to be drawn. In plain words where all of what they are in is new, or gone, which is said over them: marked, every one of them would be underlined, or struck out. */
export const drawnAs = (lines: readonly Line[], whole: Part['whole']): Line[] => lines.map((line) => (whole && line.type !== 'changed' ? { type: 'equal', text: line.text } : line))

/** How many of the lines around those a comment is on are in view with it, on each side, in the list of what people said. */
const NEAR = 1

/** Those, and the ones further off on each side, which are folded away there. By itself, one of those is no taller than the line that would stand in for it, and is in view too. */
export const nearIn = ({ before, after }: Pick<Lines, 'before' | 'after'>): { over: Line[]; before: Line[]; after: Line[]; under: Line[] } => {
  const from = before.length > NEAR + 1 ? before.length - NEAR : 0
  const to = after.length > NEAR + 1 ? NEAR : after.length
  return { over: before.slice(0, from), before: before.slice(from), after: after.slice(0, to), under: after.slice(to) }
}
