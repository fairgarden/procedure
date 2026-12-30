import { fillIn, letterFor, policyInEnglish, policyText, situationInEnglish, type EnglishOptions } from './english.ts'
import { decides, type Policy } from './model.ts'
import type { Blockquote, Heading, List, ListItem, PhrasingContent, RootContent } from 'mdast'
import { breakWords } from './breaks.ts'
import { blockquote, heading, headingWith, link, list, markdownOf, paragraph, parseMarkdown, strong, text, textOf, words } from './mdast.ts'
import { anchorOf, IN_MARKDOWN, type InMarkdown } from './rego.ts'

/**
 * The documents' words as Markdown, in two kinds of file: `page.md`, the
 * words as adopted, which are binding, and `comments.md` beside it, which
 * says how a program reads them, and why, and is not (see `pages.ts`).
 *
 * A policy's Rego links to its comments for its longer words: its purpose,
 * notes, and a statement's text, each under a heading of its own there (see
 * `IN_MARKDOWN`), which are read back as they are. The rest of its comments,
 * the rule in plain English and its examples, are written from the policy,
 * and never read.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** A line that Markdown, or this, could take for a heading, or the line under one: kept as words with a backslash before it. */
const HEADING_LIKE = /^( {0,3})(\\*#)/
const RULE_LIKE = /^( {0,3})(\\*([-*_=])(?: *\3){2,} *)$/
/**
 * A web or email address alone in the words, outside a link: written as an
 * autolink, `<financial@example.org>`, which Markdown shows as the address
 * itself, and read back without its brackets. Never inside a link's own
 * address, as `mailto:` or `?to=` puts one.
 */
const BARE_ADDRESS = /(?<![<\[/\w.+@:=-])(?<!\]\()(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"’”]|[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,})(?![\w>@-])/g
const AUTOLINK = /<(https?:\/\/[^\s<>]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,})>/g

/**
 * A reference to another heading of the documents, as they print it: Bylaws §
 * 2.5, Section 2.5, Article 3, Chapter 2, Policy 2.1, P&P § 2.1, Procedure
 * 2.1, or § 2.2.1 or Article III in a document that numbers its own headings.
 * Written as a link to its page, `[Bylaws § 2.5](../voting/page.md)`, where
 * there is one; read back as the words.
 */
export const REFERENCE = /(?<![\w\]\[/§&])(Bylaws §|P\\?&P §|Section|Article|Chapter|Policy|Procedure|§)\s+([0-9]+(?:\.[0-9]+)*|[IVXLC]+\b(?:\.[0-9]+)*)/g
const REFERENCE_LINK = /\[((?:Bylaws §|P\\?&P §|Section|Article|Chapter|Policy|Procedure|§)\s+(?:[0-9]+(?:\.[0-9]+)*|[IVXLC]+(?:\.[0-9]+)*))\]\((?:\.\.?\/)+[^)\s]*page\.md(?:#[a-z0-9-]+)?\)/g

/** What links a reference on a line of words, as `REFERENCE` finds them: see `pagesOf`. */
export type Refer = (line: string) => string

/** A line Markdown could take for an item of a numbered list: its indent, its number, and its mark with any backslashes before it. */
const NUMBERED_LIKE = /^( {0,3})(\d{1,9})(\\*[.)])(?= |$)/

/**
 * Numbered lines of words that Markdown would read as the items of a list
 * starting at neither 0 nor 1, as one that goes on from an earlier list:
 * kept as lines, with a backslash before each mark, as markdownlint numbers
 * every list from 0 or 1 and the words keep their own numbers. Inside a
 * paragraph Markdown starts no such list, and the line is left as it is. A
 * line that has a backslash there already has another put before it.
 */
const numberedLines = (lines: readonly string[]): string[] => {
  // In a list Markdown reads already; and in a run of lines kept as lines.
  let listed = false
  let kept = false
  return lines.map((line, at) => {
    const numbered = NUMBERED_LIKE.exec(line)
    const previous = lines[at - 1]
    if (!numbered) {
      kept = false
      // An empty line, or one under an item, leaves a list as it was; and so does a line right after an item, which Markdown
      // reads as more of its words. A line after an empty one ends it.
      if (line.trim() && !line.startsWith(' ')) listed &&= Boolean(previous?.trim())
      return line
    }
    const [lead, indent, number, mark] = numbered
    const escaped = mark.startsWith('\\')
    if (!escaped && (listed || Number(number) <= 1)) {
      listed = true
      return line
    }
    // Where Markdown would start a list with it: first, after an empty line, or after a line kept as one.
    if (!escaped && previous?.trim() && !kept) return line
    kept = true
    return `${indent}${number}\\${mark}${line.slice(lead.length)}`
  })
}

export const escapeMarkdown = (text: string): string =>
  numberedLines(
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(HEADING_LIKE, '$1\\$2').replace(RULE_LIKE, '$1\\$2').replace(BARE_ADDRESS, '<$1>'))
  ).join('\n')
const escape = escapeMarkdown
export const unescapeMarkdown = (text: string): string =>
  text
    .split('\n')
    .map((line) =>
      line
        .replace(/^( {0,3})\\(\\*#)/, '$1$2')
        .replace(/^( {0,3})\\(\\*([-*_=])(?: *\3){2,} *)$/, '$1$2')
        .replace(/^( {0,3})(\d{1,9})\\(\\*[.)])(?= |$)/, '$1$2$3')
        .replace(AUTOLINK, '$1')
        .replace(REFERENCE_LINK, '$1')
    )
    .join('\n')
const unescape = unescapeMarkdown

/*
 * Words that keep to a width, as Markdown reads them: a line break inside a
 * paragraph is a space, and a line break the words themselves have is a
 * backslash at the end of its line, as CommonMark breaks one. So each line
 * is short, and the words read back exactly as they were.
 */

/** How long a line of words is at most, where it can be broken. */
export const MARKDOWN_WIDTH = 80

/** What starts a list item, or an item of a policy's rule, as `(a) `: a line under one is indented as far. */
const MARKER = /^( *)((?:[-*+]|\d+[.)]|\([a-z0-9]+\)) )?/

/**
 * Whether a line may start with this word, and the rest of the line after
 * it: any word but one CommonMark could take for the start of something
 * else, a list's marker, a heading, a quote, a fence, a rule, HTML, a table
 * or a link's definition.
 */
const canStart = (word: string, rest: string) =>
  !/^[#>\-+=|<~_]/.test(word) &&
  !/^\p{N}{1,9}[.)]$/u.test(word) &&
  !/^\*(?!\*[^*\s])/.test(word) &&
  !word.startsWith('```') &&
  !(word.startsWith('[') && /^\[(?:\\.|[^\]\\])*\]:/.test(rest))

/** A link whose words are short enough to keep on one line. */
const SHORT_LINK = /\[(?:\\.|[^\]\\]){1,23}\]\([^)\s]*\)/g

/**
 * A line's words: split at each single space between two of them, inside a
 * link's words too, where a line break reads as a space as it does anywhere
 * else in a paragraph. Where it goes, `(./page.md)`, has no spaces, and stays
 * with the last of them.
 */
const wordsOf = (line: string): string[] => {
  // A short link's words stay together, as a reference does: [Section 4.4](…).
  const kept = [...line.matchAll(SHORT_LINK)].map(({ index }) => [index, index + line.slice(index).indexOf(']')] as const)
  const words: string[] = []
  let start = 0
  for (let at = 1; at < line.length - 1; at += 1) {
    if (line[at] !== ' ' || line[at - 1] === ' ' || line[at + 1] === ' ' || kept.some(([from, to]) => at > from && at < to)) continue
    words.push(line.slice(start, at))
    start = at + 1
  }
  return [...words, line.slice(start)]
}

/**
 * A line of words, broken where it is too long: only at a single space
 * between two words, which reads back as that space, and only before a word
 * a line may start with; where it reads best, as `breakWords` finds it. The
 * lines after the first are indented under an item's marker, where it has
 * one.
 */
export const wrapLine = (line: string, width = MARKDOWN_WIDTH): string[] => {
  if (line.length <= width) return [line]
  const [lead] = MARKER.exec(line)!
  const words = wordsOf(line.slice(lead.length))
  return breakWords(words, width, lead, ' '.repeat(lead.length), (at) => canStart(words[at], words.slice(at).join(' ')))
}

/** A line that starts a list, after a paragraph as well: a bullet, or the first of a numbered list. */
const OPENS_LIST = /^( {0,3})(?:[-*+]|1[.)]) +\S/
const ITEM_LINE = /^ *(?:[-*+]|\d{1,9}[.)])(?: |$)/

/**
 * A list that follows a line of a paragraph, as Markdown would start one
 * anyway: with an empty line before it, as a list reads more plainly, and its
 * items at the margin, where they are the same list. A line after an item is
 * that item's, and is left alone.
 */
const spacedLists = (lines: readonly string[]): string[] => {
  const out: string[] = []
  let dedent = 0
  let inList = false
  let fenced = false
  for (const line of lines) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) fenced = !fenced
    const opens = fenced ? null : OPENS_LIST.exec(line)
    const previous = out.at(-1)
    if (opens && !inList && previous?.trim() && !/^ |^>/.test(previous)) {
      out.push('')
      dedent = opens[1].length
    } else if (!line.trim() || (!line.startsWith(' ') && !ITEM_LINE.test(line)) || /^ */.exec(line)![0].length < dedent) dedent = 0
    if (!line.trim()) inList = false
    else if (!fenced && ITEM_LINE.test(line)) inList = true
    out.push(dedent && line.startsWith(' '.repeat(dedent)) ? line.slice(dedent) : line)
  }
  return out
}

/** The same lines without the empty line `spacedLists` puts before a list that follows a line of a paragraph: as the words have it. */
const unspacedLists = (lines: readonly string[]): string[] => {
  let inList = false
  let fenced = false
  return lines.filter((line, at) => {
    if (/^ {0,3}(?:```|~~~)/.test(line)) fenced = !fenced
    const previous = lines[at - 1]
    const next = lines[at + 1]
    const spacing = !fenced && !line.trim() && !inList && previous?.trim() && !/^ |^>/.test(previous) && next !== undefined && OPENS_LIST.test(next)
    if (!line.trim()) inList = false
    else if (!fenced && ITEM_LINE.test(line)) inList = true
    return !spacing
  })
}

/** Words as they read back: without an empty line before a list that follows a paragraph, which Markdown reads the same way. */
export const asWords = (text: string): string => unspacedLists(text.split('\n')).join('\n')

/** A line's backslashes at its end, doubled: so the one that breaks a line is never taken for one of the words'. */
const doubled = (line: string) => line.replace(/\\+$/, (run) => run + run)

/**
 * Words as Markdown, escaped and wrapped to the width: read back exactly by
 * `unwrapMarkdown`.
 */
/** A line Markdown starts anew whatever comes before it, a list's item or a quote: a line break before it is the words' own. */
const STARTS_ANEW = /^\s*(?:(?:[-*+]|\d{1,9}[.)])(?: |$)|>)/
/** Whether words start with a line Markdown starts anew. */
export const startsAnew = (text: string) => STARTS_ANEW.test(escapeMarkdown(text).split('\n')[0])

/**
 * Whether Markdown breaks the line before `next` by itself, after `line`: a
 * quote; a bulleted item, or the first of a numbered list; and any item of a
 * list it is already in. Anywhere else, inside a paragraph, it breaks a line
 * only at a backslash, and one at the end of a list's item it would show.
 */
const breaksBefore = (line: string, next: string) =>
  /^\s*(?:[-*+] \S|1[.)] \S|>)/.test(next) || (/^\s*\d{1,9}[.)] \S/.test(next) && /^\s*(?:[-*+]|\d{1,9}[.)]) /.test(line))

export const wrapMarkdown = (text: string, width = MARKDOWN_WIDTH, refer?: Refer): string => {
  const lines = spacedLists(escapeMarkdown(text).split('\n')).map((line) => (refer ? refer(line) : line))
  return lines
    .flatMap((line, index) => {
      // A line break of the words' own, between two lines of them, is a backslash, with room left for it; an empty line is one
      // already, and so is a line Markdown starts anew.
      const breaks = Boolean(line && lines[index + 1] && !breaksBefore(line, lines[index + 1]))
      const wrapped = line ? wrapLine(line, breaks ? width - 1 : width).map(doubled) : ['']
      if (breaks) wrapped[wrapped.length - 1] += '\\'
      return wrapped
    })
    .join('\n')
}

/**
 * The words that Markdown wraps: a line break inside a paragraph is a space,
 * and the indent of the line after it, which only wrapping puts there, is
 * none; a backslash at the end of a line, an empty line, or a line Markdown
 * starts anew, which wrapping never makes, keeps its break.
 */
export const unwrapMarkdown = (markdown: string): string => {
  const lines = unspacedLists(markdown.split('\n'))
  let words = ''
  let hard = true
  for (const [index, line] of lines.entries()) {
    const run = /\\*$/.exec(line)![0].length
    const content = line.slice(0, line.length - run) + '\\'.repeat(Math.floor(run / 2))
    if (index === 0) words = content
    else if (hard || !line || !lines[index - 1] || STARTS_ANEW.test(line)) words += `\n${content}`
    else words += ` ${content.trimStart()}`
    hard = run % 2 === 1
  }
  return words
}

/** Words read back from Markdown: unwrapped, then unescaped. */
export const readWords = (markdown: string): string => unescapeMarkdown(unwrapMarkdown(markdown))

/**
 * Where the lines of a folder's words already break, by what they say: so
 * that words written again break where they broke before, wherever someone
 * chose to break them, and only words that changed are wrapped by `wrapLine`.
 * The words read back the same either way.
 */
export interface Layouts {
  /** A block of words, as `wrapMarkdown` would write it: by the words. */
  words: Map<string, string>
  /** An item of a list, without its marker and indent: by its Markdown on one line. */
  items: Map<string, string>
  /** Paragraphs on one line that is longer than the width, as `meetsSaid` was written before it was wrapped: each by its words. */
  long: Set<string>
}

/**
 * Whether lines keep to the width as markdownlint has it: each no longer, or
 * longer only by what has no space in it to break at, as an address.
 */
const keepsTo = (raw: string, width: number) => raw.split('\n').every((line) => line.length <= width || !/\s/.test(line.slice(width)))

/** Under the heading of a document's parts, or a part's, that the list after it is them, in order: or alone, where it has none, where they would come. See `pages.ts`. */
export const PARTS = '<!-- parts -->'

/** The node types that are not words: what is between them is. */
const STRUCTURE = new Set(['heading', 'html', 'thematicBreak', 'blockquote', 'definition'])

type Tree = { type: string; ordered?: boolean | null; start?: number | null; children?: unknown[] }
/** Whether Markdown has a numbered list that starts at neither 0 nor 1, as words written before `numberedLines` kept to: written again. */
const numberedAfterOne = (node: Tree): boolean => (node.type === 'list' && Boolean(node.ordered) && (node.start ?? 1) > 1) || ((node.children ?? []) as Tree[]).some(numberedAfterOne)

/** Each block of words in some Markdown, and each item of its lists, as they are laid out there. */
export const layoutsIn = (texts: Iterable<string>): Layouts => {
  const layouts: Layouts = { words: new Map(), items: new Map(), long: new Set() }
  for (const given of texts) {
    const text = given.replace(/\r\n?/g, '\n')
    const tree = parseMarkdown(text)
    // A run of nodes between two that are not words: one block of words.
    let run: RootContent[] = []
    const close = () => {
      if (run.length === 0) return
      const raw = text.slice(run[0].position!.start.offset, run.at(-1)!.position!.end.offset)
      const words = readWords(raw)
      // Kept as it is laid out, where it keeps to the width.
      if (!layouts.words.has(words) && keepsTo(raw, MARKDOWN_WIDTH) && !run.some(numberedAfterOne)) layouts.words.set(words, raw)
      run = []
    }
    let previous: RootContent | undefined
    for (const node of tree.children) {
      // A document's parts are a list of links, not its words.
      const parts = node.type === 'list' && previous?.type === 'html' && previous.value.trim() === PARTS
      previous = node
      if (STRUCTURE.has(node.type) || parts) close()
      else run.push(node)
      // A paragraph is a block of words by itself too, as the lead of a policy's rule.
      if (node.type === 'paragraph') {
        const raw = text.slice(node.position!.start.offset, node.position!.end.offset)
        const words = readWords(raw)
        if (!keepsTo(raw, MARKDOWN_WIDTH)) {
          if (!raw.includes('\n')) layouts.long.add(words)
        } else if (!layouts.words.has(words)) layouts.words.set(words, raw)
      }
    }
    close()
    // Each item of a list, at any depth: its first paragraph, its lines as they would be without the list's indent.
    const visit = (node: { type: string; children?: unknown[] }) => {
      if (node.type === 'listItem') {
        const [first, ...rest] = (node as ListItem).children
        const dedent = (paragraph: RootContent) => {
          const column = paragraph.position!.start.column - 1
          return text
            .slice(paragraph.position!.start.offset, paragraph.position!.end.offset)
            .split('\n')
            .map((line, index) => (index === 0 ? line : line.slice(Math.min(column, /^ */.exec(line)![0].length))))
            .join('\n')
        }
        if (first?.type === 'paragraph') {
          const raw = dedent(first)
          const markdown = unwrapMarkdown(raw)
          if (!layouts.items.has(markdown) && keepsTo(raw, MARKDOWN_WIDTH - (first.position!.start.column - 1))) layouts.items.set(markdown, raw)
        }
        // Words under it, as a step's details: a block of their own.
        for (const block of rest) {
          if (block.type !== 'paragraph') continue
          const raw = dedent(block)
          const words = readWords(raw)
          if (!layouts.words.has(words) && keepsTo(raw, MARKDOWN_WIDTH - (block.position!.start.column - 1))) layouts.words.set(words, raw)
        }
      }
      for (const child of (node.children ?? []) as Array<{ type: string; children?: unknown[] }>) visit(child)
    }
    visit(tree)
  }
  return layouts
}

/** Words as Markdown: as they are laid out already, where they are, else wrapped. */
export const layoutOf = (text: string, layouts?: Layouts, width = MARKDOWN_WIDTH, refer?: Refer): string => {
  // Words that refer to another heading are written again with a link to it, as long as it makes their lines.
  if (refer && escapeMarkdown(text).split('\n').some((line) => refer(line) !== line)) return wrapMarkdown(text, width, refer)
  const kept = layouts?.words.get(text)
  return kept === undefined ? wrapMarkdown(text, width) : tidied(kept)
}

/**
 * Words kept as someone laid them out, as Markdown writes them all now: a
 * list after a paragraph with an empty line before it, and an address alone
 * as an autolink. Their line breaks stay where they are.
 */
export const tidied = (kept: string): string => spacedLists(kept.split('\n').map((line) => line.replace(BARE_ADDRESS, '<$1>'))).join('\n')

/** Markdown that is only to be read, as a list: each line wrapped, and its backslashes as they are. */
export const wrapLines = (markdown: string, width = MARKDOWN_WIDTH): string =>
  markdown
    .split('\n')
    .flatMap((line) => wrapLine(line, width))
    .join('\n')

/**
 * Words with each address alone in them as a link to itself, which
 * remark-stringify writes as an autolink: as `escapeMarkdown` writes one.
 */
const addressed = (node: PhrasingContent): PhrasingContent[] => {
  if (node.type !== 'text') return [node]
  const nodes: PhrasingContent[] = []
  let at = 0
  for (const match of node.value.matchAll(BARE_ADDRESS)) {
    const address = match[1]
    if (match.index > at) nodes.push(text(node.value.slice(at, match.index)))
    nodes.push(link(address.includes('://') ? address : `mailto:${address}`, address))
    at = match.index + address.length
  }
  if (at === 0) return [node]
  if (at < node.value.length) nodes.push(text(node.value.slice(at)))
  return nodes
}

/** Phrasing as Markdown, written by remark-stringify, escaped as it needs: for words a link sits among. */
export const phrasingMarkdown = (...nodes: PhrasingContent[]): string => markdownOf([paragraph(...nodes.flatMap(addressed))]).trimEnd()

/** Words written already as Markdown, as an item of a list `indent` in: as it is laid out already, else wrapped line by line. */
export const item = (markdown: string, indent = 2, layouts?: Layouts) => {
  const kept = layouts?.items.get(markdown)
  return words(kept === undefined ? wrapLines(markdown, MARKDOWN_WIDTH - indent) : tidied(kept))
}

/** What the words are written with: the English, and where their lines break already. */
export type WordsOptions = EnglishOptions & { layouts?: Layouts; refer?: Refer }

/** The policy's words as Markdown: its lead, and each requirement or case as an item, at the depth it has. */
const ruleAsMarkdown = (text: string, layouts?: Layouts, waived?: string): RootContent[] => {
  const [lead, ...rest] = text.split('\n')
  // What lets somebody off all of it is said after the list, and is no item of it.
  const lines = waived === undefined ? rest : rest.slice(0, -1)
  // Each depth of indent one level deeper in the list, however many spaces the words use for it.
  const indents = [...new Set(lines.map((line) => /^ */.exec(line)![0].length))].sort((a, b) => a - b)
  const entries = lines.map((line) => ({ depth: indents.indexOf(/^ */.exec(line)![0].length), text: line.trim() }))
  const nest = (at: typeof entries, depth: number): List | undefined => {
    const items: ListItem['children'][] = []
    for (let i = 0; i < at.length; ) {
      let next = i + 1
      while (next < at.length && at[next].depth > depth) next += 1
      const inner = nest(at.slice(i + 1, next), depth + 1)
      items.push([item(escape(at[i].text), 2 * (depth + 1), layouts), ...(inner ? [inner] : [])])
      i = next
    }
    return items.length > 0 ? list(false, items) : undefined
  }
  const nested = nest(entries, 0)
  const said = (line: string) => words(layouts?.items.get(escape(line)) ?? layouts?.words.get(line) ?? wrapLines(escape(line)))
  return [said(lead), ...(nested ? [nested] : []), ...(waived === undefined ? [] : [said(waived)])]
}

/** A policy in its own words: the rule it sets, or a statement's text with what it settles filled in. What is binding where they are a section's, or its page's. */
export const policyWords = (policy: Policy, options: WordsOptions): RootContent[] =>
  policy.kind === 'statement'
    ? [words(layoutOf(policy.terms?.length ? fillIn(policy.text, policy.terms, options) : policy.text, options.layouts, MARKDOWN_WIDTH, options.refer))]
    : ruleAsMarkdown(policyText(policy, options), options.layouts, waivedIn(policy, options))

const waivedIn = (policy: Policy, options: EnglishOptions): string | undefined => {
  const english = policyInEnglish(policy, options)
  return english.kind === 'permission' ? english.waived : undefined
}

const examplesAsMarkdown = (policy: Policy, options: WordsOptions): List | undefined => {
  if (!decides(policy) || policy.examples.length === 0) return undefined
  const answer = (example: (typeof policy.examples)[number]): string => {
    if (policy.kind === 'choice') {
      const { outcome } = example.expect as { outcome: string }
      return policy.outcomes.find(({ id }) => id === outcome)?.label ?? outcome
    }
    const { allow, because } = example.expect as { allow: boolean; because?: string[] }
    if (allow) return 'yes'
    // A rule with one requirement does not letter it: its no can only be that one.
    if (policy.requirements.length === 1) return 'no'
    const letters = (because ?? []).map((id) => {
      const index = policy.requirements.findIndex((requirement) => requirement.id === id)
      return index >= 0 ? `(${letterFor(index)})` : id
    })
    return letters.length > 0 ? `no, because of ${letters.join(', ')}` : 'no'
  }
  return list(
    false,
    policy.examples.map((example) => [item(phrasingMarkdown(strong(example.title || example.id), text(`: ${[situationInEnglish(policy, example.facts, options), `The answer is ${answer(example)}.`].filter(Boolean).join(' ')}`)), 2, options.layouts)])
  )
}

const part = (title: string, ...body: RootContent[]): RootContent[] => [heading(3, title), ...body]

/** The heading a policy's comments are under, in its folder's `comments.md`. */
export const commentsHeading = (policy: Pick<Policy, 'id' | 'title'>): string => (policy.title || policy.id).replaceAll('\n', ' ')

/**
 * A policy's comments, under a heading of its own: how it reads its words,
 * where they are not its own, and why it is there, what it goes by, its notes
 * and examples. The same policy always writes the same comments. `linkTo`
 * writes a link to another policy, from this file, where the policy goes by
 * one.
 */
export const policyComments = (policy: Policy, options: WordsOptions, { ownWords, linkTo }: { ownWords: boolean; linkTo?: (id: string) => PhrasingContent }): RootContent[] => {
  const kept = (key: InMarkdown) => (policy as Partial<Record<InMarkdown, string>>)[key]
  const nodes: RootContent[] = [heading(2, commentsHeading(policy))]
  // How a program reads them, where the words it is read from are not its own.
  if (!ownWords) nodes.push(...part('How it is read', ...policyWords(policy, options)))
  if (kept('purpose') !== undefined) nodes.push(...part(IN_MARKDOWN.purpose, words(layoutOf(kept('purpose')!, options.layouts, MARKDOWN_WIDTH, options.refer))))
  // A statement's text as it is kept, with what it settles named, not filled in.
  if (policy.kind === 'statement') nodes.push(...part(IN_MARKDOWN.text, words(layoutOf(policy.text, options.layouts, MARKDOWN_WIDTH, options.refer))))
  // What it goes by, where another policy answers one of its facts.
  const goesBy = decides(policy) ? policy.facts.flatMap((fact) => (fact.type === 'yes-no' && fact.policy && fact.policy !== policy.id ? [{ fact, policy: fact.policy }] : [])) : []
  if (goesBy.length > 0 && linkTo) nodes.push(...part('Goes by', list(false, goesBy.map(({ fact, policy: other }) => [item(phrasingMarkdown(linkTo(other), text(`, for whether ${fact.label.replaceAll('\n', ' ')}`)), 2, options.layouts)]))))
  // Where its words leave something for another to set: the policy that sets it, or is kept for it until it is.
  if (policy.setBy?.length && linkTo) nodes.push(...part('Set by', list(false, policy.setBy.map((other) => [item(phrasingMarkdown(linkTo(other)), 2, options.layouts)]))))
  if (kept('notes') !== undefined) nodes.push(...part(IN_MARKDOWN.notes, words(layoutOf(kept('notes')!, options.layouts, MARKDOWN_WIDTH, options.refer))))
  const examples = examplesAsMarkdown(policy, options)
  if (examples) nodes.push(...part('Examples', examples))
  return nodes
}

/** What every `comments.md` starts with, about the page `title` names: that it is not binding, and what is. */
export const notBinding = (): Blockquote =>
  blockquote(
    words(
      [
        '[!NOTE]',
        ...wrapLine(
          `**Not binding.** How a program reads the words, and why. Only the words in ${phrasingMarkdown(link('./page.md', 'page.md'))} are binding, and where these comments say otherwise, page.md governs.`,
          MARKDOWN_WIDTH - 2
        ),
      ].join('\n')
    )
  )

/** A whole `comments.md`, about the page `title` names: its title, that it is not binding, then each block of comments. */
export const commentsFile = (title: string, blocks: RootContent[][]): string =>
  markdownOf([headingWith(1, text('Comments on '), link('./page.md', title)), notBinding(), ...blocks.flat()])

/** The words between two nodes of a page, or from one to its end, read back. */
const between = (text: string, from: RootContent, to: RootContent | undefined) => readWords(text.slice(from.position!.end.offset, to ? to.position!.start.offset : text.length).trim())

/**
 * Each section of a file, by its heading's anchor: the words under it, as
 * they were written, to the next heading of any level. Only the second level
 * names a section; a heading under it ends its words.
 */
export const sectionsOf = (given: string): Map<string, string> => {
  const text = given.replace(/\r\n?/g, '\n')
  const sections = new Map<string, string>()
  const nodes = parseMarkdown(text).children
  const headings = nodes.filter((node): node is Heading => node.type === 'heading')
  headings.forEach((node, index) => {
    if (node.depth === 2) sections.set(anchorOf(textOf(node)), between(text, node, headings[index + 1]))
  })
  return sections
}

/**
 * A comments file's policies, by the anchor of each one's heading: the words
 * under each of its own headings, by their anchors, as they were written.
 * Two policies under the same heading are an error: undefined for its anchor.
 */
export const commentsOf = (given: string): Map<string, Map<string, string> | undefined> => {
  const text = given.replace(/\r\n?/g, '\n')
  const policies = new Map<string, Map<string, string> | undefined>()
  let parts: Map<string, string> | undefined
  const headings = parseMarkdown(text).children.filter((node): node is Heading => node.type === 'heading')
  headings.forEach((node, index) => {
    const anchor = anchorOf(textOf(node))
    if (node.depth === 2) {
      parts = policies.has(anchor) ? undefined : new Map()
      policies.set(anchor, parts)
    } else if (node.depth === 3 && parts && !parts.has(anchor)) parts.set(anchor, between(text, node, headings[index + 1]))
  })
  return policies
}
