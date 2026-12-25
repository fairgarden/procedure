import { createHash } from 'node:crypto'
import { diffText } from '@fairgarden/design/content/text-diff'
import { changesBetween } from './handbook/changes.ts'
import type { Handbook } from './handbook/model.ts'
import { nameOfFile, sidesOf, wholeOf } from './handbook/text.ts'
import { asRead, textOf, type Line, type Lines, type Part } from './line-places.ts'
import { MOST_LINES, type LineNames } from './reaches.ts'

/** What a draft changes, worked out by its lines; and what goes with a comment on some of them, to be kept and to be sent. What a line is, and where a comment on it stays, is in `line-places.ts`. */
export * from './line-places.ts'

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

/** Where the first of those is now, of all that read as it did the nearest to where it was: by the same, for a page that has nothing else of them. */
export const foundAgain = ({ lines }: Part, first: number, sent: string): number | undefined => {
  const [seen] = (sent.split(':')[1] ?? '').split('.')
  const found = lines.flatMap((line, index) => (digestOf(line) === seen ? [index] : []))
  return found.length > 0 ? found.reduce((best, one) => (Math.abs(one - first) < Math.abs(best - first) ? one : best)) : undefined
}
