import { parse } from 'yaml'
import { dataRule, fileLink, longAsItIs, WITHHELD_LINE, wordsRule, yamlEntry, yamlItems, yamlKey, yamlString } from './rego.ts'

/**
 * Everything in the documents that is not a policy, kept the way a policy is:
 * as Rego, for any service to read, rather than JSON. Each thing is a
 * package of its own: `handbook.organization`, `handbook.committees.<id>`,
 * `handbook.positions.<id>`, `handbook.procedures.<id>`. Its METADATA says
 * what it is, whole, in readable YAML, under `custom.<kind>`; its longer words
 * are `file://./page.md#…` links to a page beside it, or to the comments
 * beside that, where they are not binding. Below that, each of its
 * parts is a rule, so that a program asking the bundle has it as data, read
 * from that METADATA as opa compiles it: `record.<part>`, and the words on
 * its page from METADATA of their own. Only the METADATA is read back: the
 * rules are written from it, and none of it is written twice.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export class RecordError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RecordError'
  }
}

/** Words Rego keeps for itself, which a part is never read by after a dot. */
const REGO_KEYWORDS = new Set(['as', 'contains', 'data', 'default', 'else', 'every', 'false', 'if', 'import', 'in', 'input', 'not', 'null', 'package', 'some', 'true', 'with'])

/** A rule's name for a part: `time_zone` for `timeZone`. */
const ruleName = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

/** What the Rego writes of a record: whose package, what it is called, and which of its words are on its page. */
export interface RecordShape {
  kind: string
  pkg: string
  title: string
  /** Its parts whose words are on its page, by the anchor of the heading they are under. */
  onPage?: Readonly<Record<string, string>>
  /** The page beside it they are on: `page.md`, or `comments.md` for words that are not binding. */
  page?: string
  /** What is worked out from it besides, as rules of its own, as whose each of its tasks is: never read back. */
  besides?: Readonly<Record<string, unknown>>
  /** It names somebody, and so is shown to nobody who comes by to read the policy: see `WITHHELD_LINE`. */
  withheld?: boolean
}

/** A record as a Rego file. */
export const recordRego = (record: Record<string, unknown>, { kind, pkg, title, onPage = {}, page = 'page.md', besides = {}, withheld = false }: RecordShape): string => {
  const lines = ['# METADATA', ...yamlEntry('title', title, 0)]
  if (Object.keys(onPage).length > 0) lines.push('# related_resources:', `#   - ref: ${yamlString(fileLink(page))}`, `#     description: ${page === 'page.md' ? '"In words"' : '"Comments on it: not binding"'}`)
  lines.push('# custom:', ...(withheld ? [WITHHELD_LINE] : []), `#   ${kind}:`)
  const parts = Object.entries(record).filter(([, value]) => value !== undefined)
  for (const [key, value] of parts) {
    if (Object.hasOwn(onPage, key)) lines.push(...yamlEntry(key, fileLink(page, onPage[key]), 2))
    else if (Array.isArray(value) && value.length > 0 && value.every((item) => item && typeof item === 'object')) lines.push(`#     ${yamlKey(key)}:`, ...yamlItems(value, 3))
    else lines.push(...yamlEntry(key, value, 2))
  }
  lines.push(`package ${pkg}`, '', 'import rego.v1', '')
  // Each part as data, for a program asking the bundle: read from the METADATA above, as opa compiles it.
  lines.push(
    `# The ${kind}, as the METADATA above says it.`,
    'record := found if {',
    '\tsome entry in rego.metadata.chain()',
    `\tfound := entry.annotations.custom.${kind}`,
    '}',
    ''
  )
  for (const [key, value] of parts) {
    // Its words on its page are a link above: here they are themselves, in METADATA of their own.
    if (Object.hasOwn(onPage, key) && typeof value === 'string') lines.push('', ...wordsRule(ruleName(key), value), '')
    else lines.push(`${ruleName(key)} := record${REGO_KEYWORDS.has(key) ? `[${JSON.stringify(key)}]` : `.${key}`}`)
  }
  // And what is worked out from it, which is written from it, as the rest is.
  const worked = Object.entries(besides).filter(([, value]) => value !== undefined)
  if (worked.length > 0) lines.push('', '# Worked out from it: never read back.', ...worked.flatMap(([key, value]) => ['', ...dataRule(ruleName(key), value)]))
  return longAsItIs(`${lines.join('\n').replace(/\n{3,}/g, '\n\n')}\n`)
}

/** The record a Rego file keeps, with each part `onPage` read from where it links to. */
export const readRecord = (text: string, kind: string, onPage: readonly string[], wordsAt: (link: string, part: string) => string): Record<string, unknown> | undefined => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const start = lines.findIndex((line) => line.trim() === '# METADATA')
  if (start < 0) return undefined
  const yaml: string[] = []
  for (let at = start + 1; at < lines.length && lines[at].startsWith('#'); at += 1) yaml.push(lines[at].startsWith('# ') ? lines[at].slice(2) : lines[at].slice(1))
  let read: unknown
  try {
    read = parse(yaml.join('\n'), { schema: 'core', maxAliasCount: 0, uniqueKeys: true, prettyErrors: false })
  } catch (error) {
    throw new RecordError(`Its METADATA is not YAML that can be read: ${error instanceof Error ? error.message : String(error)}`)
  }
  const custom = read && typeof read === 'object' ? (read as { custom?: unknown }).custom : undefined
  const record = custom && typeof custom === 'object' ? (custom as Record<string, unknown>)[kind] : undefined
  if (!record || typeof record !== 'object' || Array.isArray(record)) return undefined
  return Object.fromEntries(
    Object.entries(record as Record<string, unknown>).map(([key, value]) => [key, onPage.includes(key) && typeof value === 'string' ? wordsAt(value, key) : value])
  )
}
