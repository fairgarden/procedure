import type { Blockquote, Heading, Html, Link, List, ListItem, Literal, Paragraph, PhrasingContent, Root, RootContent, Strong, Text, ThematicBreak } from 'mdast'
import { toString } from 'mdast-util-to-string'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'

/**
 * The documents' Markdown, written and read with unified: remark-stringify
 * writes each page from a tree of its headings, comments, lists and links,
 * escaping whatever their words would otherwise mean, and remark-parse reads
 * the page back into one.
 *
 * The words of the documents themselves are Markdown already, kept as they
 * were adopted: a `words` node in the tree, which is written as it is, after
 * `wrapMarkdown` has wrapped it (see `markdown.ts`). They are read back from
 * the page's own text, from where remark-parse says they are, and unwrapped:
 * remark-parse would read them as Markdown, which they are, and give back
 * something other than the words.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Words as they are kept: Markdown already, written as they are. */
export interface Words extends Literal {
  type: 'words'
}

declare module 'mdast' {
  interface RootContentMap {
    words: Words
  }
  interface BlockContentMap {
    words: Words
  }
}

const printer = unified().use(remarkStringify, {
  bullet: '-',
  rule: '-',
  listItemIndent: 'one',
  incrementListMarker: true,
  emphasis: '*',
  strong: '*',
  fences: true,
  // A `words` node is written as it is: see above.
  handlers: { words: (node: Words) => node.value } as never,
})
const parser = unified().use(remarkParse)

/** A page, from its tree: each block a blank line from the next, and a line break at its end. */
export const markdownOf = (children: RootContent[]): string => {
  const written = printer.stringify({ type: 'root', children } satisfies Root)
  return `${written.trimEnd()}\n`
}

/** A page's tree, each node with where it is in the page's text. */
export const parseMarkdown = (text: string): Root => parser.parse(text.replace(/\r\n?/g, '\n'))

/** What a heading, a link or anything else says, as plain words. */
export const textOf = (node: Parameters<typeof toString>[0]): string => toString(node)

/** The page's own text a node is written as. */
export const sourceOf = (text: string, node: RootContent): string => text.slice(node.position!.start.offset, node.position!.end.offset)

const said = (value: string): Text => ({ type: 'text', value })

export const heading = (depth: 1 | 2 | 3 | 4 | 5 | 6, title: string): Heading => ({ type: 'heading', depth, children: [said(title)] })
/** A heading with more in it than words, as a link. */
export const headingWith = (depth: 1 | 2 | 3 | 4 | 5 | 6, ...children: PhrasingContent[]): Heading => ({ type: 'heading', depth, children })
export const html = (value: string): Html => ({ type: 'html', value })
export const words = (value: string): Words => ({ type: 'words', value })
export const rule = (): ThematicBreak => ({ type: 'thematicBreak' })
export const text = said
export const strong = (value: string): Strong => ({ type: 'strong', children: [said(value)] })
export const link = (url: string, title: string): Link => ({ type: 'link', url, children: [said(title)] })
export const paragraph = (...children: PhrasingContent[]): Paragraph => ({ type: 'paragraph', children })
export const blockquote = (...children: Blockquote['children']): Blockquote => ({ type: 'blockquote', children })

/** A list with no blank line between its items, each a paragraph of `children`, or blocks of its own. */
export const list = (ordered: boolean, items: Array<PhrasingContent[] | ListItem['children']>): List => ({
  type: 'list',
  ordered,
  spread: false,
  children: items.map((item): ListItem => {
    const blocks = item.length > 0 && item.every((node) => ['paragraph', 'words', 'list'].includes(node.type)) ? (item as ListItem['children']) : [paragraph(...(item as PhrasingContent[]))]
    return { type: 'listItem', spread: false, children: blocks }
  }),
})
