import { conditionsOf, factsIn } from './conditions.ts'
import { createHash } from 'node:crypto'
import { breakWords } from './breaks.ts'
import { policiesOf, responsibilitiesOf } from './authority.ts'
import { namesSomebody, shownBy } from './readers.ts'
import { isForm, partsOfForm, type FormPolicy } from './form.ts'
import type { Outcome } from './left-to.ts'
import { saysHowDuesArePaid } from './dues-ways.ts'
import { colorsOf } from './name-tags.ts'
import { agreementNamed, agreementsIn, answeredByProcedure, packageOfStandard, standardNamed, standardPackage, standardsIn } from './standards.ts'
import { businessOf, type Business } from './the-year.ts'
import { itemText, letterFor, policyText, reasonFor, situationInEnglish, type EnglishOptions } from './english.ts'
import {
  COMPARISONS,
  decides,
  Id,
  field,
  namespaceOf,
  isNamespace,
  Signed,
  type Namespace,
  termValue,
  type ChoicePolicy,
  type Condition,
  type DecidingPolicy,
  type Fact,
  type Handbook,
  type PermissionPolicy,
  type Policy,
  type StatementPolicy,
  type Term,
  type Test,
} from './model.ts'

/**
 * Policies as Rego, for Open Policy Agent to run and anyone to audit. Each
 * policy is a package, `handbook.<namespace>.policies.<id>`, under the
 * organization's own namespace (see `namespaceOf`), apart from any it
 * follows and any that follows it, whose `decision` is the
 * answer in `model.ts` word for word; each rule has the English it enforces
 * over it, and the package and decision carry it in their METADATA, so what
 * a member reads in the handbook is what `disclose` shows of the rules.
 *
 * Asked with `{"facts": {"<id>": value}}`.
 *
 * Every word in here came from someone who is not to be trusted with the
 * rules: a title, a label, a reason. None of it is ever written raw. In a
 * string it is escaped, in METADATA it is quoted YAML or a block scalar with
 * nothing in it that can end a line, and in a comment it is one line per
 * line, with nothing that can end one early. Ids are checked again here, so
 * a name in a rule can only ever be a name.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface RegoFile {
  /** Where it goes in a bundle: `handbook/policies/<id>.rego`. */
  path: string
  text: string
}

/** Something about a policy that cannot be written as rules. */
export class PolicyError extends Error {
  readonly policy: string

  constructor(policy: string, message: string) {
    super(message)
    this.name = 'PolicyError'
    this.policy = policy
  }
}

/** What rules are kept under when nobody said whose: see `namespaceOf`. */
const UNNAMED = 'organization'
export { field }
/** An id as a name of Rego's own, as a rule's or an import's is: `days_since`, from `days-since`. */
export const ident = (id: Id): string => name(id).replaceAll('-', '_')
export const packageFor = (namespace: Namespace, id: Id) => `handbook${field(namespace)}.policies${field(id)}`
const testPackageFor = (namespace: Namespace, id: Id) => `handbook${field(namespace)}.tests${field(`${id}_test`)}`
export const policyPath = (id: Id) => `handbook/policies/${id}.rego`
export const testPath = (id: Id) => `handbook/tests/${id}_test.rego`
/** What a policy is asked as, in a bundle compiled to WebAssembly. */
export const entrypointFor = (namespace: Namespace, id: Id) => `handbook/${namespace}/policies/${id}/decision`

/*
 * Words from strangers, made safe for where they go.
 */

// Anything that can end a line, turn text around, hide, or is not text at all.
// Built from code points, so that none of them is ever in this file itself.
const NONCHARACTERS = String.fromCharCode(0xfdd0, 0x2d, 0xfdef, 0xfffe, 0xffff)
const UNSAFE_CLASS = `[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}\\p{Co}\\p{Cs}${NONCHARACTERS}]`
const UNSAFE = new RegExp(UNSAFE_CLASS, 'gu')
const UNSAFE_ONE = new RegExp(`^${UNSAFE_CLASS}$`, 'u')
const BREAKS = new RegExp(`\\r\\n|[\\n\\r\\v\\f${String.fromCharCode(0x85, 0x2028, 0x2029)}]`)
const REPLACEMENT = String.fromCharCode(0xfffd)

const unit = (code: number) => `\\u${code.toString(16).padStart(4, '0')}`

/**
 * A Rego string literal. JSON's escapes are Rego's; JSON leaves some line and
 * direction marks as they are, so those are escaped too.
 */
export const regoString = (text: string): string =>
  JSON.stringify(text).replace(UNSAFE, (character) =>
    Array.from({ length: character.length }, (_, index) => unit(character.charCodeAt(index))).join('')
  )

/** A YAML double-quoted scalar, escaping anything YAML or a reader could take as more than a letter. */
export const yamlString = (text: string): string => {
  let quoted = '"'
  for (const character of text.toWellFormed()) {
    const code = character.codePointAt(0)!
    if (character === '\\') quoted += '\\\\'
    else if (character === '"') quoted += '\\"'
    else if (character === '\n') quoted += '\\n'
    else if (UNSAFE_ONE.test(character)) quoted += code > 0xffff ? `\\U${code.toString(16).padStart(8, '0')}` : unit(code)
    else quoted += character
  }
  return `${quoted}"`
}

/** One line of a comment or a block scalar: nothing in it can end it, or hide what follows. */
const safeLine = (line: string) =>
  line
    .toWellFormed()
    .replace(UNSAFE, (character) => (character === '\t' ? ' ' : REPLACEMENT))
    .trimEnd()

const linesOf = (text: string) => text.split(BREAKS).map(safeLine)

const WIDTH = 78

/** A line wrapped at a word, keeping its indent, with any further lines under its text after "(a) ". */
const wrap = (line: string): string[] => {
  const indent = /^ */.exec(line)![0]
  const hang = indent + ' '.repeat(/^\([a-z]+\) /.exec(line.slice(indent.length))?.[0].length ?? 0)
  const words = line.slice(indent.length).split(/ +/).filter(Boolean)
  if (words.length === 0) return [indent]
  // OPA starts reading METADATA at any comment that begins with the word; no line here may, whatever someone typed.
  return breakWords(words, WIDTH, indent, hang, (at) => !words[at].startsWith('METADATA'))
}

/** Comment lines, from text that may have come from anyone. */
const comment = (...texts: string[]): string[] =>
  texts
    .flatMap(linesOf)
    .flatMap((line) => (line.trim() ? wrap(line) : ['']))
    .map((line) => (line.trimStart().startsWith('METADATA') ? `> ${line}` : line))
    .map((line) => (line ? `# ${line}` : '#'))

/**
 * A literal block scalar's lines, or null when it cannot be one. Its first
 * line sets the indent, so it starts with no space of its own; and since OPA
 * starts a new METADATA block at any comment that begins with the word, even
 * inside one, no line may.
 */
const block = (text: string): string[] | null => {
  const lines = linesOf(text).map((line) => (line.trim() ? line : ''))
  const first = lines.findIndex(Boolean)
  if (first >= 0) lines[first] = lines[first].trimStart()
  while (lines.length > 0 && !lines.at(-1)) lines.pop()
  while (lines.length > 0 && !lines[0]) lines.shift()
  if (lines.some((line) => line.trimStart().startsWith('METADATA'))) return null
  return lines.map((line) => (line ? `#   ${line}` : '#'))
}

interface Metadata {
  title: string
  description?: string
  entrypoint?: boolean
  custom?: {
    kind: string
    topic: string
    facts?: Id[]
    /** Of those, the ones that another policy answers, and which. */
    answered_by?: Record<Id, Id>
    /** What it settles, for a program to read. */
    terms?: Id[]
    /** The standard policy it fills. */
    standard?: string
    /** The standard agreements it is a clause of, and what it is asked as in each. */
    clause_of?: Record<string, string[]>
    /** It binds each organization that follows these documents too. */
    binds_followers?: boolean
  }
}

const metadata = ({ title, description, entrypoint, custom }: Metadata): string[] => {
  const lines = ['# METADATA', ...yamlEntry('title', title, 0)]
  // Laid out as it reads, folded to the width where that holds it exactly, and otherwise quoted, exactly.
  if (description?.trim()) lines.push(...yamlWords('description', description.trim(), 0))
  if (entrypoint) lines.push('# entrypoint: true')
  if (custom) {
    lines.push('# custom:', `#   kind: ${custom.kind}`, `#   topic: ${yamlString(custom.topic)}`)
    for (const list of ['facts', 'terms'] as const) {
      const ids = custom[list]
      if (!ids) continue
      if (ids.length === 0) lines.push(`#   ${list}: []`)
      else lines.push(`#   ${list}:`, ...ids.map((id) => `#     - ${yamlString(id)}`))
    }
    const answered = Object.entries(custom.answered_by ?? {})
    if (answered.length > 0) lines.push('#   answered_by:', ...answered.map(([fact, policy]) => `#     ${name(fact)}: ${yamlString(policy)}`))
    if (custom.standard) lines.push(...yamlEntry('standard', custom.standard, 1))
    if (custom.clause_of && Object.keys(custom.clause_of).length > 0) lines.push(...yamlEntry('clause_of', custom.clause_of, 1))
    if (custom.binds_followers) lines.push('#   binds_followers: true')
  }
  return lines
}

/*
 * What a policy is, written beside its rules, so that its Rego and its
 * Markdown are enough to read it back: see `folder.ts`.
 */

/** A policy's words that are kept in its comments, by the heading they are under there: see `markdown.ts`. */
export const IN_MARKDOWN = { purpose: 'Purpose', text: 'Text', notes: 'Notes' } as const
export type InMarkdown = keyof typeof IN_MARKDOWN

/** A heading's anchor, as GitHub makes it, for the headings this writes. */
export const anchorOf = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-')

/** The files beside a policy's Rego, in the folder of the words it is read from: those words, which are binding, and the comments on them, which are not. See `pages.ts`. */
export const WORDS_FILE = 'page.md'
export const COMMENTS_FILE = 'comments.md'

/** A policy's heading in the comments beside it, as an anchor: see `markdown.ts`. */
export const commentsAnchor = (policy: Pick<Policy, 'id' | 'title'>): string => anchorOf((policy.title || policy.id).replaceAll('\n', ' '))

/** A link to a file from one beside or above it, as the documents write them: `file://./page.md#notes`, `file://../page.md`. */
export const fileLink = (relative: string, anchor?: string): string =>
  `file://${relative.startsWith('.') ? relative : `./${relative}`}${anchor === undefined ? '' : `#${anchor}`}`

/** The order a policy's parts are written in, which is how it reads. */
export const POLICY_ORDER: readonly string[] = [
  'id',
  'title',
  'comments',
  'kind',
  'topic',
  'subject',
  'verb',
  'action',
  'always',
  'lead',
  'text',
  'purpose',
  'notes',
  'terms',
  'facts',
  'requirements',
  'outcomes',
  'cases',
  'otherwise',
  'examples',
  'standard',
  'bindsFollowers',
  'readers',
  'binds',
  'agrees',
  'setBy',
  'covers',
  'from',
]

const inOrder = (object: Record<string, unknown>): Array<[string, unknown]> => {
  const rank = (key: string) => (POLICY_ORDER.includes(key) ? POLICY_ORDER.indexOf(key) : POLICY_ORDER.length)
  return Object.entries(object)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => rank(a) - rank(b))
}

/** Keys YAML, or some reader of it, could take for something else: written in quotes. */
const PLAIN_KEY = /^[a-z][a-zA-Z0-9_]*$/
const UNPLAIN = new Set(['yes', 'no', 'on', 'off', 'y', 'n', 'true', 'false', 'null'])
export const yamlKey = (key: string) => (PLAIN_KEY.test(key) && !UNPLAIN.has(key) ? key : yamlString(key))

/** A value as YAML on one line: every string quoted and escaped, so no word can end a comment or start another block. */
const flow = (value: unknown): string => {
  if (typeof value === 'string') return yamlString(value)
  if (typeof value === 'number') return regoNumber(value)
  if (typeof value === 'boolean') return String(value)
  if (value === null || value === undefined) return 'null'
  if (Array.isArray(value)) return `[${value.map(flow).join(', ')}]`
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, inner]) => inner !== undefined)
    .map(([key, inner]) => `${yamlKey(key)}: ${flow(inner)}`)
    .join(', ')}}`
}

/*
 * METADATA that keeps to its width. YAML folds a line break inside a quoted
 * string into a space, as Markdown does inside a paragraph, and a folded
 * block keeps a line break only where an empty line says so: so a long word
 * can go over as many lines as it needs, and read back exactly as it was.
 */

/** How long a line of METADATA is at most, `#` and all. */
export const METADATA_WIDTH = 80

const pad = (depth: number) => `# ${'  '.repeat(depth)}`

/**
 * A quoted string, wrapped onto lines that start with `first` and then
 * `rest`: broken only at a single space between two words, which YAML folds
 * back into that space, and never before a word OPA could take for the start
 * of another block.
 */
const wrappedString = (value: string, first: string, rest: string): string[] => {
  const quoted = yamlString(value)
  if (first.length + quoted.length <= METADATA_WIDTH) return [`${first}${quoted}`]
  if (Signed.safeParse(value).success) return brokenString(value, first, rest)
  const words = quoted.split(/(?<=\S) (?=\S)/)
  return breakWords(words, METADATA_WIDTH, first, rest, (at) => !words[at].startsWith('METADATA'))
}

/** One long word that nobody reads, over as many lines as it needs: YAML takes the end of a line after a backslash for nothing at all. */
const brokenString = (word: string, first: string, rest: string): string[] => {
  const lines = [`${first}"${word.slice(0, METADATA_WIDTH - first.length - 2)}`]
  for (let at = METADATA_WIDTH - first.length - 2; at < word.length; at += METADATA_WIDTH - rest.length - 1) lines.push(`${rest}${word.slice(at, at + METADATA_WIDTH - rest.length - 1)}`)
  return lines.map((line, index) => `${line}${index === lines.length - 1 ? '"' : '\\'}`)
}

/**
 * Lines of METADATA for `key: value`, at `depth` under the comment: on one
 * line where it fits, else as a block, each part of it on lines of its own,
 * and each string too long for one wrapped over several. Every string is
 * quoted and escaped, so no word can end a comment or start another block.
 */
export const yamlEntry = (key: string, value: unknown, depth: number): string[] => {
  const head = `${pad(depth)}${yamlKey(key)}: `
  const one = `${head}${flow(value)}`
  if (one.length <= METADATA_WIDTH) return [one]
  if (typeof value === 'string') return wrappedString(value, head, `${pad(depth + 1)}`)
  if (Array.isArray(value) && value.length > 0) return [`${pad(depth)}${yamlKey(key)}:`, ...yamlItems(value, depth + 1)]
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, inner]) => inner !== undefined)
    if (entries.length > 0) return [`${pad(depth)}${yamlKey(key)}:`, ...entries.flatMap(([inner, innerValue]) => yamlEntry(inner, innerValue, depth + 1))]
  }
  return [one]
}

/** Lines of METADATA for the items of a list: each on a line, or, where one of them does not fit on one, each as a block. */
export const yamlItems = (items: readonly unknown[], depth: number): string[] => {
  const blocks = items.some((item) => `${pad(depth)}- ${flow(item)}`.length > METADATA_WIDTH)
  return items.flatMap((item) => yamlItem(item, depth, blocks))
}

/** Lines of METADATA for an item of a list, `- value`, as `yamlEntry` lays a value out. */
const yamlItem = (value: unknown, depth: number, block = false): string[] => {
  const one = `${pad(depth)}- ${flow(value)}`
  if (one.length <= METADATA_WIDTH && !(block && value && typeof value === 'object' && !Array.isArray(value))) return [one]
  if (typeof value === 'string') return wrappedString(value, `${pad(depth)}- `, `${pad(depth + 1)}  `)
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, inner]) => inner !== undefined)
    if (entries.length > 0) {
      // The first part beside the dash, the rest under it.
      const [first, ...rest] = entries.flatMap(([inner, innerValue]) => yamlEntry(inner, innerValue, depth + 1))
      return [`${pad(depth)}- ${first.slice(pad(depth + 1).length)}`, ...rest]
    }
  }
  return [one]
}

/**
 * A folded block's lines for words that may run over several lines, read
 * back exactly as they are: each line of the words wrapped where it is long,
 * and each line break between two of them an empty line, as YAML folds it.
 * A line that starts with a space keeps its own line breaks, and is not
 * wrapped. Null for words a block cannot hold exactly: those are written
 * quoted, which holds anything.
 */
const folded = (text: string, depth: number): string[] | null => {
  const lines = text.split('\n')
  if (!text || text.startsWith('\n') || text.endsWith('\n') || /^\s/.test(text)) return null
  if (lines.some((line) => line !== safeLine(line) || /\t/.test(line) || line.trimStart().startsWith('METADATA'))) return null
  const at = pad(depth)
  const out: string[] = []
  let previous: string | undefined
  let breaks = 0
  for (const line of lines) {
    if (!line) {
      breaks += 1
      continue
    }
    if (previous !== undefined) {
      // Between two lines of words, n line breaks are n empty lines; beside one that starts with a space, one fewer.
      const empties = previous.startsWith(' ') || line.startsWith(' ') ? breaks : breaks + 1
      out.push(...Array.from({ length: empties }, () => '#'))
    }
    out.push(...(line.startsWith(' ') ? [`${at}${line}`] : wrappedWords(line, at)))
    previous = line
    breaks = 0
  }
  return out
}

/** A line of words, wrapped at single spaces between two words onto lines that start with `at`. */
const wrappedWords = (line: string, at: string): string[] => {
  const words = line.split(/(?<=\S) (?=\S)/)
  return breakWords(words, METADATA_WIDTH, at, at, (index) => !words[index].startsWith('METADATA'))
}

/** Lines of METADATA for words as `key`: a folded block where it can hold them exactly, else quoted, wrapped either way. */
export const yamlWords = (key: string, text: string, depth: number): string[] => {
  const one = `${pad(depth)}${key}: ${yamlString(text)}`
  if (one.length <= METADATA_WIDTH && !text.includes('\n')) return [one]
  const block = folded(text, depth + 1)
  const quoted = yamlEntry(key, text, depth)
  // A line that starts with a space cannot be folded: where one is too long, quoted words keep to the width instead.
  const over = (lines: string[]) => lines.filter((line) => line.length > METADATA_WIDTH).length
  return block && over(block) <= over(quoted) ? [`${pad(depth)}${key}: >-`, ...block] : quoted
}

/**
 * What a package's METADATA says, under `custom`, that is for the organization
 * and not for whoever comes by: an affiliate, or what was agreed with one, and
 * who signed it. Services that show the policy to anybody leave it out, as
 * `forAnyone` in `@fairgarden/policy` does. Never read back: it is written
 * wherever it has to be.
 */
export const WITHHELD_LINE = '#   withheld: true'

/** The same for a policy: that it is not for whoever comes by, or which service shows it to them, where the standard it fills does not say. */
const readersLines = (policy: Policy): string[] =>
  namesSomebody(policy) || policy.readers === 'members' ? [WITHHELD_LINE] : policy.readers ? [`#   shown_by: ${shownBy(policy.readers)}`] : []

/**
 * The rest of a package's METADATA: links to the words it is read from, and
 * to its comments, and the policy as it is kept, one part a line. Its longer
 * words are in its comments, under its heading there, which `comments` links
 * to; its examples are with its tests.
 */
const sourceLines = (policy: Policy): string[] => {
  const comments = fileLink(COMMENTS_FILE, commentsAnchor(policy))
  const lines = [
    '# related_resources:',
    `#   - ref: ${yamlString(fileLink(WORDS_FILE))}`,
    '#     description: "The words it is read from, as adopted: binding"',
    `#   - ref: ${yamlString(comments)}`,
    '#     description: "How it reads them, and why: not binding"',
    '# custom:',
    ...readersLines(policy),
    '#   policy:',
  ]
  for (const [key, value] of inOrder({ ...(policy as Record<string, unknown>), comments })) {
    if (key === 'examples' || Object.hasOwn(IN_MARKDOWN, key)) continue
    // A list of things, one a line, each as a block of its own where it is too long for one.
    if (Array.isArray(value) && value.length > 0 && value.every((item) => item && typeof item === 'object')) lines.push(`${pad(2)}${key}:`, ...yamlItems(value, 3))
    else lines.push(...yamlEntry(key, value, 2))
  }
  return lines
}

/** A number as Rego writes it; JavaScript's shortest form is exact, and valid JSON. */
const regoNumber = (value: number) => {
  if (!Number.isFinite(value)) throw new Error(`${value} is not a number Rego can hold`)
  return String(value)
}

/*
 * What cannot be written.
 */

const isId = (value: unknown): value is Id => Id.safeParse(value).success

/** Whatever about a policy stands in the way of writing it as rules, in English. */
export const regoProblems = (policy: Policy): string[] => {
  const problems: string[] = []
  if (!isId(policy.id)) return [`${JSON.stringify(String(policy.id))} is not a name for a policy.`]
  if (policy.kind !== 'permission' && policy.kind !== 'choice' && policy.kind !== 'statement') return ['It is neither a permission, a choice nor a statement.']

  const unique = (ids: unknown[], what: string) => {
    const seen = new Set<unknown>()
    for (const id of ids) {
      if (!isId(id)) problems.push(`${JSON.stringify(String(id))} is not a name for a ${what}.`)
      else if (seen.has(id)) problems.push(`More than one ${what} is called ${id}.`)
      seen.add(id)
    }
  }

  unique((policy.terms ?? []).map(({ id }) => id), 'term')
  for (const term of policy.terms ?? []) {
    if (term.type === 'choice') {
      unique(term.choices.map(({ id }) => id), `choice of ${term.id}`)
      if (!term.choices.some(({ id }) => id === term.value)) problems.push(`The term ${term.id} is ${JSON.stringify(String(term.value))}, which is not one of its choices.`)
    } else if (term.type === 'list') {
      unique(term.value.map(({ id }) => id), `part of ${term.id}`)
    } else if ((term.type === 'number' || term.type === 'money' || term.type === 'budget-line') && !Number.isFinite(term.value)) {
      problems.push(`The term ${term.id} is not a number.`)
    }
  }
  if (policy.kind === 'statement') return problems

  unique(policy.facts.map(({ id }) => id), 'fact')
  const facts = new Map(policy.facts.map((fact) => [fact.id, fact]))
  for (const fact of policy.facts) {
    if (fact.type === 'yes-no' && fact.policy !== undefined && !isId(fact.policy)) problems.push(`${JSON.stringify(String(fact.policy))} is not a name for a policy.`)
    if (fact.type === 'choice') {
      unique(fact.choices.map(({ id }) => id), `choice of ${fact.id}`)
      if (fact.choices.length === 0) problems.push(`The fact ${fact.id} has no choices.`)
    } else if (!['yes-no', 'number', 'money'].includes(fact.type)) {
      problems.push(`The fact ${fact.id} is of no type there is.`)
    }
  }

  const numeric = (id: Id) => {
    const fact = facts.get(id)
    return fact?.type === 'number' || fact?.type === 'money'
  }

  const checkTest = (test: Test, where: string) => {
    const fact = facts.get(test.fact)
    if (!fact) return problems.push(`${where} asks about ${JSON.stringify(String(test.fact))}, which is not one of its facts.`)
    if ('is' in test) {
      if (fact.type !== 'yes-no' || typeof test.is !== 'boolean') problems.push(`${where} asks a yes or no of ${fact.id}, which is not one.`)
    } else if ('among' in test) {
      if (fact.type !== 'choice') return problems.push(`${where} asks for a choice of ${fact.id}, which is not one.`)
      if (test.among.length === 0) problems.push(`${where} lists no choices of ${fact.id}.`)
      for (const id of test.among) {
        if (!fact.choices.some((choice) => choice.id === id)) {
          problems.push(`${where} lists ${JSON.stringify(String(id))}, which is not a choice of ${fact.id}.`)
        }
      }
    } else if ('compare' in test) {
      if (!numeric(fact.id)) problems.push(`${where} compares ${fact.id}, which is not a number or an amount.`)
      if (!COMPARISONS.includes(test.compare)) problems.push(`${where} compares in a way there is not.`)
      const to = test.to
      if ('number' in to) {
        if (typeof to.number !== 'number' || !Number.isFinite(to.number)) problems.push(`${where} compares ${fact.id} with something that is not a number.`)
      } else if ('fact' in to) {
        if (!numeric(to.fact)) problems.push(`${where} compares ${fact.id} with ${JSON.stringify(String(to.fact))}, which is not a number or an amount among its facts.`)
      } else if ('share' in to) {
        const { numerator, denominator, of } = to.share
        if (![numerator, denominator].every((part) => Number.isSafeInteger(part) && part >= 1)) {
          problems.push(`${where} takes a share that is not a fraction of whole numbers.`)
        }
        if (!numeric(of)) problems.push(`${where} takes a share of ${JSON.stringify(String(of))}, which is not a number or an amount among its facts.`)
      } else if ('less' in to) {
        if (typeof to.less.number !== 'number' || !Number.isFinite(to.less.number)) problems.push(`${where} compares ${fact.id} with something that is not a number.`)
        if (!numeric(to.less.fact)) problems.push(`${where} takes ${JSON.stringify(String(to.less.fact))} from a number, which is not a number or an amount among its facts.`)
      } else {
        problems.push(`${where} compares ${fact.id} with nothing.`)
      }
    } else {
      problems.push(`${where} asks nothing of ${fact.id}.`)
    }
  }

  const checkCondition = (condition: Condition, where: string) => {
    if (condition.match !== 'all' && condition.match !== 'any') problems.push(`${where} asks neither all nor any of its tests.`)
    for (const test of condition.tests) checkTest(test, where)
  }

  if (policy.kind === 'permission') {
    unique(policy.requirements.map(({ id }) => id), 'requirement')
    for (const requirement of policy.requirements) {
      checkCondition(requirement.condition, `The requirement ${requirement.id}`)
      if (requirement.unless) checkCondition(requirement.unless, `The exception to ${requirement.id}`)
    }
  } else {
    unique(policy.outcomes.map(({ id }) => id), 'outcome')
    unique(policy.cases.map(({ id }) => id), 'case')
    const outcomes = new Set(policy.outcomes.map(({ id }) => id))
    for (const item of policy.cases) {
      checkCondition(item.condition, `The case ${item.id}`)
      if (!outcomes.has(item.outcome)) problems.push(`The case ${item.id} ends in ${JSON.stringify(String(item.outcome))}, which is not one of its outcomes.`)
    }
    if (policy.otherwise !== undefined && !outcomes.has(policy.otherwise)) {
      problems.push(`Otherwise it ends in ${JSON.stringify(String(policy.otherwise))}, which is not one of its outcomes.`)
    }
  }
  for (const example of policy.examples) {
    if (!isId(example.id)) problems.push(`${JSON.stringify(String(example.id))} is not a name for an example.`)
  }
  return problems
}

const assertWritable = (policy: Policy) => {
  const problems = regoProblems(policy)
  if (problems.length > 0) throw new PolicyError(String(policy.id), problems.join(' '))
}

/** Ids, checked again where they become names in a rule. */
const name = (id: Id) => {
  if (!isId(id)) throw new Error(`${JSON.stringify(String(id))} is not a name`)
  return id
}
/** A namespace, as a package keeps it: an id, or a domain, as `11th.garden`. */
const namespaceName = (namespace: Namespace) => {
  if (!isNamespace(namespace)) throw new Error(`${JSON.stringify(String(namespace))} is not a namespace`)
  return namespace
}

/*
 * The rules.
 */

/** The facts a policy's rules read, in the order it lists them. */
export const factsUsed = (policy: DecidingPolicy): Fact[] => {
  const used = new Set(conditionsOf(policy).flatMap(factsIn))
  return policy.facts.filter((fact) => used.has(fact.id))
}

const usesShares = (policy: DecidingPolicy) =>
  conditionsOf(policy).some((condition) => condition.tests.some((test) => 'to' in test && ('share' in test.to || 'less' in test.to)))

const OPERATORS = { 'at-least': '>=', 'more-than': '>', 'at-most': '<=', 'less-than': '<', equals: '==' } as const

/** One test as one Rego expression. Every fact it reads is known by then, so `not` here only ever means no. */
const expression = (test: Test): string => {
  const fact = `facts${field(name(test.fact))}`
  if ('is' in test) return `${fact} == ${test.is ? 'true' : 'false'}`
  if ('among' in test) {
    // One choice is an equality: every fact is known by now, so `!=` is as good as `not … in`.
    if (test.among.length === 1) return `${fact} ${test.not ? '!=' : '=='} "${name(test.among[0])}"`
    const set = `{${test.among.map((id) => `"${name(id)}"`).join(', ')}}`
    return test.not ? `not ${fact} in ${set}` : `${fact} in ${set}`
  }
  const operator = OPERATORS[test.compare]
  const to = test.to
  if ('number' in to) return `${fact} ${operator} ${regoNumber(to.number)}`
  if ('fact' in to) return `${fact} ${operator} facts${field(name(to.fact))}`
  // In hundredths as whole numbers, so that $400 less $299.99 is $100.01 exactly.
  if ('less' in to) return `hundredths(${fact}) ${operator} ${regoNumber(Math.round(to.less.number * 100))} - hundredths(facts${field(name(to.less.fact))})`
  // Cross-multiplied, in hundredths as whole numbers: exact on the boundary,
  // where two-thirds as a decimal never could be.
  const { numerator, denominator, of } = to.share
  return `hundredths(${fact}) * ${regoNumber(denominator)} ${operator} ${regoNumber(numerator)} * hundredths(facts${field(name(of))})`
}

/**
 * A set that has `id` when the condition holds: one body for all of its tests,
 * or one body per test for any of them. Null when it never can.
 *
 * Every rule a package has is named only by words of its own, never by an id
 * of the policy's: a set has its ids as members, and an object as keys. OPA,
 * compiling to WebAssembly, writes each package back with an import of every
 * rule it has, under the last word of its name, and two rules that end in the
 * same word, as `facts.x` and `met.x` would, cannot both be imported.
 */
const holds = (set: string, id: string, condition: Condition): string[][] | null => {
  const head = `${set} contains "${id}"`
  if (condition.tests.length === 0) return condition.match === 'all' ? [[head]] : null
  const expressions = condition.tests.map(expression)
  // On one line where it fits, else in a body of its own.
  const one = (test: string) => (withinWidth(`${head} if ${test}`) ? [`${head} if ${test}`] : [`${head} if {`, ...testLines(test, 1), '}'])
  if (condition.match === 'any') return expressions.map(one)
  if (expressions.length === 1) return [one(expressions[0])]
  return [[`${head} if {`, ...expressions.flatMap((test) => testLines(test, 1)), '}']]
}

/** What a policy's package calls its own rules, and Rego its own words: no other policy can be imported under one of these. */
const TAKEN = new Set([
  ...['decision', 'allow', 'reasons', 'missing', 'facts', 'told', 'met', 'waived', 'terms', 'hundredths', 'told_fact', 'fact_pairs', 'failing', 'reason_words', 'responsibilities', 'agenda'],
  ...['outcome', 'label', 'authority', 'authorities', 'labels', 'first_fit', 'fits', 'statement', 'told_yes_no', 'any_of', 'each_of'],
  ...['input', 'data', 'rego', 'future', 'import', 'package', 'default', 'else', 'every', 'some', 'contains', 'if', 'in', 'not', 'with', 'as', 'true', 'false', 'null'],
])

/** What another policy is called where it is imported: by its id, unless that is a name taken here. */
const importedAs = (id: Id) => (TAKEN.has(ident(id)) ? `policy_${ident(id)}` : ident(id))

/**
 * How a policy is written as Rego. `imports` says, for each policy, the ones
 * in the same handbook it may take a fact's answer from when it is not told,
 * through an import: those that say yes or no, and never one that goes by it
 * in turn, which Rego could not finish. One that only says who would decide,
 * a choice, is never asked for a yes: see `links.ts`. Left out, nothing is
 * imported, and every fact has to be told.
 */
export interface RegoOptions extends EnglishOptions {
  /** The organization's namespace, which its packages are under: see `namespaceOf`. */
  namespace?: Id
  imports?: ReadonlyMap<Id, ReadonlySet<Id>>
  /**
   * The policies as they are kept, by id: each one's package says what it is,
   * for it to be read back (see `sourceLines`). One that is not among them, as
   * one the app puts together, says nothing of the kind. Left out, every
   * policy says what it is as it was given.
   */
  own?: Readonly<Record<Id, Policy>>
  /** The standard each policy fills, by its id: said in its decision's annotations, for whatever asks the standard. See `standards.ts`. */
  standards?: ReadonlyMap<Id, string>
  /** The standard agreements each policy is a clause of, by its id, and what the clause is asked as in each. */
  clauses?: ReadonlyMap<Id, Record<string, string[]>>
  /** Whose the task each policy makes somebody's is, by its id: kept in its package, for procedure's own policies to put together. */
  responsibilities?: ReadonlyMap<Id, Record<Id, Record<string, string>>>
  /** What each policy puts before a meeting by itself, by its id: kept in its package in the same way. See `the-year.ts`. */
  agendas?: ReadonlyMap<Id, readonly Business[]>
  /** Who a bundle of several organizations' documents asks these as, where it is one: their first tenant (see `Organization.tenants`). */
  tenant?: string
}

/** What a handbook's policies are written with. */
export const regoOptions = (handbook: Pick<Handbook, 'organization' | 'policies'> & Partial<Pick<Handbook, 'pnp'>>): RegoOptions => {
  const { policies } = handbook
  const linked = new Map(
    Object.values(policies).map((policy): [Id, Id[]] => [
      policy.id,
      decides(policy)
        ? factsUsed(policy).flatMap((fact) =>
            fact.type === 'yes-no' && fact.policy && fact.policy !== policy.id && Object.hasOwn(policies, fact.policy) && policies[fact.policy].kind === 'permission' ? [fact.policy] : []
          )
        : [],
    ])
  )
  const reaches = (from: Id, to: Id): boolean => {
    const seen = new Set<Id>()
    const next = [from]
    while (next.length > 0) {
      const at = next.pop()!
      if (at === to) return true
      if (seen.has(at)) continue
      seen.add(at)
      next.push(...(linked.get(at) ?? []))
    }
    return false
  }
  const imports = new Map([...linked].map(([id, to]) => [id, new Set(to.filter((other) => !reaches(other, id)))]))
  const standards = new Map([...standardsIn({ policies })].map(([standard, policy]) => [policy.id, standard]))
  // A clause of a standard agreement says which, and as what it is asked there.
  const clauses = new Map<Id, Record<string, string[]>>()
  if (handbook.pnp) {
    for (const [agreement, { clauses: asked }] of agreementsIn({ policies, pnp: handbook.pnp })) {
      for (const [as, id] of asked) {
        const of = clauses.get(id) ?? {}
        of[agreement] = [...(of[agreement] ?? []), as]
        clauses.set(id, of)
      }
    }
  }
  const tenant = handbook.organization.tenants?.[0]
  return { currency: handbook.organization.currency, namespace: namespaceOf(handbook.organization), imports, own: policies, standards, ...(clauses.size > 0 ? { clauses } : {}), ...(tenant ? { tenant } : {}) }
}

/** The fact's policy, where it is one the fact can be taken from. */
const answeredBy = (fact: Fact, own: Id, { imports }: RegoOptions): Id | undefined =>
  fact.type === 'yes-no' && fact.policy && imports?.get(own)?.has(fact.policy) ? fact.policy : undefined

/** The policies a deciding policy goes by, for the facts they answer that it reads: see `links.ts`. */
const linkedIn = (policy: DecidingPolicy, options: RegoOptions): Id[] => [
  ...new Set(factsUsed(policy).flatMap((fact) => answeredBy(fact, policy.id, options) ?? [])),
]

/** `import data.handbook.policies.<id>`, for each policy it goes by. */
const importsOf = (policy: DecidingPolicy, options: RegoOptions): string[] =>
  linkedIn(policy, options).map((id) => `import data.${packageFor(namespaceName(options.namespace ?? UNNAMED), name(id))}${importedAs(id) === id ? '' : ` as ${importedAs(id)}`}`)

const typeCheck = (fact: Fact): string[] => {
  const value = `input.facts${field(name(fact.id))}`
  const head = `told_fact("${name(fact.id)}") := ${value}`
  const checked = (check: string) => (withinWidth(`${head} if ${check}`) ? [`${head} if ${check}`] : [`${head} if {`, ...testLines(check, 1), '}'])
  if (fact.type === 'yes-no') return checked(`is_boolean(${value})`)
  if (fact.type === 'number' || fact.type === 'money') return checked(`is_number(${value})`)
  const among = fact.choices.length === 1 ? `${value} == "${name(fact.choices[0].id)}"` : `${value} in {${fact.choices.map(({ id }) => `"${name(id)}"`).join(', ')}}`
  return [`${head} if {`, `\tis_string(${value})`, ...testLines(among, 1), '}']
}

/** A yes or no another policy answers, when it was not told: what that policy says, asked with the same facts, once it has every one it needs. */
const linkedFact = (fact: Fact, own: Id, options: RegoOptions): string[] | undefined => {
  const linkedTo = answeredBy(fact, own, options)
  if (fact.type !== 'yes-no' || !linkedTo) return undefined
  const linked = `${importedAs(linkedTo)}.decision`
  return [
    ...comment(`Not told: what ${linkedTo} answers, asked with the same facts, when it has every one it needs.`),
    `fact_pairs contains ["${name(fact.id)}", ${linked}.allow] if {`,
    // Through a rule: `not is_boolean(…)` of a fact never sent is undefined, never true.
    `\tnot told_yes_no("${name(fact.id)}")`,
    `\tcount(${linked}.missing) == 0`,
    '}',
  ]
}

const factNote = (fact: Fact) => {
  if (fact.type === 'yes-no') return `${fact.id}: whether ${fact.label}; true or false`
  if (fact.type === 'choice') return `${fact.id}: ${fact.label}; one of ${fact.choices.map(({ id }) => id).join(', ')}`
  if (fact.type === 'money') return `${fact.id}: ${fact.label}; an amount`
  return `${fact.id}: ${fact.label}; a number${fact.unit ? ` of ${fact.unit}` : ''}`
}

/** What every deciding policy starts with: the facts it was told that it can use, and the ones it is missing. */
const factBlocks = (policy: DecidingPolicy, options: RegoOptions): string[][] => {
  const used = factsUsed(policy)
  if (used.length === 0) return [['# It reads no facts, so none can be missing.', 'missing := []']]
  const ids = used.map(({ id }) => `"${name(id)}"`)
  const missing = comment('Facts it was not told, or not in a form it can use. With any of them, the answer is no.')
  return [
    [
      ...comment(
        'What it was told, each fact only in a form it can use: true or false for a yes or no, a number for a number or an amount, and one of the choices for a choice. Anything else is as good as not told.'
      ),
      ...comment(...used.map(factNote)),
      ...typeCheck(used[0]),
    ],
    ...used.slice(1).map(typeCheck),
    // Each fact as it was told, and, after it, as a policy it goes by answers it: never through a function that reaches
    // into another package, which OPA, compiling to WebAssembly, could not import.
    ids.length === 1
      ? [`fact_pairs contains [${ids[0]}, value] if value := told_fact(${ids[0]})`]
      : ['fact_pairs contains [id, value] if {', ...regoBlock('some id in ', used.map(({ id }) => name(id)), 1), '\tvalue := told_fact(id)', '}'],
    ...used.flatMap((fact) => {
      const linked = linkedFact(fact, policy.id, options)
      return linked ? [linked] : []
    }),
    ['facts[id] := value if some [id, value] in fact_pairs'],
    ['told := object.keys(facts)'],
    ...(linkedIn(policy, options).length > 0 ? [[...comment('Whether a fact was told as true or false.'), 'told_yes_no(id) if is_boolean(input.facts[id])']] : []),
    ...(ids.length === 1
      ? [[...missing, 'default missing := []'], [`missing := [${ids[0]}] if not ${ids[0]} in told`]]
      : [
          [
            ...missing,
            ...(withinWidth(`missing := [id | some id in [${ids.join(', ')}]; not id in told]`)
              ? [`missing := [id | some id in [${ids.join(', ')}]; not id in told]`]
              : ['missing := [id |', ...regoBlock('some id in ', used.map(({ id }) => name(id)), 1), '\tnot id in told', ']']),
          ],
        ]),
    ...(usesShares(policy)
      ? [[...comment('A number in hundredths, as a whole number, so that a share of it is compared exactly.'), 'hundredths(x) := round(x * 100)']]
      : []),
  ]
}

const termsOf = (policy: Policy) => (policy.terms?.length ? { terms: policy.terms.map(({ id }) => id) } : {})

const custom = (policy: DecidingPolicy, { standards, clauses }: RegoOptions) => {
  const facts = factsUsed(policy)
  return {
    kind: policy.kind,
    topic: policy.topic,
    facts: facts.map(({ id }) => id),
    answered_by: Object.fromEntries(facts.flatMap((fact) => (fact.type === 'yes-no' && fact.policy ? [[fact.id, fact.policy]] : []))),
    ...termsOf(policy),
    ...(standards?.has(policy.id) ? { standard: standards.get(policy.id) } : {}),
    ...(clauses?.has(policy.id) ? { clause_of: clauses.get(policy.id) } : {}),
    ...(policy.bindsFollowers ? { binds_followers: true } : {}),
  }
}

/** A term's value as Rego. */
const termLiteral = (term: Term): string => {
  const value = termValue(term)
  if (Array.isArray(value)) return `[${value.map(regoString).join(', ')}]`
  if (typeof value === 'object') return 'numerator' in value ? `{"numerator": ${regoNumber(value.numerator)}, "denominator": ${regoNumber(value.denominator)}, "at-least": ${value['at-least']}}` : regoValue(value)
  return typeof value === 'number' ? regoNumber(value) : typeof value === 'string' ? regoString(value) : String(value)
}

/** What a policy settles, each beside what it is, as one object. */
const termBlocks = (policy: Policy): string[][] => {
  if (!policy.terms?.length) return []
  const lines = ['terms := {', ...policy.terms.flatMap((term) => [...comment(term.label || term.id).map((line) => `\t${line}`), `\t"${name(term.id)}": ${termLiteral(term)},`]), '}']
  // Words too long for a line are kept in the METADATA above, as the rest of its words are.
  if (lines.every(withinWidth)) return [[...comment('What it settles.'), ...lines]]
  return [metadataRule('terms', Object.fromEntries(policy.terms.map((term) => [name(term.id), termValue(term)])), ['What it settles.'])]
}

/** `, "terms": terms`, for a policy that has any. */
const withTerms = (policy: Policy) => (policy.terms?.length ? ', "terms": terms' : '')

/** Imports in the order `opa fmt` keeps them: by what is imported, a part at a time, whether after a dot or in brackets. */
export const sortedImports = (lines: string[]): string[] => {
  const parts = (line: string) => [...line.replace(/^import /, '').split(' ')[0].matchAll(/(?:^|\.)([A-Za-z_][A-Za-z0-9_]*)|\["([^"]*)"\]/g)].map(([, bare, quoted]) => bare ?? quoted)
  return [...lines].sort((a, b) => {
    const [pa, pb] = [parts(a), parts(b)]
    for (let at = 0; at < Math.min(pa.length, pb.length); at += 1) if (pa[at] !== pb[at]) return pa[at] < pb[at] ? -1 : 1
    return pa.length - pb.length
  })
}

const header = (policy: Policy, options: RegoOptions): string[][] => {
  const kept = options.own ? (Object.hasOwn(options.own, policy.id) ? options.own[policy.id] : undefined) : policy
  return [
    [...metadata({ title: policy.title || policy.id, description: policy.purpose }), ...(kept ? sourceLines(kept) : []), `package ${packageFor(namespaceName(options.namespace ?? UNNAMED), name(policy.id))}`],
    sortedImports(['import rego.v1', ...(decides(policy) ? importsOf(policy, options) : [])]),
  ]
}

const permissionRego = (policy: PermissionPolicy, options: RegoOptions): string[][] => {
  const blocks: string[][] = [
    ...header(policy, options),
    [
      ...metadata({ title: policy.title || policy.id, description: policyText(policy, options), entrypoint: true, custom: custom(policy, options) }),
      `decision := {"allow": allow, "reasons": reasons, "missing": missing${withTerms(policy)}}`,
    ],
    ...termBlocks(policy),
    ...factBlocks(policy, options),
    ['default allow := false'],
    [...comment('Yes only when every fact is known and no requirement stands in the way.'), 'allow if {', '\tcount(missing) == 0', '\tcount(reasons) == 0', '}'],
  ]

  // Every rule's definitions side by side: when each requirement is met, then when each is waived.
  const reasons: Record<string, string> = {}
  const waivers: string[][] = []
  let anyMet = false
  policy.requirements.forEach((requirement, index) => {
    const id = name(requirement.id)
    const met = holds('met', id, requirement.condition)
    const waived = requirement.unless ? holds('waived', id, requirement.unless) : null
    const always = (rules: string[][] | null, condition?: Condition) => rules !== null && condition?.tests.length === 0
    const note = comment(...itemText(policy, id, options))
    // Met or waived whatever the facts: nothing can stand in the way.
    if (always(met, requirement.condition) || always(waived, requirement.unless)) {
      blocks.push([...note, ...comment('Nothing can stand in the way here, so it gives no reason.')])
      return
    }
    if (met) {
      const [first, ...rest] = met
      blocks.push([...note, ...first], ...rest)
      anyMet = true
    } else blocks.push([...note, ...comment('It asks nothing yet, so it is never met.')])
    if (waived) {
      const [first, ...rest] = waived
      waivers.push([...comment(`When (${letterFor(index)}) is not asked.`), ...first], ...rest)
    }
    reasons[id] = reasonFor(requirement, policy, options)
  })
  blocks.push(...waivers)
  if (Object.keys(reasons).length === 0) {
    blocks.push([...comment('No requirement can stand in the way.'), 'reasons := {}'])
    return blocks
  }
  blocks.push(
    [
      ...comment('Once every fact is known, each requirement with a reason that is neither met nor waived stands in the way.'),
      'failing contains id if {',
      '\tcount(missing) == 0',
      '\tsome id, _ in reason_words',
      ...(anyMet ? ['\tnot id in met'] : []),
      ...(waivers.length > 0 ? ['\tnot id in waived'] : []),
      '}',
    ],
    [...comment('What each requirement that stands in the way says.'), 'reasons[id] := reason_words[id] if some id in failing'],
    metadataRule('reason_words', reasons, ['Each requirement’s reason, in words.'])
  )
  return blocks
}

const choiceRego = (policy: ChoicePolicy, options: RegoOptions): string[][] => {
  // Whose each answer is, where an answer is somebody.
  const roles = policy.outcomes.some(({ authority }) => authority)
  // Or several, any of whom may: see `left-to.ts`.
  const several = policy.outcomes.flatMap(({ id, anyOf }: Outcome): [Id, string[]][] => (anyOf ? [[name(id), anyOf]] : []))
  const blocks: string[][] = [
    ...header(policy, options),
    [
      ...metadata({ title: policy.title || policy.id, description: policyText(policy, options), entrypoint: true, custom: custom(policy, options) }),
      `decision := {"outcome": outcome, "label": label, "missing": missing${roles ? ', "authority": authority' : ''}${several.length > 0 ? ', "any_of": any_of' : ''}${withTerms(policy)}}`,
    ],
    ...termBlocks(policy),
    ...factBlocks(policy, options),
  ]

  // The chain the answer is taken from, in order: a case that may fit, or one
  // that always does, which ends it.
  const chain: Array<{ outcome: Id; when?: Id }> = []
  let ending: 'always' | 'otherwise' | 'none' = 'none'
  for (const item of policy.cases) {
    const id = name(item.id)
    const note = comment(...itemText(policy, id, options))
    if (ending === 'always') {
      blocks.push([...note, ...comment('Never reached: a case before it always fits.')])
      continue
    }
    const fits = holds('fits', id, item.condition)
    if (fits === null) {
      blocks.push([...note, ...comment('It asks nothing yet, so it never fits.')])
      continue
    }
    if (item.condition.tests.length === 0) {
      blocks.push([...note, ...comment('It asks nothing yet, so it always fits.')])
      chain.push({ outcome: item.outcome })
      ending = 'always'
      continue
    }
    blocks.push([...note, ...fits[0]], ...fits.slice(1))
    chain.push({ outcome: item.outcome, when: id })
  }
  if (policy.otherwise && ending === 'none') {
    chain.push({ outcome: policy.otherwise })
    ending = 'otherwise'
  }

  if (chain.length === 0) {
    blocks.push([...comment('Nothing can fit, so there is never an answer.'), 'outcome := null'], ['label := null'], ...(roles ? [['authority := null']] : []), ...(several.length > 0 ? [['any_of := null']] : []))
    return blocks
  }
  const lines = comment(
    ending === 'otherwise'
      ? 'The first case that fits is the answer, and otherwise the last.'
      : ending === 'always'
        ? 'The first case that fits is the answer; the last always does.'
        : 'The first case that fits is the answer; when none does, there is none.'
  )
  // What always fits, after cases that may, is the default.
  const fallback = chain.length > 1 && chain.at(-1)!.when === undefined ? chain.pop() : undefined
  chain.forEach(({ outcome, when }, index) => {
    const value = `"${name(outcome)}"`
    const start = index === 0 ? `first_fit := ${value}` : `} else := ${value}`
    lines.push(when ? `${start} if {` : start)
    if (when) lines.push(`\t"${when}" in fits`)
  })
  if (chain.at(-1)?.when !== undefined) lines.push('}')
  blocks.push(
    ...(fallback ? [[`default first_fit := "${name(fallback.outcome)}"`]] : []),
    lines,
    ['default outcome := null'],
    [...comment('No answer while a fact is missing.'), 'outcome := first_fit if count(missing) == 0'],
    ['default label := null'],
    ['label := labels[outcome]'],
    dataRule('labels', Object.fromEntries(policy.outcomes.map(({ id, label }) => [name(id), label])), ['What each outcome is called.'])
  )
  if (roles) {
    blocks.push(
      ['default authority := null'],
      ['authority := authorities[outcome]'],
      dataRule('authorities', Object.fromEntries(policy.outcomes.flatMap(({ id, authority }) => (authority ? [[name(id), authority]] : []))), [
        'The role that has the authority, for each that is one: the name it is assigned by. Or the policy that says.',
      ])
    )
  }
  if (several.length > 0) {
    blocks.push(['default any_of := null'], ['any_of := each_of[outcome]'], dataRule('each_of', Object.fromEntries(several), ['Each role, for an answer that is not one: whoever has any of them may. None, where its words are nobody the documents know.']))
  }
  return blocks
}

/**
 * What a form is made of, and whether it is filled in: the same whichever form
 * it is, since each question says how it is answered. An answer is told by the
 * question's id: words, `yes` or `no`, the id of an option, or a list of them.
 */
const formBlocks = (policy: FormPolicy, options: RegoOptions): string[][] => [
  dataRule('form', partsOfForm(policy, options), ['The form, from the top of the page to its foot.']),
  [
    ...comment('The questions that need an answer and have none, of those that are asked.'),
    'unanswered contains id if {',
    '\tsome id, question in terms',
    '\tquestion.required',
    '\tis_asked(question)',
    '\tnot id in answered',
    '}',
  ],
  ['is_asked(question) if not question.when'],
  ['is_asked(question) if input.facts[question.when.question] in question.when.is'],
  [...comment('The questions that have one, each as it is answered.'), 'answered contains id if {', '\tsome id, question in terms', '\tis_answer(question, input.facts[id])', '}'],
  ['is_answer(question, said) if {', '\tquestion.answer in {"line", "paragraph", "phone", "address"}', '\tis_string(said)', '\tsaid != ""', '}'],
  ['is_answer(question, said) if {', '\tquestion.answer == "yes-no"', '\tsaid in {"yes", "no"}', '}'],
  ['is_answer(question, "yes") if question.answer == "agree"'],
  ['is_answer(question, said) if {', '\tquestion.answer == "one"', '\tsome option in question.options', '\toption.id == said', '}'],
  ['is_answer(question, said) if {', '\tquestion.answer == "several"', '\tsome option in question.options', '\toption.id in said', '}'],
]

const statementRego = (policy: StatementPolicy, options: RegoOptions): string[][] => {
  const words = policyText(policy, options)
  const asks = isForm(policy)
  const colors = colorsOf(policy)
  return [
    ...header(policy, options),
    [
      ...metadata({ title: policy.title || policy.id, description: words, entrypoint: true, custom: { kind: 'statement', topic: policy.topic, ...termsOf(policy), ...(options.standards?.has(policy.id) ? { standard: options.standards.get(policy.id) } : {}), ...(options.clauses?.has(policy.id) ? { clause_of: options.clauses.get(policy.id) } : {}), ...(policy.bindsFollowers ? { binds_followers: true } : {}), ...(policy.binds ? { binds: policy.binds.who } : {}) } }),
      asks ? 'decision := {"statement": statement, "terms": terms, "form": form, "unanswered": unanswered}' : `decision := {"statement": statement, "terms": terms${colors ? ', "colors": colors' : ''}}`,
    ],
    wordsRule('statement', words, ['What it says, in words.']),
    ...(policy.terms?.length ? termBlocks(policy) : [[...comment('It settles nothing a program could read by itself: only its words.'), 'terms := {}']]),
    // By the month or the year too, and yet no routine: for procedure's own policies, which look through every schedule for one.
    ...(saysHowDuesArePaid(policy) && policy.terms?.some(({ type }) => type === 'schedule') ? [[...comment('Its schedules are ways to pay, and no routines: nobody carries them out.'), 'ways_to_pay := true']] : []),
    ...(colors ? [dataRule('colors', colors, ['Each role that has a color, in the order in which they count: somebody with two of them has the first.'])] : []),
    ...(asks ? formBlocks(policy, options) : []),
  ]
}

const render = (blocks: string[][]) => `${blocks.map((lines) => lines.join('\n')).join('\n\n')}\n`

/** A policy's package. Throws `PolicyError` when it cannot be written as rules. */
export const policyToRego = (policy: Policy, options: RegoOptions): string => {
  assertWritable(policy)
  const blocks = policy.kind === 'statement' ? statementRego(policy, options) : policy.kind === 'permission' ? permissionRego(policy, options) : choiceRego(policy, options)
  // Whose the task it makes somebody's is, for procedure's own policies to put together with the rest.
  const responsible = options.responsibilities?.get(policy.id)
  if (responsible) blocks.push(dataRule('responsibilities', responsible, ['Whose the task it makes somebody’s is: see org.fairgarden.authorities.policies.responsibilities.']))
  // And what it puts before a meeting by itself.
  const agenda = options.agendas?.get(policy.id)
  if (agenda) blocks.push(dataRule('agenda', { title: policy.title || policy.id, lines: agenda }, ['What it puts before a meeting by itself: see org.fairgarden.meetings.policies["recurring-business"].']))
  // Words are as long as they are: a form that asks much, and says much on the way. A rule that long is another matter.
  return policy.kind === 'statement' ? longAsItIs(render(blocks)) : render(blocks)
}

/** From how many lines Regal would have a file be two. */
const LONG = 500

/** A file that is as long as what it keeps, as a group's answers or its words: there is nowhere else for any of it to be. */
export const longAsItIs = (text: string): string => (text.split('\n').length > LONG ? text.replace(/^(package \S+)$/m, '$1 # regal ignore:file-length') : text)

/** A plain value as Rego, its keys in order. */
export const regoValue = (value: unknown): string => {
  if (typeof value === 'string') return regoString(value)
  if (Array.isArray(value)) return `[${value.map(regoValue).join(', ')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, inner]) => inner !== undefined).map(([key, inner]) => `${regoString(key)}: ${regoValue(inner)}`).join(', ')}}`
  if (typeof value === 'number') return regoNumber(value)
  return String(value ?? null)
}

/*
 * Rego that keeps to its width, as Regal reads it: a line is at most
 * CODE_WIDTH long, a tab counted as four.
 */

export const CODE_WIDTH = 120

const withinWidth = (line: string) => line.replaceAll('\t', '    ').length <= CODE_WIDTH

/**
 * `head` and a value, with `tail` after it, at `depth` tabs: on one line
 * where it fits, else an object or list a part a line, as `opa fmt` keeps it.
 */
export const regoBlock = (head: string, value: unknown, depth: number, tail = ''): string[] => {
  const indent = '\t'.repeat(depth)
  const one = `${indent}${head}${regoValue(value)}${tail}`
  const parts = Array.isArray(value) ? value.map((item): [string, unknown] => ['', item]) : value && typeof value === 'object' ? Object.entries(value).filter(([, inner]) => inner !== undefined).map(([key, inner]): [string, unknown] => [`${regoString(key)}: `, inner]) : []
  if (withinWidth(one) || parts.length === 0) return [one]
  const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}']
  return [`${indent}${head}${open}`, ...parts.flatMap(([key, inner]) => regoBlock(key, inner, depth + 1, ',')), `${indent}${close}${tail}`]
}

/**
 * A test's lines at `depth` tabs: as it is where it fits, else, where it asks
 * whether something is in a set, the set a member a line.
 */
const testLines = (test: string, depth: number): string[] => {
  const indent = '\t'.repeat(depth)
  const among = /^(.* in )\{(.*)\}$/.exec(test)
  if (withinWidth(`${indent}${test}`) || !among) return [`${indent}${test}`]
  return [`${indent}${among[1]}{`, ...among[2].split(', ').map((member) => `${indent}\t${member},`), `${indent}}`]
}

/**
 * A rule whose value is data with words in it, kept in the METADATA above
 * it, where YAML wraps them to the width as Markdown would, for the rule to
 * read: `rego.metadata.rule()`, which opa reads as it compiles.
 */
export const metadataRule = (name: string, value: unknown, about: string[] = []): string[] => [
  ...comment(...about),
  '# METADATA',
  '# custom:',
  ...yamlEntry(name, value, 1),
  `${name} := said.custom.${name} if said := rego.metadata.rule()`,
]

/** A rule whose value is data: written as it is where every line of it fits, else kept in the METADATA above it. */
export const dataRule = (name: string, value: unknown, about: string[] = []): string[] => {
  const lines = regoBlock(`${name} := `, value, 0)
  return lines.every(withinWidth) ? [...comment(...about), ...lines] : metadataRule(name, value, about)
}

/** A rule whose value is a body of words, kept in the METADATA above it: see `metadataRule`. */
export const wordsRule = (name: string, words: string, about: string[] = []): string[] => [
  ...comment(...about),
  '# METADATA',
  ...yamlWords('description', words, 0),
  `${name} := said.description if said := rego.metadata.rule()`,
]

/*
 * Its examples, as tests an auditor can run with `opa test`.
 */

const factLiteral = (value: unknown) => {
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number') return Number.isFinite(value) ? regoNumber(value) : 'null'
  if (typeof value === 'string') return regoString(value)
  return 'null'
}

const expectation = (policy: DecidingPolicy, example: DecidingPolicy['examples'][number]): { note: string; checks: string[] } => {
  if (policy.kind === 'choice') {
    const { outcome } = example.expect as { outcome: Id }
    const label = policy.outcomes.find(({ id }) => id === outcome)?.label ?? outcome
    return { note: `The answer should be ${label}.`, checks: [`answer.outcome == ${regoString(outcome)}`] }
  }
  const { allow, because } = example.expect as { allow: boolean; because?: Id[] }
  if (allow) return { note: 'The answer should be yes.', checks: ['answer.allow == true'] }
  const checks = ['answer.allow == false', 'answer.missing == []']
  if (!because) return { note: 'The answer should be no.', checks }
  const set = because.length === 0 ? 'set()' : `{${[...new Set(because)].sort().map(regoString).join(', ')}}`
  checks.push(`object.keys(answer.reasons) == ${set}`)
  // A rule with one requirement does not letter it: its no can only be that one.
  if (policy.requirements.length === 1) return { note: 'The answer should be no.', checks }
  const letters = because.map((id) => {
    const index = policy.requirements.findIndex((requirement) => requirement.id === id)
    return index >= 0 ? `(${letterFor(index)})` : String(id)
  })
  return { note: `The answer should be no, because of ${letters.join(', ') || 'nothing'}.`, checks }
}

/**
 * Where else a policy is asked, in what follows these documents: the standard
 * it answers, where it binds those that follow them, and the agreement it is
 * a clause of, which always does, with what it is asked as there. Whose
 * something is, which procedure's own policies answer, is not among them.
 */
const askedElsewhere = (policy: Policy, options: RegoOptions): Array<{ alias: string; pkg: string; clause?: string; what: string; suffix: string }> => {
  const standard = options.standards?.get(policy.id)
  const [clause] = Object.entries(options.clauses?.get(policy.id) ?? {})
  return [
    // A standard it answers for this organization alone is no other's to keep.
    ...(standard && policy.bindsFollowers && !answeredByProcedure(standard) ? [{ alias: 'standard', pkg: packageOfStandard(standard), what: 'the standard it answers', suffix: '' }] : []),
    ...(clause && clause[1][0] ? [{ alias: 'agreement', pkg: packageOfStandard(clause[0]), clause: clause[1][0], what: 'the agreement it is a clause of', suffix: '_in_the_agreement' }] : []),
  ]
}

const hasTests = (policy: Policy, options: RegoOptions): boolean => decides(policy) || (askedElsewhere(policy, options).length > 0 && (policy.terms?.length ?? 0) > 0)

/** Whether there are tests beside a policy's rules: see `policyTestRego`. */
export const isTested = (handbook: Handbook, id: Id): boolean => hasTests(handbook.policies[id], regoOptions(handbook))

/**
 * A `_test` package with a `test_` rule for each of a policy's examples; and,
 * where it answers a standard or is a clause of an agreement, tests that what
 * it refuses, who it says decides, and what it settles still stand there, as
 * every organization that follows these documents adds to it: `fg-policy
 * test` runs them again on top of each. Each holds wherever the standard is
 * asked; where the build wrote no package for it, as in procedure's own
 * compile, there is nothing for it to hold for. Undefined for a policy with
 * nothing to test.
 */
export const policyTestRego = (policy: Policy, options: RegoOptions): string | undefined => {
  assertWritable(policy)
  const id = name(policy.id)
  const elsewhere = askedElsewhere(policy, options)
  const deciding = decides(policy) ? policy : undefined
  if (!hasTests(policy, options)) return undefined
  const blocks: string[][] = [
    [
      ...comment(
        deciding
          ? `The examples of ${policy.title || id}, as tests: opa test shows whether the rules give the answers the organization says they should.`
          : `What ${policy.title || id} settles, as tests: opa test shows it still stands where it is asked.`
      ),
      `package ${testPackageFor(namespaceName(options.namespace ?? UNNAMED), id)}`,
    ],
  ]
  // Imported once the tests are written: only what they ask.
  const importsAt = blocks.length
  const asked = new Set<string>()
  const used = new Set<string>()
  const unique = (wanted: string) => {
    let test = wanted
    for (let n = 2; used.has(test); n += 1) test = `${wanted}_${n}`
    used.add(test)
    return test
  }
  const factsOf = (example: DecidingPolicy['examples'][number]) =>
    deciding!.facts.filter((fact) => Object.hasOwn(example.facts, fact.id)).map((fact) => `"${name(fact.id)}": ${factLiteral(example.facts[fact.id])}`)
  // Asked with these facts: on one line where it fits, else a fact a line, as `opa fmt` keeps it.
  // As whom, too, where it says: a standard several organizations answer in one bundle hears each only for its own tenant.
  const askedWith = (head: string, facts: string[], depth: number, tail = '', as?: string): string[] => {
    const indent = '\t'.repeat(depth)
    const whom = as === undefined ? '' : `, "tenant": ${regoString(as)}`
    const one = `${indent}${head}{"facts": {${facts.join(', ')}}${whom}}${tail}`
    if (withinWidth(one) || facts.length === 0) return [one]
    if (as === undefined) return [`${indent}${head}{"facts": {`, ...facts.map((fact) => `${indent}\t${fact},`), `${indent}}}${tail}`]
    // Two keys, so each on a line of its own.
    return [`${indent}${head}{`, `${indent}\t"facts": {`, ...facts.map((fact) => `${indent}\t\t${fact},`), `${indent}\t},`, `${indent}\t"tenant": ${regoString(as)},`, `${indent}}${tail}`]
  }
  for (const example of deciding?.examples ?? []) {
    const test = unique(`test_${ident(example.id)}`)
    const { note, checks } = expectation(deciding!, example)
    blocks.push([
      ...comment(`Example: ${example.title || example.id}`, ...[situationInEnglish(deciding!, example.facts, options)].filter(Boolean), note),
      '',
      // The example as it is kept, to be read back with the policy: see `folder.ts`.
      '# METADATA',
      `# title: ${yamlString(example.title || example.id)}`,
      '# custom:',
      ...yamlEntry('example', { id: example.id, title: example.title, facts: example.facts, expect: example.expect }, 1),
      `${test} if {`,
      ...askedWith('answer := policy.decision with input as ', factsOf(example), 1),
      ...checks.map((check) => `\t${check}`),
      '}',
    ])
  }

  // What it allows, nothing these documents follow refuses outright in the standard it answers: no organization they follow says no where they say yes.
  const answered = options.standards?.get(policy.id)
  const beneath = deciding?.kind === 'permission' && answered && !answeredByProcedure(answered) ? packageOfStandard(answered) : undefined
  let agrees = false
  for (const example of beneath ? deciding!.examples : []) {
    if ((example.expect as { allow?: boolean }).allow !== true) continue
    agrees = true
    blocks.push([
      ...comment(`What it allows in "${example.title || example.id}", nothing these documents follow refuses outright in the standard it answers.`),
      `${unique(`test_${ident(example.id)}_nothing_beneath_refuses`)} if {`,
      ...askedWith('answers := [answer | answer := standard.decision with input as ', factsOf(example), 1, ']', options.tenant),
      '\tevery answer in answers {',
      '\t\tnot refused_beneath(answer)',
      '\t}',
      '}',
    ])
  }

  // What still stands where else it is asked, whatever follows these documents.
  let approves = false
  let conflicted = false
  for (const { alias, clause, what, suffix } of elsewhere) {
    const told = (facts: string[]) => [...facts, ...(clause ? [`"clause": ${regoString(clause)}`] : [])]
    for (const example of deciding?.examples ?? []) {
      if (deciding!.kind === 'permission' && (example.expect as { allow: boolean }).allow === false) {
        asked.add(alias)
        blocks.push([
          ...comment(`What it refuses in "${example.title || example.id}", ${what} still refuses, whatever an organization that follows these documents adds.`),
          `${unique(`test_${ident(example.id)}_stands${suffix}`)} if {`,
          ...askedWith(`answers := [answer | answer := ${alias}.decision with input as `, told(factsOf(example)), 1, ']'),
          '\tevery answer in answers {',
          '\t\tanswer.allow == false',
          '\t}',
          '}',
        ])
      }
      const outcome = (example.expect as { outcome?: unknown }).outcome
      if (deciding!.kind === 'choice' && typeof outcome === 'string') {
        approves = true
        asked.add(alias)
        blocks.push([
          ...comment(`Who it says decides in "${example.title || example.id}" still decides in ${what}, in turn with whoever an organization that follows these documents says.`),
          `${unique(`test_${ident(example.id)}_stands${suffix}`)} if {`,
          ...askedWith(`answers := [answer | answer := ${alias}.decision with input as `, told(factsOf(example)), 1, ']'),
          '\tevery answer in answers {',
          `\t\tapproves(answer, ${regoString(name(outcome))})`,
          '\t}',
          '}',
        ])
      }
    }
    if (policy.terms?.length) {
      conflicted = true
      asked.add(alias)
      blocks.push([
        ...comment(`What it settles, ${what} still settles, and nothing that follows these documents settles otherwise.`),
        `${unique(`test_its_terms_stand${suffix}`)} if {`,
        ...askedWith(`answers := [answer | answer := ${alias}.decision with input as `, told([]), 1, ']'),
        '\tevery answer in answers {',
        '\t\tnot conflicted(answer)',
        ...regoBlock('every id, value in ', Object.fromEntries(policy.terms.map((term) => [name(term.id), termValue(term)])), 2, ' {'),
        '\t\t\tanswer.terms[id] == value',
        '\t\t}',
        '\t}',
        '}',
      ])
    }
  }
  if (approves) {
    blocks.push(
      [...comment('Whether an answer has this outcome among those who decide: the first, or any after it in turn.'), 'approves(answer, outcome) if answer.outcome == outcome'],
      ['approves(answer, outcome) if {', '\tsome approval in answer.approvals', '\tapproval.outcome == outcome', '}']
    )
  }
  if (conflicted) blocks.push([...comment('Whether something it settles is settled otherwise by an organization that follows these documents.'), 'conflicted(answer) if count(answer.conflicts) > 0'])
  if (agrees) {
    blocks.push(
      [...comment('This policy’s own answer, among those the standard puts together.'), `own := \`${packageFor(namespaceName(options.namespace ?? UNNAMED), id)}.decision\``],
      [
        // Only beside this one: where it is not among them, as where an organization that follows these documents may replace it, nothing is beneath it.
        ...comment('Whether an answer beneath this one, of an organization these documents follow, refuses outright: for what it was told, and not for what it was not.'),
        'refused_beneath(answer) if {',
        '\tsome mine in answer.by',
        '\tmine.by == own',
        '\tsome other in answer.by',
        '\tother.layer < mine.layer',
        '\tother.decision.allow == false',
        '\tnot lacking(other)',
        '}',
      ],
      [...comment('Whether an answer wants facts it was not told.'), 'lacking(other) if count(other.decision.missing) > 0']
    )
  }
  if (blocks.length === importsAt) {
    if (!deciding) return undefined
    blocks.push(comment('It has no examples yet.'))
    return render(blocks)
  }
  blocks.splice(
    importsAt,
    0,
    sortedImports([
      ...(deciding && deciding.examples.length > 0 ? [`import data.${packageFor(namespaceName(options.namespace ?? UNNAMED), id)} as policy`] : []),
      ...elsewhere.filter(({ alias }) => asked.has(alias) || (agrees && alias === 'standard')).map(({ alias, pkg }) => `import data.${pkg} as ${alias}`),
      ...(agrees && !elsewhere.some(({ alias }) => alias === 'standard') ? [`import data.${beneath} as standard`] : []),
      'import rego.v1',
    ])
  )
  return render(blocks)
}

/*
 * A whole handbook.
 */

/** A digest of the rules: the same Rego is the same revision. */
export const revisionOf = (files: RegoFile[]): string => {
  const hash = createHash('sha256')
  for (const { path, text } of files) hash.update(`${path}\0${text}\0`)
  return hash.digest('hex').slice(0, 12)
}

/**
 * Every policy's package and tests, in order of their ids, then a `.manifest`
 * for a bundle: its revision, and the organization's name. Throws
 * `PolicyError` for the first policy that cannot be written.
 */
export const handbookToRego = (handbook: Handbook, { inLayers = false }: { inLayers?: boolean } = {}): RegoFile[] => {
  const files: RegoFile[] = []
  // With whose each task is, which nobody writes: see `authority.ts`.
  const policies = policiesOf(handbook)
  // Whose the task each policy makes somebody's is, beside it.
  const responsibilities = new Map<Id, Record<Id, Record<string, string>>>()
  for (const { id, says, outcome, label, authority, from, marks } of responsibilitiesOf(handbook).tasks) {
    if (from.kind !== 'policies') continue
    responsibilities.set(from.id, { ...responsibilities.get(from.id), [id]: { says, outcome, label, ...(authority ? { authority } : {}), ...marks } })
  }
  const given = regoOptions({ organization: handbook.organization, policies, pnp: handbook.pnp })
  // Built in layers, whose something is is procedure's own policies' to answer, from what each layer keeps: never a policy's here.
  const standards = inLayers ? new Map([...(given.standards ?? [])].filter(([, standard]) => !answeredByProcedure(standard))) : given.standards
  const options = { ...given, standards, own: handbook.policies, responsibilities, agendas: businessOf(handbook) }
  for (const key of Object.keys(policies).sort()) {
    const policy = policies[key]
    if (policy.id !== key) throw new PolicyError(key, `It is kept as ${JSON.stringify(key)} but called ${JSON.stringify(String(policy.id))}.`)
    files.push({ path: policyPath(policy.id), text: policyToRego(policy, options) })
    const tests = policyTestRego(policy, options)
    if (tests !== undefined) files.push({ path: testPath(policy.id), text: tests })
  }
  const manifest = { revision: revisionOf(files), roots: [`handbook/${options.namespace}`], metadata: { organization: handbook.organization.name.toWellFormed() } }
  return [...files, { path: '.manifest', text: `${JSON.stringify(manifest, null, 2)}\n` }]
}
