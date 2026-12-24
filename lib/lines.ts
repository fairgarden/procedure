import { createHash } from 'node:crypto'
import { diffText, rowText, type TextDiffRow } from '@fairgarden/design/content/text-diff'
import { changesBetween } from './handbook/changes.ts'
import type { ChangeKind } from './handbook/files.ts'
import type { Handbook } from './handbook/model.ts'
import { nameOfFile, sidesOf, wholeOf } from './handbook/text.ts'
import { MOST_LINES, type LineNames } from './reaches.ts'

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

/** How many lines on each side of what somebody commented on are shown with it; and how many stay in view beside a change. */
export const AROUND = 3

export const partsBetween = (before: Handbook, after: Handbook): Part[] =>
  changesBetween(before, after).map(({ path, change }) => {
    const title = nameOfFile(path, [after, before])
    const whole = wholeOf(before, after, path, change)
    const sides = whole ? { before: whole.gone ? whole.text : '', after: whole.gone ? '' : whole.text } : sidesOf(before, after, path)
    // As each is drawn by itself, with no blanks after it.
    const lines = diffText(sides.before, sides.after).map((line) => (line.type === 'changed' ? line : { ...line, text: line.text.trimEnd() }))
    if (!whole) return { path, change, title, lines }
    // Its title is over it already.
    const named = title !== undefined && lines.length > 0 && textOf(lines[0]).trim() === title.trim()
    return { path, change, title, whole: whole.gone ? 'gone' : 'new', lines: named ? lines.slice(1) : lines }
  })

/** A line as the draft has it; or as it was, for one that is taken out. */
const textOf = (line: Line): string => {
  if (line.type !== 'changed') return line.text
  const kept = line.segments.filter(({ type }) => type !== 'deleted')
  return (kept.length > 0 ? kept : line.segments).map(({ text }) => text).join('')
}

/** For each letter of that, whether it is struck out. */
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

const WORDS = 7
const LETTERS = 48

/** What a line is called among others: its first words. */
export const firstWords = (line: Line): string => {
  const words = textOf(line).split(/\s+/).filter(Boolean)
  let said = ''
  for (const word of words.slice(0, WORDS)) {
    if (said && said.length + word.length >= LETTERS) break
    said = said ? `${said} ${word}` : word
  }
  if (said.length > LETTERS) said = said.slice(0, LETTERS)
  return said.length < words.join(' ').length ? `${said.replace(/[\s,;:.]+$/, '')}…` : said
}

/** A line, all of it, to tell it from any other: not as it is kept, since the database puts what is in it in an order of its own. */
const asRead = (line: Line): string => JSON.stringify(line.type === 'changed' ? line.segments.map(({ type, text }) => [type, text]) : [line.type, line.text])

/** The same, short, for a form to send back: what somebody comments on is what they were shown. */
export const digestOf = (line: Line): string => createHash('sha256').update(asRead(line)).digest('hex').slice(0, 12)

/** What is kept with a comment on the lines from the `first` to the `last`. */
export const keptOf = ({ title, change, whole, lines }: Part, first: number, last: number): Lines => ({
  ...(title === undefined ? {} : { title }),
  change,
  ...(whole ? { whole } : {}),
  before: lines.slice(Math.max(0, first - AROUND), first),
  on: lines.slice(first, last + 1),
  after: lines.slice(last + 1, last + 1 + AROUND),
})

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

/** Where a comment is now, among what the draft changes: on the same paragraphs, one after another, the nearest to where they were if they are there more than once. */
export const placeOf = (parts: readonly Part[], { path, first, lines: { on, chosen } }: { path: string; first: number; lines: Pick<Lines, 'on' | 'chosen'> }): Place | undefined => {
  const part = parts.find((one) => one.path === path)
  if (!part || on.length === 0) return undefined
  const sides = on.map(sideOf)
  const found = part.lines.flatMap((_, at) => (on.every((line, index) => saysOn(sides[index], part.lines[at + index]) === saysOn(sides[index], line)) ? [at] : []))
  if (found.length === 0) return undefined
  const at = found.reduce((best, one) => (Math.abs(one - first) < Math.abs(best - first) ? one : best))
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

/** The line an address is of, among what the draft changes. */
export const lineAt = (parts: readonly Part[], address: readonly string[]): { part: Part; index: number } | undefined => {
  const index = Number(address.at(-1)) - 1
  const part = parts.find(({ path }) => path === `${address.slice(0, -1).join('/')}.json`)
  return part && Number.isInteger(index) && index >= 0 && index < part.lines.length ? { part, index } : undefined
}

/** Each of a part's lines, for a form to say which of them it is about. */
export const namesOfLines = ({ lines }: Part): LineNames => lines.map((line) => [firstWords(line), digestOf(line)])

/** The lines that somebody asked to comment on, by what `reachesOf` gave their form, if they are still what they were shown. */
export const readReach = (part: Part | undefined, first: number, sent: string): { first: number; last: number } | undefined => {
  const [through, seen] = sent.split(':')
  const last = /^\d+$/.test(through) ? Number(through) : -1
  if (!part || !Number.isInteger(first) || first < 0 || last < first || last >= first + MOST_LINES || last >= part.lines.length) return undefined
  return part.lines.slice(first, last + 1).map(digestOf).join('.') === seen ? { first, last } : undefined
}
