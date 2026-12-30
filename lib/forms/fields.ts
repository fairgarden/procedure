/**
 * Forms, read back as what they are about. A field is named by where its value
 * goes — `facts.0.label` — and a button by what it does to it —
 * `add:facts`, `remove:facts.0` — so a page of them posts whole, whichever
 * button sent it, and what was typed is kept whatever was pressed.
 */

import { withLines } from '../handbook/line-ends.ts'
import type { Lacking } from '../handbook/questions.ts'
import { ONCE } from './once.ts'

export interface Fields {
  [name: string]: FieldValue
}
export type FieldValue = string | string[] | Fields | Fields[]

/** Something was left out that there is no going on without. */
export class IncompleteError extends Error {
  /** Where in a list it is, as far as that is known. */
  readonly lacking: readonly Lacking[]

  constructor(lacking: readonly Lacking[] = []) {
    super('Something was left out')
    this.name = 'IncompleteError'
    this.lacking = lacking
  }
}

const INDEX = /^\d{1,3}$/
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])

/** A form's fields, nested by the dots in their names. A name that comes more than once is a list, unless the form says that it is not: see `ONCE`. */
export const fieldsOf = (form: FormData): Fields => {
  const root: Record<string, unknown> = {}
  const once = new Set(form.getAll(ONCE))
  for (const name of new Set(form.keys())) {
    // React's own, for which action this is; and what is said of the fields themselves.
    if (name.startsWith('$')) continue
    const parts = name.split('.')
    if (parts.length > 8 || parts.some((part) => UNSAFE.has(part))) continue
    const values = form.getAll(name).filter((value): value is string => typeof value === 'string')
    let at = root
    for (const part of parts.slice(0, -1)) {
      if (typeof at[part] !== 'object' || at[part] === null || Array.isArray(at[part])) at[part] = {}
      at = at[part] as Record<string, unknown>
    }
    at[parts.at(-1)!] = values.length > 1 && !once.has(name) ? values : values[0]
  }
  // Numbered names are a list, in their order, whatever is missing between.
  const settle = (value: unknown): unknown => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    const entries = Object.entries(value).map(([key, inner]) => [key, settle(inner)] as const)
    if (entries.length > 0 && entries.every(([key]) => INDEX.test(key))) {
      return [...entries].sort(([a], [b]) => Number(a) - Number(b)).map(([, inner]) => inner)
    }
    return Object.fromEntries(entries)
  }
  return settle(root) as Fields
}

export const text = (value: FieldValue | undefined): string => (typeof value === 'string' ? withLines(value).trim() : '')
/** Nothing, rather than an empty string: for what may be left out. */
export const optional = (value: FieldValue | undefined): string | undefined => text(value) || undefined
export const rows = (value: FieldValue | undefined): Fields[] =>
  Array.isArray(value) ? value.filter((row): row is Fields => typeof row === 'object' && row !== null) : []
export const row = (value: FieldValue | undefined): Fields =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}
export const list = (value: FieldValue | undefined): string[] =>
  typeof value === 'string' ? (value ? [value] : []) : Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
/** More than any number written out, with its sign and its unit: "$1,000,000.00 USD" is 17. */
const MOST_TYPED = 64

/** Digits, with commas between thousands where there are any: "1500", "1,500", "12.5". */
const DIGITS = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/

/**
 * A number as somebody may type one: "1,500", "$250.50", "500 USD", "12 days".
 * What goes before or after it, a sign for money or a unit, is let be. A comma
 * that does not part thousands is no number at all, rather than a guess:
 * "1,5" is undefined, and never 15. `whole` refuses a part of one.
 */
export const readNumber = (typed: string, { whole = false } = {}): number | undefined => {
  // No number anybody types is this long; and what is, is not read at all, since how long it takes to read grows with it.
  if (typed.length > MOST_TYPED) return undefined
  const bare = typed
    .replace(/\s+/g, '')
    .replace(/^[^\d.-]+/, '')
    .replace(/[^\d.]+$/, '')
  if (!DIGITS.test(bare)) return undefined
  const number = Number(bare.replaceAll(',', ''))
  return Number.isFinite(number) && (!whole || Number.isInteger(number)) ? number : undefined
}

/** A number in a field, as `readNumber` reads one. Undefined when it is none. */
export const number = (value: FieldValue | undefined): number | undefined => readNumber(text(value))
export const oneOf = <T extends string>(value: FieldValue | undefined, values: readonly T[], otherwise: T): T =>
  values.find((candidate) => candidate === value) ?? otherwise

/** What a button asks for: `add:requirements.0.tests`. */
export interface Intent {
  verb: string
  path: string[]
}

/** Which button a form was sent by, whole: an answer says it, for a page of forms that has one answer for them all. */
export const askedOf = (form: FormData): string => String(form.get('intent') ?? '').slice(0, 200)

export const intentOf = (form: FormData): Intent => {
  const [verb = '', path = ''] = String(form.get('intent') ?? '').split(':')
  return { verb, path: path ? path.split('.') : [] }
}

/** Move, or take out, the item an intent names in a list. */
export const rearrange = <T>(items: T[], verb: string, index: number): T[] => {
  if (!(index >= 0 && index < items.length)) return items
  if (verb === 'remove') return items.filter((_, at) => at !== index)
  const to = verb === 'up' ? index - 1 : verb === 'down' ? index + 1 : index
  if (to < 0 || to >= items.length || to === index) return items
  const moved = [...items]
  ;[moved[index], moved[to]] = [moved[to], moved[index]]
  return moved
}

/** The next unused `name-1`, `name-2`. */
export const nextId = (name: string, taken: { id: string }[]): string => {
  const used = new Set(taken.map(({ id }) => id))
  for (let n = 1; ; n += 1) if (!used.has(`${name}-${n}`)) return `${name}-${n}`
}

/**
 * A share, as its field has it: one picked (`2/3`), or a percentage typed.
 * Picking to type one starts from the share there was. Undefined for one that
 * is none, or past `most` times the whole.
 */
export const readShare = (fields: Fields, before: { numerator: number; denominator: number }, most = 1): { numerator: number; denominator: number } | undefined => {
  const picked = text(fields.share)
  let share: { numerator: number; denominator: number }
  if (picked === 'percent') {
    // To a tenth of a percent: in whole numbers, so that nothing is lost working it out.
    const typed = number(fields.percent) ?? (before.numerator * 100) / before.denominator
    const tenths = Math.round(typed * 10)
    share = tenths % 10 === 0 ? { numerator: tenths / 10, denominator: 100 } : { numerator: tenths, denominator: 1000 }
  } else {
    const [, numerator, denominator] = /^(\d{1,6})\/(\d{1,6})$/.exec(picked) ?? []
    share = { numerator: Number(numerator), denominator: Number(denominator) }
  }
  return share.numerator > 0 && share.denominator > 0 && share.numerator <= share.denominator * most ? share : undefined
}
