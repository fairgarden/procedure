import type { Passage } from './model.ts'
import { isItems, markOf, piecesOf } from './passages.ts'

/**
 * Some words as adopted, as what a page sets out: paragraphs, and lists with
 * the marks they were written with, `2.`, `(7)` or a dash, as deep as they
 * are set in. Which of it is a passage goes along, for a link to its page.
 */

export interface WordItem<P> {
  /** The mark it was written with; none for a dash, which any bullet is as good as. */
  mark?: string
  text: string
  /** The passage it starts, and the one it is the last of: its page is linked to there. An item with more under it is linked to where it starts. */
  passage?: P
  ends?: P
  inner: WordBlock<P>[]
}
export type WordBlock<P> = { kind: 'text'; text: string; passage?: P; ends?: P } | { kind: 'list'; items: WordItem<P>[] }

const ITEM = /^( *)([-*•]|\(?(?:\d{1,3}[a-z]?|[a-z]{1,3}|[A-Z]{1,3})[.)])( +)(\S.*)$/

export const blocksOfWords = <P extends Pick<Passage, 'text'>>(text: string, passages: readonly P[] = []): WordBlock<P>[] => {
  const all: WordBlock<P>[] = []
  /** The lists open at this line, outermost first, each with how far it is set in. */
  let open: { indent: number; items: WordItem<P>[] }[] = []
  let paragraph: Extract<WordBlock<P>, { kind: 'text' }> | undefined
  /** The item whose own words the next line may go on with. */
  let begun: WordItem<P> | undefined
  let last: { ends?: P } | undefined
  for (const piece of piecesOf(text, passages)) {
    for (const [index, line] of piece.text.split('\n').entries()) {
      const starts = index === 0 && piece.passage ? { passage: piece.passage } : {}
      if (!line.trim()) {
        paragraph = begun = undefined
        continue
      }
      const item = ITEM.exec(line)
      const indent = line.length - line.trimStart().length
      if (item) {
        paragraph = undefined
        while (open.length > 0 && open.at(-1)!.indent > indent) open.pop()
        // Set in from the item above it, it is a list of that item's.
        if (open.length === 0 || open.at(-1)!.indent < indent) {
          const items: WordItem<P>[] = []
          ;(open.at(-1)?.items.at(-1)?.inner ?? all).push({ kind: 'list', items })
          open.push({ indent, items })
        }
        begun = { ...(/^[-*•]$/.test(item[2]) ? {} : { mark: item[2] }), text: item[4], ...starts, inner: [] }
        open.at(-1)!.items.push(begun)
        if (!last || !piece.passage || isItems(piece.text) || !markOf(piece.text)) last = begun
        continue
      }
      if (begun && indent > open.at(-1)!.indent && !('passage' in starts)) {
        begun.text += `\n${line.trim()}`
        continue
      }
      begun = undefined
      // Set in under an item, it is more of that item; and where it is not, no list goes on.
      while (open.length > 0 && open.at(-1)!.indent >= indent) open.pop()
      const into = open.at(-1)?.items.at(-1)?.inner ?? all
      if (paragraph && into.at(-1) === paragraph && !('passage' in starts)) paragraph.text += `\n${line.trim()}`
      else {
        into.push((paragraph = { kind: 'text', text: line.trim(), ...starts }))
        if (!last || !markOf(piece.text)) last = paragraph
      }
    }
    if (piece.passage && last) last.ends = piece.passage
    last = undefined
    // What comes after a passage is not it.
    if (piece.passage) paragraph = begun = undefined
  }
  return all
}
