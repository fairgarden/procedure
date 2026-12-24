/**
 * What kind of page an address is, by the address alone: what the frame has to
 * know before the page itself is there, to stand in for it, and to say in the
 * sidebar where it is.
 */

/** Where the pages in the sidebar are, all but the overview's own. */
const LISTED = ['bylaws', 'procedures', 'programs', 'structure', 'versions', 'checklist', 'drafts', 'updates', 'ask', 'apps'] as const

export type Shape =
  /** Things to open, each with a line about it. */
  | 'list'
  /** One of the documents, whole. */
  | 'document'
  /** One rule: its number, and what it is about, over its title; and then its words. */
  | 'rule'
  /** One procedure: its number over its title; and then its steps. */
  | 'procedure'
  /** One thing that is kept, with what there is to know of it at a glance. */
  | 'record'
  /** Something to fill in. */
  | 'form'
  /** One of the documents, or a chapter of one, for paper: with the button that prints it over its title. */
  | 'paper'
  /** Any other: a title, and words. */
  | 'words'

export interface Standing {
  shape: Shape
  /** The page in the sidebar that it is, or that it is under. */
  listed: string
  /** How many pages it is under: none, for one the sidebar lists. */
  under: number
  /** The page itself, where there is only one of its kind under another, and so what it says over what it lists is known. */
  only?: string
  /** What is for paper, and whether it is not what is in force: a draft, or the version by this number. */
  paper?: { of: 'bylaws' | 'procedures' | 'all' | 'chapter'; draft: boolean; version: number | undefined }
}

const PAPERS = ['bylaws', 'procedures', 'all'] as const

/** One for paper: under what it was opened from, which the rest of its address says. */
const paperAt = (path: string, [, document, chapter]: readonly string[]): Standing | undefined => {
  const of = document === 'chapters' && chapter ? 'chapter' : PAPERS.find((paper) => paper === document)
  if (!of) return undefined
  const asked = new URLSearchParams(path.split('#')[0].split('?')[1])
  const [draft, version] = [asked.has('draft'), asked.has('version') ? Number(asked.get('version')) : undefined]
  const listed = draft ? '/drafts' : version !== undefined ? '/versions' : of === 'bylaws' ? '/bylaws' : '/procedures'
  return { shape: 'paper', listed, under: draft || version !== undefined ? 2 : 1, paper: { of, draft, version } }
}

/** Which rules are in the bylaws, rather than the policies and procedures: their pages are at the same addresses. */
export interface InBylaws {
  own: readonly string[]
  theirs: Readonly<Record<string, readonly string[]>>
}

/** Each of an address's pieces, less any question or place in the page after them. */
export const piecesOf = (path: string): string[] => path.split(/[?#]/)[0].split('/').filter(Boolean)

/** Whether two addresses are of one page, whatever is asked of it, and wherever on it they point. */
export const samePage = (one: string, other: string): boolean => piecesOf(one).join('/') === piecesOf(other).join('/')

/** The page in the sidebar that one further in belongs to. */
export const listedFor = (path: string, inBylaws?: InBylaws): string => {
  const [first, second, third, fourth] = piecesOf(path)
  // What somebody picked off the checklist, before it is in any draft.
  if (first === 'drafts' && second === 'new') return '/checklist'
  if (first === 'policies') return inBylaws?.own.includes(second) ? '/bylaws' : '/procedures'
  // What is to settle is on the overview, and a page of its own from there.
  if (first === 'inconsistencies' || first === 'suggestions') return '/'
  if (first === 'parents') return `/parents/${second}/${third === 'policies' ? (inBylaws?.theirs[second]?.includes(fourth) ? 'bylaws' : 'procedures') : third}`
  return first ? `/${first}` : '/'
}

/** What stands where a page will be, while it is on its way. None where nothing is known to say: whoever is waiting stays on the page they are on. */
export const standingFor = (path: string, inBylaws?: InBylaws): Standing | undefined => {
  const pieces = piecesOf(path)
  const [first, second, third, fourth, fifth] = pieces
  const listed = listedFor(path, inBylaws)
  const at = (shape: Shape, under: number): Standing => ({ shape, listed, under })
  if (!first) return at('list', 0)
  if (first === 'inconsistencies' || first === 'suggestions') return { ...at('list', 1), only: `/${first}` }
  if (first === 'policies') return fourth ? at('words', 3) : second ? at('rule', 2) : undefined
  if (first === 'parents') {
    if (third === 'changes') return at('words', 0)
    if (third === 'bylaws' || third === 'procedures') return fourth ? at('procedure', 3) : at('document', 0)
    return third === 'policies' && fourth ? (fifth ? at('words', 4) : at('rule', 3)) : undefined
  }
  if (first === 'print') return paperAt(path, pieces)
  // Where two organizations meet: from the page of what they are to sign, which is in no list.
  if (first === 'meet') return second && !third ? { ...at('words', 0), only: '/meet' } : undefined
  if (!(LISTED as readonly string[]).includes(first)) return undefined
  if (!second) return first === 'bylaws' || first === 'procedures' ? at('document', 0) : first === 'ask' ? at('words', path.includes('?') ? 2 : 0) : at('list', 0)
  if (first === 'procedures') return at('procedure', 2)
  if (first === 'programs') return at('words', 1)
  if (first === 'versions') return at('record', 1)
  if (first === 'apps') return at('words', 1)
  if (first !== 'drafts') return undefined
  if (second === 'finished') return { ...at('list', 1), only: '/drafts/finished' }
  if (second === 'new' || second === 'start' || second === 'promote') return at('form', 1)
  return at(third ? 'form' : 'record', third ? 2 : 1)
}

/** Whether a page is a document with its contents beside it. */
export const hasContents = (path: string): boolean => {
  const [first, second, third, fourth] = piecesOf(path)
  return first === 'parents' ? (third === 'bylaws' || third === 'procedures') && !fourth : (first === 'bylaws' || first === 'procedures') && !second
}
