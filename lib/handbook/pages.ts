import path from 'node:path'
import { parse } from 'yaml'
import { AT_MEETING_SAID } from './amending.ts'
import { hasBoard, inTheirWords } from './bodies.ts'
import { capitalize, scheduleInEnglish, shareName, type EnglishOptions } from './english.ts'
import type { Html, Link, PhrasingContent, RootContent } from 'mdast'
import { commentsFile, layoutOf, MARKDOWN_WIDTH, PARTS, phrasingMarkdown, policyComments, policyWords, readWords, REFERENCE, startsAnew, unwrapMarkdown, wrapLine, wrapLines, wrapMarkdown, type Layouts, type Refer, type WordsOptions } from './markdown.ts'
import { heading, html, link, list, markdownOf, paragraph, parseMarkdown, rule, strong, text, textOf, words } from './mdast.ts'
import { JOINING_SAID } from './committee-names.ts'
import { meetsSaid } from './regular-days.ts'
import { ownPoliciesIn, partsOf, policiesIn, type Article, type BylawsChanges, type Chapter, type Affiliation, type Committee, type Handbook, type Id, type Part, type Passage, type Position, type Procedure, type Section } from './model.ts'
import { isItems, marked, markOf, numberOf, piecesOf, unmarked } from './passages.ts'
import { homesOf } from './placement.ts'
import { onlyThere } from './repository.ts'
import { routinesOf, scheduleOf } from './routines.ts'
import { COMMENTS_FILE, isTested, WORDS_FILE, yamlString } from './rego.ts'
import { broughtInEnglish, businessIn, whenInEnglish } from './the-year.ts'

/**
 * The documents as pages, a folder for each heading they are printed with,
 * kept by who adopted them:
 *
 * - `bylaws/`, each article a folder, and each section a folder in it;
 * - `membership/`, what the members adopted;
 * - `board/`, what the board adopted, or `executive/` where there is no board;
 * - `committees/<id>/`, each committee, what it adopted and looks after.
 *
 * In each body's folder, a chapter of the P&P is a folder, and so is each of
 * its procedures and policies.
 *
 * Each folder's `page.md` is its heading, as it is printed, and the words
 * under it as they were adopted: those are binding. Below a line, `---`, are
 * only links: the folders under it, in the order they are printed in, and its
 * comments. `comments.md`, beside it, says how a program reads those words,
 * and why, and is not binding: it says so first. The Rego of each policy read
 * from them is beside both, named for the policy (see `folder.ts`). So the
 * pages, in order, are the documents as they are printed: `bylawsMarkdown`.
 *
 * A passage of those words that is a rule of its own, as an item of a long
 * list, is a folder in the heading's: its page has the words, and the heading's
 * page has a link to it in their place, with its number in the list.
 *
 * A section's words are read back as they are. Where a section has none, and
 * where a policy in a chapter is printed, its policy's words are: written
 * from it, and never read. What is said of each heading, its ids, is in a
 * comment under it.
 *
 * Where one part of the documents points at another, it links to it, by
 * where it is printed: `Bylaws § 2.5`, `P&P § 1.2`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export const PAGE = WORDS_FILE
export const COMMENTS = COMMENTS_FILE
export const PROCEDURE = 'procedure.rego'
export const COMMITTEE = 'committee.rego'
export const BYLAWS = 'bylaws'
export const MEMBERSHIP = 'membership'
export const COMMITTEES = 'committees'
export const POSITIONS = 'positions'
/** Each organization affiliated with this one, in a file of its own. */
export const AFFILIATES = 'affiliates'
/** The folder of the last article, the one the bylaws change by, which is written from `changes.rego` in it. */
export const CHANGES_FOLDER = `${BYLAWS}/changes`
/** Where everything adopted by the members, the board, or a committee is kept, each in a folder of its own. */
export const BODIES = [MEMBERSHIP, 'board', 'executive', COMMITTEES] as const

/** A policy's rules, its examples as tests, and the standard it fills, if any: named for it, beside the words it is read from. */
export const rulesFile = (id: Id): string => `${id}.rego`
export const testsFile = (id: Id): string => `${id}_test.rego`
export const standardFile = (id: Id): string => `${id}-standard.rego`

/** The folder of what the body that leads adopts: the board's, or where there is none, the executive committee's. */
export const leadFolder = ({ organization }: Pick<Handbook, 'organization'>): string => (hasBoard(organization) ? 'board' : 'executive')

export const articleFolder = (id: Id): string => `${BYLAWS}/${id}`
export const sectionFolder = (article: Id, section: Id): string => `${articleFolder(article)}/${section}`
export const committeeFolder = (id: Id): string => `${COMMITTEES}/${id}`

/** Where a chapter is kept: with the committee that looks after it, the members', or the board's. */
export const chapterFolder = (handbook: Pick<Handbook, 'organization' | 'committees'>, chapter: Pick<Chapter, 'id' | 'owner' | 'adoptedBy'>): string => {
  if (chapter.owner && Object.hasOwn(handbook.committees, chapter.owner)) return `${committeeFolder(chapter.owner)}/${chapter.id}`
  return `${chapter.adoptedBy === 'membership' ? MEMBERSHIP : leadFolder(handbook)}/${chapter.id}`
}

/** The order chapters are kept in: the members', the board's, then each committee's. */
export const chaptersInOrder = (handbook: Pick<Handbook, 'organization' | 'committees' | 'pnp'>): Chapter[] => {
  const rank = (chapter: Chapter) => {
    const folder = chapterFolder(handbook, chapter)
    if (folder.startsWith(`${MEMBERSHIP}/`)) return 0
    if (!folder.startsWith(`${COMMITTEES}/`)) return 1
    return 2 + Object.keys(handbook.committees).sort().indexOf(chapter.owner!)
  }
  return handbook.pnp.chapters.map((chapter, index) => ({ chapter, index })).sort((a, b) => rank(a.chapter) - rank(b.chapter) || a.index - b.index).map(({ chapter }) => chapter)
}

/** The folder a policy is kept in: the section whose words it is read from, its own in its chapter, or, in none, its own in the lead body's. */
export const policyFolder = (handbook: Handbook, id: Id): string => {
  const home = homesOf(handbook).get(id)
  if (!home) return `${leadFolder(handbook)}/${id}`
  const passage = home.passage ? [home.passage] : []
  if (home.place === 'bylaws') return [sectionFolder(home.part, home.section!), ...passage].join('/')
  const chapter = handbook.pnp.chapters.find(({ id: chapterId }) => chapterId === home.part)!
  // In a document, beside the words of the part it is read from.
  return [chapterFolder(handbook, chapter), ...(home.parts ?? [id]), ...passage].join('/')
}

/** The file of a policy that is changed in the repository and nowhere else, for whoever looks after it: its rules, with its words in `page.md` beside them. Undefined for one that a draft can change. */
export const changedInFile = (handbook: Handbook, id: Id): string | undefined => (onlyThere(handbook, { kind: 'policies', id }) ? `${policyFolder(handbook, id)}/${rulesFile(id)}` : undefined)

/** The file with the tests of such a policy, beside its rules: they go by the same facts and terms, so they are changed together. Undefined where it has none. */
export const testsToChange = (handbook: Handbook, id: Id): string | undefined => (onlyThere(handbook, { kind: 'policies', id }) && isTested(handbook, id) ? testsFile(id) : undefined)

/** The folder of a heading something is set in, as `setIn` names it: see `model.ts`. Undefined for one there is not. */
export const setInFolder = (handbook: Pick<Handbook, 'organization' | 'committees' | 'pnp'>, where: string | undefined): string | undefined => {
  if (!where) return undefined
  const [document, first, ...rest] = where.split('/')
  if (document === 'bylaws') return [sectionFolder(first, rest[0]), ...rest.slice(1)].join('/')
  const chapter = handbook.pnp.chapters.find(({ id }) => id === first)
  return chapter && [chapterFolder(handbook, chapter), ...rest].join('/')
}

/** The folder a procedure is kept in: beside the words that set it, or its own, in its chapter's or the lead body's. */
export const procedureFolder = (handbook: Handbook, id: Id): string => {
  const set = Object.hasOwn(handbook.procedures, id) ? setInFolder(handbook, handbook.procedures[id].setIn) : undefined
  if (set) return set
  const chapter = handbook.pnp.chapters.find(({ procedures }) => procedures.includes(id))
  return `${chapter ? chapterFolder(handbook, chapter) : leadFolder(handbook)}/${id}`
}

/** Whether a procedure is set by words of a document's, and so has no page of its own. */
const isSetIn = (handbook: Handbook, procedure: Procedure) => setInFolder(handbook, procedure.setIn) !== undefined

/**
 * Where a position is kept: beside the words that make it; or else those of
 * the section, or part, the same item of the checklist wrote, as the bylaws'
 * on the officers; or else with the body that leads.
 */
export const positionFolder = (handbook: Handbook, position: Pick<Position, 'setIn' | 'covers'>): string => {
  const set = setInFolder(handbook, position.setIn)
  if (set) return set
  if (position.covers) {
    for (const article of handbook.bylaws.articles) {
      const section = article.sections.find(({ covers }) => covers === position.covers)
      if (section) return sectionFolder(article.id, section.id)
    }
  }
  return leadFolder(handbook)
}

/** Where a committee is kept: beside the words that make it, or in its own folder. */
export const committeeRecordFolder = (handbook: Handbook, committee: Pick<Committee, 'id' | 'setIn'>): string => setInFolder(handbook, committee.setIn) ?? committeeFolder(committee.id)

/** Where an affiliation is kept: beside the words that make one, or with whoever is one. */
export const affiliationFolder = (handbook: Handbook, affiliation: Pick<Affiliation, 'setIn'>): string => setInFolder(handbook, affiliation.setIn) ?? AFFILIATES

/** Where what it takes to change the bylaws is kept: in the section that sets it, or the last article, written from it. */
export const changesFolder = (handbook: Handbook): string => setInFolder(handbook, handbook.bylaws.changes.setIn) ?? CHANGES_FOLDER

/** A record's file, by its kind and id: `president.position.rego`. */
export const recordFile = (id: Id, kind: 'position' | 'committee' | 'procedure' | 'affiliation' | 'affiliate'): string => `${id}.${kind}.rego`

/** A page that cannot be read, and which says why. */
export class PageError extends Error {
  readonly file: string
  constructor(file: string, message: string) {
    super(`${file}: ${message}`)
    this.name = 'PageError'
    this.file = file
  }
}

/*
 * What is under a heading, said in a comment: `<!-- section: {id: "…"} -->`.
 */

type Said = Record<string, string | readonly string[] | undefined>

const saidOf = (kind: string, values: Said): string => {
  const parts = Object.entries(values)
    .filter((entry): entry is [string, string | readonly string[]] => entry[1] !== undefined)
    .map(([key, value]) => `${key}: ${typeof value === 'string' ? yamlString(value) : `[${value.map(yamlString).join(', ')}]`}`)
  const one = `<!-- ${kind}: {${parts.join(', ')}} -->`
  if (one.length <= MARKDOWN_WIDTH) return one
  // Too long for a line: a part a line, and a list an item a line where it is too long too, which YAML reads the same, as it reads `{…}` over several.
  const lines = Object.entries(values)
    .filter((entry): entry is [string, string | readonly string[]] => entry[1] !== undefined)
    .flatMap(([key, value], index, all) => {
      const comma = index < all.length - 1 ? ',' : ''
      const one = `  ${key}: ${typeof value === 'string' ? yamlString(value) : `[${value.map(yamlString).join(', ')}]`}${comma}`
      return typeof value === 'string' || one.length <= MARKDOWN_WIDTH ? [one] : [`  ${key}: [`, ...value.map((item, at) => `    ${yamlString(item)}${at < value.length - 1 ? ',' : ''}`), `  ]${comma}`]
    })
  return [`<!-- ${kind}: {`, ...lines, '} -->'].join('\n')
}

/** The indent of a passage's lines under its mark is said where it is not the usual one, which is as wide as the mark. */
const usualIndent = (mark: string) => mark.length + 1
const indentSaid = (mark: string | undefined, words: string, indent: number): string | undefined =>
  mark !== undefined && words.includes('\n') && indent !== usualIndent(mark) ? String(indent) : undefined

const COMMENT = /^<!-- ([a-z]+): (\{[\s\S]*\}) -->$/

/** The lines of what is said of a page, from its first: to the one that ends the comment. */
const saidLines = (lines: readonly string[]): number => {
  if (!lines[0]?.trim().startsWith('<!-- ')) return 0
  const end = lines.findIndex((line) => line.trim().endsWith('-->'))
  return end < 0 ? 0 : end + 1
}

const readSaid = (line: string, kind: string, file: string): Record<string, string | string[]> | undefined => {
  const found = COMMENT.exec(line.trim())
  if (!found || found[1] !== kind) return undefined
  let read: unknown
  try {
    read = parse(found[2], { schema: 'core', maxAliasCount: 0, uniqueKeys: true })
  } catch {
    throw new PageError(file, `What is said of a ${kind} cannot be read: ${line.trim()}`)
  }
  const ids = (value: unknown) => typeof value === 'string' || (Array.isArray(value) && value.every((item) => typeof item === 'string'))
  if (!read || typeof read !== 'object' || Array.isArray(read) || !Object.values(read).every(ids)) throw new PageError(file, `What is said of a ${kind} is not ids: ${line.trim()}`)
  return read as Record<string, string | string[]>
}

const one = (value: string | string[] | undefined): string | undefined => (typeof value === 'string' ? value : undefined)

/** Where a section's words are its policy's, written from it: before them. */
const POLICY_WORDS = '<!-- The words of its policy, written from it. -->'
/** A document's parts, where they come in its words: their heading, what says the list is them, and the list. */
const partsList = (links: Link[]): RootContent[] => [heading(2, 'Parts'), html(PARTS), linkList(links)]

/** A link from one file to another, as a page writes it. */
export const linkFrom = (from: string, to: string): string => {
  const relative = path.posix.relative(path.posix.dirname(from), to)
  return relative.startsWith('.') ? relative : `./${relative}`
}

/** Where a policy is printed, as a reference: `Bylaws § 2.5`, `P&P § 1.2`. */
export const referenceTo = (handbook: Handbook): ((id: Id) => string | undefined) => {
  const homes = homesOf(handbook)
  return (id) => {
    const home = homes.get(id)
    if (!home) return undefined
    const [part, item] = home.number
    // In a document, by its title and the heading it prints the words under.
    if (home.heading !== undefined) {
      const document = handbook.pnp.chapters.find((chapter) => chapter.id === home.part)?.title ?? home.part
      return [document, ...(home.parts?.length ? [home.heading] : []), ...(home.item ? [`(${home.item})`] : [])].join(', ')
    }
    return `${home.place === 'bylaws' ? 'Bylaws' : 'P&P'} § ${part}.${item}${home.item ? `(${home.item})` : ''}`
  }
}

/** Where each policy's and procedure's page is, and how a policy is referred to. */
export interface Placing {
  policyPage: (id: Id) => string | undefined
  procedurePage: (id: Id) => string | undefined
  reference: (id: Id) => string | undefined
}

/** Where everything in these documents is: see `policyFolder` and `procedureFolder`. */
export const placingOf = (handbook: Handbook): Placing => ({
  policyPage: (id) => (Object.hasOwn(handbook.policies, id) ? `${policyFolder(handbook, id)}/${PAGE}` : undefined),
  procedurePage: (id) => (Object.hasOwn(handbook.procedures, id) ? `${procedureFolder(handbook, id)}/${PAGE}` : undefined),
  reference: referenceTo(handbook),
})

const titleOf = (handbook: Handbook, id: Id) => (Object.hasOwn(handbook.policies, id) ? handbook.policies[id].title || id : id)
/** A title on one line, as a heading or a link says it: remark-stringify escapes what it needs to. */
const oneLine = (text: string) => text.replaceAll('\n', ' ')
const linkTo = (from: string, to: string, label: string): Link => link(linkFrom(from, to), oneLine(label))

/** A link to a policy from `from`: `[Bylaws § 2.5: Who may vote](../voting/page.md)`, or its title where it has no page. */
export const policyLink = (handbook: Handbook, { policyPage, reference }: Placing, from: string, id: Id): PhrasingContent => {
  const page = policyPage(id)
  const label = [reference(id), titleOf(handbook, id)].filter(Boolean).join(': ')
  return page ? linkTo(from, page, label) : text(oneLine(label))
}

/** A link to a policy or a procedure from `from`, by its id: a policy's words may leave something to either to set. */
const documentLink = (handbook: Handbook, placing: Placing, from: string, id: Id): PhrasingContent => {
  if (Object.hasOwn(handbook.policies, id) || !Object.hasOwn(handbook.procedures, id)) return policyLink(handbook, placing, from, id)
  const page = placing.procedurePage(id)
  return page ? linkTo(from, page, `Procedure: ${handbook.procedures[id].title || id}`) : text(oneLine(handbook.procedures[id].title || id))
}

/** A numbered list of links, one a line. */
const linkList = (links: Link[]) => list(true, links.map((one) => [one]))
/** The link from a page to the comments beside it. */
const commentsLink = (label = 'Comments on it, which are not binding') => paragraph(link(`./${COMMENTS}`, label))

/*
 * The headings and words, as they are printed: the same on a page and in the
 * whole of the bylaws.
 */

export const articleHeading = (a: number, article: Pick<Article, 'title'>): string => `Article ${a + 1}: ${oneLine(article.title)}`
/** An untitled section is its number alone: a heading ends in no colon. */
export const sectionHeading = (a: number, s: number, section: Pick<Section, 'title'>): string => {
  const title = oneLine(section.title).trimEnd()
  return `Section ${a + 1}.${s + 1}${title ? `: ${title}` : ''}`
}
export const changesHeading = (handbook: Pick<Handbook, 'bylaws'>): string => `Article ${handbook.bylaws.articles.length + 1}: How these bylaws change`
const BYLAWS_TITLE = 'Bylaws'
export const bylawsHeading = (handbook: Pick<Handbook, 'bylaws'>): string => oneLine(handbook.bylaws.title ?? BYLAWS_TITLE)

/** A section's words, as they are binding: its own, or where it has none, its policy's. */
export const sectionWords = (handbook: Handbook, section: Section, options: WordsOptions): RootContent[] | undefined => {
  if (section.text !== undefined) return [words(layoutOf(section.text, options.layouts, MARKDOWN_WIDTH, options.refer))]
  const policy = section.policy && Object.hasOwn(handbook.policies, section.policy) ? handbook.policies[section.policy] : undefined
  return policy && policyWords(policy, options)
}

/**
 * A heading's words as its own page has them: where a passage of them has a
 * page, a link to that is in its place, after its mark in the list.
 */
const wordsLinked = (text: string, passages: readonly Passage[] | undefined): string =>
  piecesOf(text, passages)
    .map(({ text: said, passage }) => (passage ? [markOf(said), phrasingMarkdown(link(`./${passage.id}/${PAGE}`, oneLine(passage.title || passage.id)))].filter(Boolean).join(' ') : said))
    .join('\n')

/** The same, for whoever votes there. */
const changesHere = (handbook: Handbook): string => inTheirWords(handbook, changesInWords(handbook.bylaws.changes))

/** What it takes to change the bylaws, in the words the app prints it in. */
export const changesInWords = ({ noticeDays, votes, quorum, withoutNotice, consent, atMeeting }: BylawsChanges): string => {
  const majority = !votes.atLeast && votes.numerator * 2 === votes.denominator && votes.of !== 'present'
  const share = shareName(votes.numerator, votes.denominator)
  return [
    noticeDays === 0 ? 'A change may be voted on as soon as it is proposed.' : `A change is in front of the members for ${noticeDays} ${noticeDays === 1 ? 'day' : 'days'} before they vote.`,
    majority ? 'It is adopted when more votes are for it than against.' : `It is adopted when ${votes.atLeast ? 'at least' : 'more than'} ${share} of ${votes.of === 'present' ? 'the members present, abstaining or not,' : 'the votes cast'} are for it.`,
    quorum && `The vote counts when at least ${shareName(quorum.numerator, quorum.denominator)} of those entitled to vote take part.`,
    withoutNotice && noticeDays > 0 && `Without that notice, it is adopted when more than ${shareName(withoutNotice.numerator, withoutNotice.denominator)} of all those entitled to vote are for it.`,
    consent && `${capitalize(consent)} has to agree to it as well, in writing.`,
    atMeeting && AT_MEETING_SAID[atMeeting],
    'Someone who abstains takes part, and is neither for nor against.',
  ]
    .filter(Boolean)
    .join(' ')
}

/** The bylaws, whole, as they are printed: each page's heading and words, in order. */
export const bylawsMarkdown = (handbook: Handbook, options: WordsOptions = { currency: handbook.organization.currency }): string => {
  const nodes: RootContent[] = [heading(1, bylawsHeading(handbook))]
  handbook.bylaws.articles.forEach((article, a) => {
    nodes.push(heading(2, articleHeading(a, article)))
    article.sections.forEach((section, s) => {
      nodes.push(heading(3, sectionHeading(a, s, section)), ...(sectionWords(handbook, section, options) ?? []))
    })
  })
  // Where no section sets what it takes to change them, an article written from it does.
  if (!handbook.bylaws.changes.setIn) nodes.push(heading(2, changesHeading(handbook)), words(layoutOf(changesHere(handbook), options.layouts)))
  return markdownOf(nodes)
}

/** A chapter that is a document, whole, as it is printed: its title, its words, and each of its parts, at the depth it is at. */
export const documentMarkdown = (handbook: Handbook, id: Id, layouts?: Layouts): string => {
  const c = chaptersInOrder(handbook).findIndex((chapter) => chapter.id === id)
  if (c < 0) throw new Error(`There is no chapter ${id}.`)
  const chapter = chaptersInOrder(handbook)[c]
  const nodes: RootContent[] = [heading(1, `Chapter ${c + 1}: ${oneLine(chapter.title)}`)]
  if (chapter.intro !== undefined) nodes.push(words(layoutOf(chapter.intro, layouts)))
  const printParts = (parts: readonly Part[], depth: number) => {
    for (const part of parts) {
      nodes.push(heading(Math.min(6, depth) as 2 | 3 | 4 | 5 | 6, oneLine(part.title)))
      if (part.text !== undefined) nodes.push(words(layoutOf(part.text, layouts)))
      printParts(part.parts ?? [], depth + 1)
      // Its closing words, after its own parts.
      if (part.closing !== undefined) nodes.push(words(layoutOf(part.closing, layouts)))
    }
  }
  printParts(chapter.parts ?? [], 2)
  if (chapter.closing !== undefined) nodes.push(words(layoutOf(chapter.closing, layouts)))
  return markdownOf(nodes)
}

/*
 * The pages.
 */

/** When a committee meets, in words. A page that has them on one line, as they were written at first, says what it should, and is left as it is. */
const whenItMeets = (said: string, layouts: Layouts | undefined) => (layouts?.long.has(said) ? paragraph(text(said)) : words(layoutOf(said, layouts)))

/** Phrasing as words of a list's item, `indent` in: written by remark-stringify, then wrapped to the width. */
const wrapped = (layouts: Layouts | undefined, indent: number, ...nodes: PhrasingContent[]) => {
  const markdown = phrasingMarkdown(...nodes)
  return words(layouts?.items.get(markdown) ?? wrapLines(markdown, MARKDOWN_WIDTH - indent))
}

/**
 * A step's words: what is done, and its details under it, after a line break
 * of their own. Markdown reads them as one paragraph of the step, so they are
 * one block of words, laid out as they are already, where they are.
 */
const stepWords = (layouts: Layouts | undefined, action: string, details?: string) => {
  const said = wrapLines(phrasingMarkdown(text(action)), MARKDOWN_WIDTH - 3)
  const fresh = details ? `${said}${startsAnew(details) ? '' : '\\'}\n${wrapMarkdown(details, MARKDOWN_WIDTH - 3)}` : said
  return words(layouts?.items.get(unwrapMarkdown(fresh)) ?? fresh)
}

/** A procedure's steps, written from it, with links from `file` to the policies they go by. */
const stepsOf = (handbook: Handbook, placing: Placing, procedure: Procedure, file: string, layouts?: Layouts): RootContent[] => {
  const nodes: RootContent[] = []
  // A routine's procedure is done as often as the policy that sets the routine says: it has no timing of its own.
  const routine = scheduleOf(handbook, procedure)
  const when = [
    ...(routine
      ? [[wrapped(layouts, 2, strong('When:'), text(` ${capitalize(scheduleInEnglish(routine.term.value))}, as `), policyLink(handbook, placing, file, routine.policy), text(' sets it'))]]
      : procedure.trigger
        ? [[wrapped(layouts, 2, strong('When:'), text(` ${oneLine(procedure.trigger)}`))]]
        : []),
    ...(procedure.outcome ? [[wrapped(layouts, 2, strong('Until:'), text(` ${oneLine(procedure.outcome)}`))]] : []),
  ]
  if (when.length > 0) nodes.push(list(false, when))
  // One kept for a body that has not said how yet, as a committee a routine is left to.
  if (procedure.steps.length === 0) {
    nodes.push(paragraph(text('Its steps are not adopted yet.')))
    return nodes
  }
  nodes.push(
    list(
      true,
      procedure.steps.map((step) => [
        // Its details on a line of their own, in the same paragraph: one block of words, kept as it is laid out.
        stepWords(layouts, oneLine(`${step.actor} ${step.action}`), step.details),
        ...(step.policies.length > 0
          ? [list(false, step.policies.map(({ policy, otherwise }) => [wrapped(layouts, 5, text('Goes by '), policyLink(handbook, placing, file, policy), ...(otherwise ? [text(`; otherwise: ${oneLine(otherwise)}`)] : []))]))]
          : []),
      ])
    )
  )
  return nodes
}

/** A procedure's page: its steps, written from it, and the comments beside it, with its purpose, which is read back. */
const procedurePages = (handbook: Handbook, placing: Placing, procedure: Procedure, title: string, file: string, layouts?: Layouts, refer?: (file: string) => Refer | undefined): Array<[string, string]> => {
  const nodes: RootContent[] = [heading(1, title), ...stepsOf(handbook, placing, procedure, file, layouts)]
  if (procedure.purpose === undefined) return [[file, markdownOf(nodes)]]
  nodes.push(rule(), commentsLink())
  const comments = `${path.posix.dirname(file)}/${COMMENTS}`
  return [
    [file, markdownOf(nodes)],
    [comments, commentsFile(title, [[heading(2, 'Purpose'), words(layoutOf(procedure.purpose, layouts, MARKDOWN_WIDTH, refer?.(comments)))]])],
  ]
}

/**
 * Every page, and the comments beside each: by path. Written twice: first to
 * know every heading as it is printed, and then with each reference to one in
 * the words a link to its page.
 */
export const pagesOf = (handbook: Handbook, placing: Placing = placingOf(handbook), options: WordsOptions = { currency: handbook.organization.currency }): Map<string, string> => {
  const labels = labelsIn(writePages(handbook, placing, options))
  const parents = parentLinksOf(handbook)
  return writePages(handbook, placing, options, (file) => referrer(labels, file, parents))
}

/** Each heading as the documents print it, by the label a reference uses, where it is: everywhere, or in its own document. */
interface Labels {
  everywhere: Map<string, string>
  /** By the folder of the document, or `bylaws`: its own headings, as it numbers them. */
  within: Map<string, Map<string, string>>
}

const LABEL = /^(Article|Section|Chapter|Policy|Procedure|Part|Step|§+)\s+([0-9]+(?:\.[0-9]+)*|[IVXLC]+(?:\.[0-9]+)*)\b/

/** The labels of the headings some pages are printed with, from the first heading of each. */
const labelsIn = (pages: ReadonlyMap<string, string>): Labels => {
  const labels: Labels = { everywhere: new Map(), within: new Map() }
  const titled = [...pages].flatMap(([file, text]): Array<[string, string]> => {
    if (!file.endsWith(PAGE)) return []
    const top = parseMarkdown(text).children.find((node) => node.type === 'heading' && node.depth === 1)
    return top ? [[file, textOf(top)]] : []
  })
  // A chapter's folder is its document's, for the headings in it.
  const documents = titled.flatMap(([file, title]) => (/^Chapter \d+:/.test(title) ? [path.posix.dirname(file)] : []))
  const within = (scope: string, label: string, file: string) => {
    if (!labels.within.has(scope)) labels.within.set(scope, new Map())
    if (!labels.within.get(scope)!.has(label)) labels.within.get(scope)!.set(label, file)
  }
  for (const [file, title] of titled) {
    const found = LABEL.exec(title)
    if (!found) continue
    const [, kind, number] = found
    const label = `${kind} ${number}`
    if (file.startsWith(`${BYLAWS}/`)) {
      within(BYLAWS, label, file)
      if (kind === 'Section') labels.everywhere.set(`Bylaws § ${number}`, file)
    } else if (kind === 'Chapter' || kind === 'Procedure') labels.everywhere.set(label, file)
    else if (kind === 'Policy') {
      labels.everywhere.set(label, file)
      labels.everywhere.set(`P&P § ${number}`, file)
    } else {
      const document = documents.filter((folder) => file.startsWith(`${folder}/`)).sort((a, b) => b.length - a.length)[0]
      if (document) within(document, label, file)
    }
  }
  return labels
}

/**
 * What links each reference on a line of `file`'s words to the page of the
 * heading it means, where the documents have one: never inside a link,
 * code, or an autolink, and never to the page it is on.
 */
/** What the documents link to in a parent's, kept beside them as files: each phrase, longest first, and the page it means, from the documents' folder. */
type ParentLinks = Array<{ phrase: string; page: string }>
const parentLinksOf = (handbook: Pick<Handbook, 'origins'>): ParentLinks =>
  Object.values(handbook.origins)
    .flatMap((origin) => (origin.kind === 'parent' && origin.folder ? Object.entries(origin.links ?? {}).map(([phrase, folder]) => ({ phrase, page: `${origin.folder}/${folder}/page.md` })) : []))
    .sort((a, b) => b.phrase.length - a.phrase.length)
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const referrer = (labels: Labels, file: string, parents: ParentLinks = []): Refer => {
  const scope = file.startsWith(`${BYLAWS}/`) ? BYLAWS : [...labels.within.keys()].filter((folder) => file.startsWith(`${folder}/`)).sort((a, b) => b.length - a.length)[0]
  const own = scope ? labels.within.get(scope) : undefined
  const pageOf = (kind: string, number: string, of?: 'bylaws') => {
    const label = `${kind.replace('\\&', '&')} ${number}`
    return of ? labels.within.get(BYLAWS)?.get(label) : (own?.get(label) ?? labels.everywhere.get(label))
  }
  // A phrase that means a parent's document, as a whole word.
  const phrases = parents.length > 0 ? new RegExp(`(?<![\\w\\]\\[])(${parents.map(({ phrase }) => escapeRegExp(phrase)).join('|')})(?![\\w\\]])`) : undefined
  const parentPage = new Map(parents.map(({ phrase, page }) => [phrase, page]))
  const linked = (piece: string) =>
    phrases
      ? piece
          .split(phrases)
          .map((part, index) => (index % 2 === 1 ? `[${part}](${linkFrom(file, parentPage.get(part)!)})` : references(part)))
          .join('')
      : references(piece)
  const references = (piece: string) =>
    piece.replace(REFERENCE, (said: string, kind: string, number: string, offset: number) => {
      // Of the bylaws, it is theirs; of something else, as Article 6 of a state's law, that one's.
      const after = piece.slice(offset + said.length)
      const ofBylaws = /^\s+of\s+(?:the|these)\s+bylaws\b/i.test(after)
      if (!ofBylaws && /^\s+of\s+(?!th(?:ese|is)\b)/.test(after)) return said
      const page = pageOf(kind, number, ofBylaws ? 'bylaws' : undefined)
      return page && page !== file ? `[${said}](${linkFrom(file, page)})` : said
    })
  return (line) =>
    line
      .split(/(\[(?:\\.|[^\]\\])*\]\([^)\s]*\)|`[^`]*`|<[^>\s]+>)/)
      .map((piece, index) => (index % 2 === 1 ? piece : linked(piece)))
      .join('')
}

const writePages = (handbook: Handbook, placing: Placing, options: WordsOptions, referFor?: (file: string) => Refer | undefined): Map<string, string> => {
  const pages = new Map<string, string>()
  const { layouts } = options
  const passagesKept = ({ text, passages }: Pick<Section, 'text' | 'passages'>) => piecesOf(text ?? '', passages).flatMap(({ passage }) => (passage ? [passage] : []))
  const listed = (passages: readonly Passage[]) => (passages.length > 0 ? passages.map(({ id }) => id) : undefined)
  // The rules a passage is read with, which other words have.
  const readWithLinks = (page: string, { readWith }: Passage): RootContent[] => {
    const rules = (readWith ?? []).filter((id) => Object.hasOwn(handbook.policies, id))
    return rules.length > 0 ? [words('Read with other words, as:'), list(false, rules.map((id) => [policyLink(handbook, placing, page, id)]))] : []
  }
  // Each passage of a heading's words: its page, and the comments beside it.
  const passagePages = (folder: string, title: string, holder: Pick<Section, 'text' | 'passages'>) => {
    for (const passage of passagesKept(holder)) {
      const at = `${folder}/${passage.id}`
      const page = `${at}/${PAGE}`
      const { mark, words: said, indent } = unmarked(passage.text)
      const number = numberOf(passage.text)
      const comments = commentsOn(`${at}/${COMMENTS}`, ownPoliciesIn(passage), () => false)
      const named = oneLine(passage.title || passage.id)
      pages.set(
        page,
        markdownOf([
          heading(1, named),
          html(saidOf('passage', { id: passage.id, policy: passage.policy, also: passage.also, readWith: passage.readWith, indent: indentSaid(mark, said, indent), as: isItems(passage.text) ? 'items' : undefined })),
          words(layoutOf(said, layouts, MARKDOWN_WIDTH, refer(page))),
          rule(),
          ...readWithLinks(page, passage),
          wrapped(layouts, 0, link(`../${PAGE}`, `${number ? `Item ${number} of` : 'From'} ${title}. The heading here is only to find it by, and is not among the words adopted.`)),
          ...(comments.length > 0 ? [commentsLink()] : []),
        ])
      )
      if (comments.length > 0) pages.set(`${at}/${COMMENTS}`, commentsFile(named, comments))
    }
  }
  const refer = (file: string) => referFor?.(file)
  const at = (file: string): WordsOptions => ({ ...options, refer: refer(file) })
  const { articles } = handbook.bylaws
  const chapters = chaptersInOrder(handbook)
  const lead = leadFolder(handbook)
  const policyOf = (id: Id) => (Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined)
  // Procedures set by a heading's words, by the folder of the heading.
  const setHere = new Map<string, Procedure[]>()
  for (const procedure of Object.values(handbook.procedures)) {
    const folder = setInFolder(handbook, procedure.setIn)
    if (folder) setHere.set(folder, [...(setHere.get(folder) ?? []), procedure])
  }
  const commentsOn = (file: string, ids: Id[], ownWords: (id: Id) => boolean): RootContent[][] => [
    ...ids.flatMap((id) => {
      const policy = policyOf(id)
      if (!policy) return []
      // Each routine it sets, and the procedures, which may be another body's, that carry it out.
      const routines = routinesOf({ policies: { [id]: policy }, procedures: handbook.procedures })
      const carried =
        routines.length > 0
          ? [
              heading(3, 'Carried out by'),
              list(
                false,
                routines.map((routine) => [
                  wrapped(
                    layouts,
                    2,
                    text(`${routine.label}: `),
                    ...(routine.procedures.length > 0
                      ? routine.procedures.flatMap((procedure, index) => [...(index > 0 ? [text(', ')] : []), documentLink(handbook, placing, file, procedure)])
                      : [text('no procedure yet')])
                  ),
                ])
              ),
            ]
          : []
      // And what each brings before a meeting by itself, for whoever reads the words alone.
      const agenda = routines.flatMap((routine) => businessIn(handbook, routine).map((line) => `${line.title}: ${whenInEnglish(routine, line)}, ${broughtInEnglish(handbook, line)}`))
      const brought = agenda.length > 0 ? [heading(3, 'Brought before a meeting'), list(false, agenda.map((line) => [wrapped(layouts, 2, text(line))]))] : []
      return [[...policyComments(policy, at(file), { ownWords: ownWords(id), linkTo: (other) => documentLink(handbook, placing, file, other) }), ...carried, ...brought]]
    }),
    // Each procedure the words set: its purpose, which is read back, and its steps, written from it.
    ...(setHere.get(path.posix.dirname(file)) ?? []).map((procedure) => [
      heading(2, oneLine(procedure.title || procedure.id)),
      ...(procedure.purpose !== undefined ? [heading(3, 'Purpose'), words(layoutOf(procedure.purpose, layouts, MARKDOWN_WIDTH, refer(file)))] : []),
      heading(3, 'Steps'),
      ...stepsOf(handbook, placing, procedure, file, layouts),
    ]),
  ]

  // The bylaws: an article a folder, a section a folder in it, and the last article, written from what it takes to change them.
  const bylawsFile = `${BYLAWS}/${PAGE}`
  pages.set(
    bylawsFile,
    markdownOf([
      heading(1, bylawsHeading(handbook)),
      rule(),
      linkList([
        ...articles.map((article, a) => linkTo(bylawsFile, `${articleFolder(article.id)}/${PAGE}`, articleHeading(a, article))),
        ...(handbook.bylaws.changes.setIn ? [] : [linkTo(bylawsFile, `${CHANGES_FOLDER}/${PAGE}`, changesHeading(handbook))]),
      ]),
    ])
  )
  articles.forEach((article, a) => {
    const file = `${articleFolder(article.id)}/${PAGE}`
    pages.set(
      file,
      markdownOf([
        heading(1, articleHeading(a, article)),
        html(saidOf('article', { id: article.id, from: article.from })),
        rule(),
        linkList(article.sections.map((section, s) => linkTo(file, `${sectionFolder(article.id, section.id)}/${PAGE}`, sectionHeading(a, s, section)))),
      ])
    )
    article.sections.forEach((section, s) => {
      const folder = sectionFolder(article.id, section.id)
      const page = `${folder}/${PAGE}`
      const title = sectionHeading(a, s, section)
      const passages = passagesKept(section)
      const sectionNodes = sectionWords(handbook, passages.length > 0 ? { ...section, text: wordsLinked(section.text!, passages) } : section, at(page))
      const nodes: RootContent[] = [
        heading(1, title),
        html(saidOf('section', { id: section.id, covers: section.covers, policy: section.policy, also: section.also, passages: listed(passages) })),
      ]
      if (section.text === undefined && sectionNodes !== undefined) nodes.push(html(POLICY_WORDS))
      if (sectionNodes !== undefined) nodes.push(...sectionNodes)
      const comments = commentsOn(`${folder}/${COMMENTS}`, ownPoliciesIn(section), (id) => section.text === undefined && id === section.policy)
      if (comments.length > 0) {
        nodes.push(rule(), commentsLink(`Comments on Section ${a + 1}.${s + 1}, which are not binding`))
        pages.set(`${folder}/${COMMENTS}`, commentsFile(title, comments))
      }
      passagePages(folder, title, section)
      pages.set(page, markdownOf(nodes))
    })
  })
  if (!handbook.bylaws.changes.setIn) {
    pages.set(
      `${CHANGES_FOLDER}/${PAGE}`,
      markdownOf([heading(1, changesHeading(handbook)), words(layoutOf(changesHere(handbook), layouts, MARKDOWN_WIDTH, refer(`${CHANGES_FOLDER}/${PAGE}`)))])
    )
  }

  // The P&P: a chapter a folder, in the folder of who adopted it, and each of its procedures and policies a folder in it.
  chapters.forEach((chapter, c) => {
    const folder = chapterFolder(handbook, chapter)
    const file = `${folder}/${PAGE}`
    const title = `Chapter ${c + 1}: ${oneLine(chapter.title)}`
    const procedures = chapter.procedures.filter((id) => Object.hasOwn(handbook.procedures, id))
    const [opening, ending] = [chapter.intro, chapter.closing].map((text) => passagesKept({ text, passages: chapter.passages }))
    const nodes: RootContent[] = [
      heading(1, title),
      // Its policies by id as well: one printed elsewhere first is linked to there.
      html(
        saidOf('chapter', {
          id: chapter.id,
          owner: chapter.owner,
          adoptedBy: chapter.adoptedBy,
          program: chapter.program ? 'yes' : undefined,
          from: chapter.from,
          standard: chapter.standard,
          policy: chapter.policy,
          also: chapter.also,
          passages: listed([...opening, ...ending]),
          procedures: chapter.procedures.length > 0 ? chapter.procedures : undefined,
          policies: chapter.policies.length > 0 ? chapter.policies : undefined,
        })
      ),
      ...(chapter.intro !== undefined ? [words(layoutOf(wordsLinked(chapter.intro, opening), layouts, MARKDOWN_WIDTH, refer(file)))] : []),
      // A document: its parts, each a folder, where they come in its words, and then its closing words.
      ...(chapter.parts?.length ? partsList(chapter.parts.map((part) => linkTo(file, `${folder}/${part.id}/${PAGE}`, part.title))) : chapter.closing !== undefined ? [html(PARTS)] : []),
      ...(chapter.closing !== undefined ? [words(layoutOf(wordsLinked(chapter.closing, ending), layouts, MARKDOWN_WIDTH, refer(file)))] : []),
    ]
    // Below its line, only links: its procedures and policies, and its comments last.
    const below: RootContent[] = []
    if (procedures.length > 0) below.push(heading(2, 'Procedures'), linkList(procedures.map((id, p) => linkTo(file, placing.procedurePage(id)!, `Procedure ${c + 1}.${p + 1}: ${handbook.procedures[id].title || id}`))))
    if (chapter.policies.length > 0) below.push(heading(2, 'Policies'), list(true, chapter.policies.map((id) => [policyLink(handbook, placing, file, id)])))
    // What its own words set, as a policy or a procedure: its comments, beside it.
    const comments = commentsOn(`${folder}/${COMMENTS}`, ownPoliciesIn(chapter), () => false)
    if (comments.length > 0) {
      below.push(commentsLink())
      pages.set(`${folder}/${COMMENTS}`, commentsFile(title, comments))
    }
    if (below.length > 0) nodes.push(rule(), ...below)
    pages.set(file, markdownOf(nodes))
    passagePages(folder, title, { text: chapter.intro, passages: opening })
    passagePages(folder, title, { text: chapter.closing, passages: ending })
    procedures.forEach((id, p) => {
      if (isSetIn(handbook, handbook.procedures[id])) return
      for (const [at, written] of procedurePages(handbook, placing, handbook.procedures[id], `Procedure ${c + 1}.${p + 1}: ${oneLine(handbook.procedures[id].title || id)}`, placing.procedurePage(id)!, layouts, refer)) pages.set(at, written)
    })
    // Each part of a document: its heading, its words exactly, and the policies read from them, beside them.
    for (const { part, above } of partsOf(chapter)) {
      const at = `${folder}/${[...above, part].map(({ id }) => id).join('/')}`
      const page = `${at}/${PAGE}`
      const passages = passagesKept(part)
      const partNodes: RootContent[] = [
        heading(1, oneLine(part.title)),
        html(saidOf('part', { id: part.id, covers: part.covers, policy: part.policy, also: part.also, passages: listed(passages) })),
      ]
      if (part.text !== undefined) partNodes.push(words(layoutOf(wordsLinked(part.text, passages), layouts, MARKDOWN_WIDTH, refer(page))))
      // Its own parts, after its words, where they come, and then its closing words, as a chapter's.
      if (part.parts?.length) partNodes.push(...partsList(part.parts.map((inner) => linkTo(page, `${at}/${inner.id}/${PAGE}`, inner.title))))
      else if (part.closing !== undefined) partNodes.push(html(PARTS))
      if (part.closing !== undefined) partNodes.push(words(layoutOf(part.closing, layouts, MARKDOWN_WIDTH, refer(page))))
      const comments = commentsOn(`${at}/${COMMENTS}`, ownPoliciesIn(part), () => false)
      if (comments.length > 0) {
        partNodes.push(rule(), commentsLink())
        pages.set(`${at}/${COMMENTS}`, commentsFile(oneLine(part.title), comments))
      }
      passagePages(at, oneLine(part.title), part)
      pages.set(page, markdownOf(partNodes))
    }
  })

  // Each policy printed on its own, in a chapter or in none: its words are its own, written from it.
  const inSections = new Set([
    ...articles.flatMap(({ sections }) => sections.flatMap(policiesIn)),
    ...chapters.flatMap((chapter) => [...policiesIn(chapter), ...partsOf(chapter).flatMap(({ part }) => policiesIn(part))]),
  ])
  for (const policy of Object.values(handbook.policies)) {
    if (inSections.has(policy.id)) continue
    const page = placing.policyPage(policy.id)!
    const printed = placing.reference(policy.id)?.replace(/^P&P §/, 'Policy')
    const title = [printed, oneLine(policy.title || policy.id)].filter(Boolean).join(': ')
    const folder = path.posix.dirname(page)
    pages.set(
      page,
      markdownOf([
        heading(1, title),
        ...policyWords(policy, at(page)),
        rule(),
        commentsLink(),
      ])
    )
    pages.set(`${folder}/${COMMENTS}`, commentsFile(title, commentsOn(`${folder}/${COMMENTS}`, [policy.id], () => true)))
  }
  const inChapters = new Set(chapters.flatMap(({ procedures }) => procedures))
  for (const procedure of Object.values(handbook.procedures)) {
    if (inChapters.has(procedure.id) || isSetIn(handbook, procedure)) continue
    for (const [file, written] of procedurePages(handbook, placing, procedure, oneLine(procedure.title || procedure.id), placing.procedurePage(procedure.id)!, layouts, refer)) pages.set(file, written)
  }

  // Each body's page: the chapters it adopted, in order, and the policies and procedures in none.
  const placed = new Set([...inSections, ...chapters.flatMap(({ policies }) => policies)])
  const bodyPage = (folder: string, title: string, mine: Chapter[], extra: RootContent[] = []) => {
    const file = `${folder}/${PAGE}`
    const loose = folder === lead ? Object.values(handbook.policies).filter(({ id }) => !placed.has(id)) : []
    const looseProcedures = folder === lead ? Object.values(handbook.procedures).filter(({ id }) => !inChapters.has(id)) : []
    pages.set(
      file,
      markdownOf([
        heading(1, oneLine(title)),
        ...extra,
        heading(2, 'Chapters'),
        mine.length > 0 ? linkList(mine.map((chapter) => linkTo(file, `${chapterFolder(handbook, chapter)}/${PAGE}`, `Chapter ${chapters.indexOf(chapter) + 1}: ${chapter.title}`))) : paragraph(text('None yet.')),
        ...(loose.length > 0 ? [heading(2, 'Policies in no chapter'), list(false, loose.map(({ id }) => [policyLink(handbook, placing, file, id)]))] : []),
        ...(looseProcedures.length > 0 ? [heading(2, 'Procedures in no chapter'), list(false, looseProcedures.map(({ id, title: named }) => [linkTo(file, placing.procedurePage(id)!, named || id)]))] : []),
      ])
    )
  }
  const byFolder = (prefix: string) => chapters.filter((chapter) => chapterFolder(handbook, chapter).startsWith(`${prefix}/`))
  bodyPage(MEMBERSHIP, 'What the members adopted', byFolder(MEMBERSHIP))
  bodyPage(lead, lead === 'board' ? 'What the board adopted' : 'What the executive committee adopted', byFolder(lead))
  const committees = Object.values(handbook.committees).sort((a, b) => (a.id < b.id ? -1 : 1))
  for (const committee of committees) {
    const folder = committeeFolder(committee.id)
    bodyPage(folder, committee.name, byFolder(folder), [
      html(saidOf('committee', { id: committee.id })),
      ...(committee.purpose !== undefined ? [heading(2, 'Purpose'), words(layoutOf(committee.purpose, layouts, MARKDOWN_WIDTH, refer(`${folder}/${PAGE}`)))] : []),
      ...(committee.handles?.length ? [heading(2, 'What it handles'), list(false, committee.handles.map((line) => [wrapped(layouts, 2, text(oneLine(line)))]))] : []),
      ...(committee.joining ? [heading(2, 'Joining it'), paragraph(text(JOINING_SAID[committee.joining]))] : []),
      ...(committee.meets ? [heading(2, 'When it meets'), whenItMeets(meetsSaid(committee.meets), layouts)] : []),
    ])
  }
  if (committees.length > 0) {
    pages.set(
      `${COMMITTEES}/${PAGE}`,
      markdownOf([heading(1, 'Committees'), list(false, committees.map(({ id, name }) => [linkTo(`${COMMITTEES}/${PAGE}`, `${committeeFolder(id)}/${PAGE}`, name)]))])
    )
  }

  pages.set(
    PAGE,
    markdownOf([
      heading(1, oneLine(handbook.organization.name || 'Our documents')),
      words(
        layoutOf(
          'A folder for each heading the documents are printed with. In each, `page.md` is the heading and the words under it as they were adopted, which are binding; below its line are only links. `comments.md`, beside it, says how a program reads those words, and why, and is not binding. The Rego beside them is each policy read from them, named for it, with its examples as tests in `<policy>_test.rego`. Everything else is Rego too, where it is defined: the organization, its committees, positions and procedures.',
          layouts
        )
      ),
      list(false, [
        [link(`./${BYLAWS}/${PAGE}`, 'Bylaws')],
        [link(`./${MEMBERSHIP}/${PAGE}`, 'What the members adopted')],
        [link(`./${lead}/${PAGE}`, `What the ${lead === 'board' ? 'board' : 'executive committee'} adopted`)],
        ...(committees.length > 0 ? [[link(`./${COMMITTEES}/${PAGE}`, 'Committees')]] : []),
      ]),
    ])
  )
  return pages
}

/*
 * Reading them back.
 */

interface Block {
  level: number
  /** Its heading, as plain words. */
  heading: string
  /** What is under it, to the next heading. */
  nodes: RootContent[]
  /** Where in the page's text what is under it starts and ends. */
  from: number
  to: number
}

/** A page's blocks: what is above its first heading, then each heading and what is under it, as remark-parse reads them. */
const blocksOf = (text: string): Block[] => {
  const blocks: Block[] = [{ level: 0, heading: '', nodes: [], from: 0, to: text.length }]
  for (const node of parseMarkdown(text).children) {
    if (node.type === 'heading') {
      blocks.at(-1)!.to = node.position!.start.offset!
      blocks.push({ level: node.depth, heading: textOf(node), nodes: [], from: node.position!.end.offset!, to: text.length })
    } else blocks.at(-1)!.nodes.push(node)
  }
  return blocks
}

/** The folders a list links to, in order: the first link in each of its items, as `./<id>/page.md`. */
const listedIn = (nodes: readonly RootContent[]): Id[] =>
  nodes.flatMap((node) =>
    node.type !== 'list'
      ? []
      : node.children.flatMap((item) => {
          const [first] = item.children.flatMap((block) => (block.type === 'paragraph' ? block.children.filter((inline) => inline.type === 'link') : []))
          const id = first && /^(?:\.\/)?([a-z0-9-]+)\/page\.md$/.exec(first.url)?.[1]
          return id ? [id] : []
        })
  )

/**
 * A document's parts, or a part's, where they come in its words: the list
 * after the comment under their heading, and the closing words after it, to
 * the page's line. Undefined where it has none.
 */
const partsListed = (text: string): { ids: Id[]; closing?: string } | undefined => {
  const block = blocksOf(text).find(({ level, heading: title, nodes }) => level === 2 && title === 'Parts' && nodes[0]?.type === 'html' && nodes[0].value.trim() === PARTS)
  const list = block?.nodes[1]
  if (!block || list?.type !== 'list') return undefined
  const line = block.nodes.findIndex((node) => node.type === 'thematicBreak')
  const closing = readWords(text.slice(list.position!.end.offset, line >= 0 ? block.nodes[line].position!.start.offset : block.to).trim())
  return { ids: listedIn([list]), ...(closing ? { closing } : {}) }
}

/**
 * A document's words, or a part's, and its closing words after its parts:
 * after their list, or where it has none, after the comment that says where
 * they would come.
 */
const wordsAround = (words: string | undefined, listed: ReturnType<typeof partsListed>): [string | undefined, string | undefined] => {
  if (listed) return [words, listed.closing]
  if (!words?.includes(PARTS)) return [words, undefined]
  const [before, after] = words.split(PARTS).map((said) => said.trim() || undefined)
  return [before, after]
}

/**
 * The passages a page's words link to, read from their own pages, and the
 * words with each in its place again. Undefined words have none.
 */
const withPassages = (folder: ReadonlyMap<string, string>, at: string, from: string, words: string | undefined, listed: string | string[] | undefined): { text?: string; passages?: Passage[] } => {
  if (!Array.isArray(listed) || listed.length === 0) return words === undefined ? {} : { text: words }
  const lines = (words ?? '').split('\n')
  const passages = listed.map((id): Passage => {
    const file = `${at}/${id}/${PAGE}`
    const raw = folder.get(file)
    if (raw === undefined) throw new PageError(from, `It lists ${id}, which has no ${file}.`)
    const page = pageOf(raw, file, 'passage', /^(.*)$/, 'what it is about')
    const kept = page.kept
    const said = one(kept?.id)
    if (!said) throw new PageError(file, `It does not say what passage it is, as <!-- passage: {id: "…"} --> under its heading.`)
    if (page.words === undefined) throw new PageError(file, 'It has no words.')
    const line = lines.findIndex((each) => each.endsWith(`](./${id}/${PAGE})`))
    if (line < 0) throw new PageError(from, `Its words have no line with only a link to ./${id}/${PAGE}, which it lists as a passage of them.`)
    const mark = lines[line].slice(0, lines[line].indexOf('[')).trim() || undefined
    // Several items have their own marks on their page: the one here is only for the link to be in the list.
    const text = one(kept?.as) === 'items' ? page.words : marked(mark, page.words, one(kept?.indent) !== undefined ? Number(one(kept?.indent)) : mark ? usualIndent(mark) : 0)
    lines[line] = text
    return { id: said, title: page.title, text, ...(one(kept?.policy) ? { policy: one(kept?.policy) } : {}), ...(Array.isArray(kept?.also) ? { also: kept.also } : {}), ...(Array.isArray(kept?.readWith) ? { readWith: kept.readWith } : {}) }
  })
  return { text: lines.join('\n'), passages }
}

/** What is under a second-level heading. */
const under = (text: string, title: string): RootContent[] => blocksOf(text).find((block) => block.level === 2 && block.heading === title)?.nodes ?? []

/**
 * A page: its title, what is said of it, its words, and what is below its
 * line, the links. The words are as they were written, or undefined where
 * there are none, or they are its policy's.
 */
const pageOf = (raw: string, file: string, kind: string, title: RegExp, shape: string) => {
  const text = raw.replace(/\r\n?/g, '\n')
  const top = blocksOf(text).find(({ level }) => level === 1)
  const named = top && title.exec(top.heading)
  if (!top || !named) throw new PageError(file, `It has no title, as “# ${shape}”.`)
  const [first] = top.nodes
  const kept = first?.type === 'html' ? readSaid(first.value, kind, file) : undefined
  const line = top.nodes.findIndex((node) => node.type === 'thematicBreak')
  const body = top.nodes.slice(kept ? 1 : 0, line >= 0 ? line : undefined)
  const from = kept ? first.position!.end.offset! : top.from
  const to = line >= 0 ? top.nodes[line].position!.start.offset! : top.to
  const theirs = body[0]?.type === 'html' && body[0].value.trim() === POLICY_WORDS
  const words = readWords(text.slice(from, to).trim())
  return { title: named[1] ?? '', kept, words: theirs || !words ? undefined : words, below: line >= 0 ? top.nodes.slice(line + 1) : [] }
}

/**
 * A page's text, or its comments', with each link into a parent's documents,
 * as the words that mean them are written, back as those words: see
 * `parentLinksOf`. Any other link is the words' own.
 */
export const withoutParentLinks = (handbook: Partial<Pick<Handbook, 'origins'>>) => {
  const folders = Object.values(handbook.origins ?? {}).flatMap((origin) => (origin.kind === 'parent' && origin.folder ? [origin.folder] : []))
  return (text: string, file: string): string => {
    let read = text
    for (const folder of folders) {
      const to = escapeRegExp(path.posix.relative(path.posix.dirname(file), folder))
      read = read.replace(new RegExp(`\\[((?:\\\\.|[^\\]\\\\])+)\\]\\(${to}/[^)\\s]*page\\.md(?:#[a-z0-9-]+)?\\)`, 'g'), '$1')
    }
    return read
  }
}

/** The articles and chapters, read back from their pages: their order, words, and what is said of each. */
export const structureFromPages = (folder: ReadonlyMap<string, string>, handbook: Pick<Handbook, 'organization' | 'committees'>): { title?: string; articles: Article[]; chapters: Chapter[] } => {
  const pageAt = (file: string, from: string, id: Id) => {
    const text = folder.get(file)
    if (text === undefined) throw new PageError(from, `It lists ${id}, which has no ${file}.`)
    return text
  }
  const bylawsFile = `${BYLAWS}/${PAGE}`
  const bylaws = folder.get(bylawsFile)
  const listed = bylaws === undefined ? [] : pageOf(bylaws, bylawsFile, 'bylaws', /^(.*)$/, 'Bylaws').below.flatMap((node) => listedIn([node]))
  const articles = listed
    .filter((id) => `${BYLAWS}/${id}` !== CHANGES_FOLDER)
    .map((id): Article => {
      const file = `${articleFolder(id)}/${PAGE}`
      const page = pageOf(pageAt(file, bylawsFile, id), file, 'article', /^Article \d+: (.*)$/, 'Article 1: …')
      const sections = listedIn(page.below).map((sectionId): Section => {
        const sectionFile = `${sectionFolder(id, sectionId)}/${PAGE}`
        const section = pageOf(pageAt(sectionFile, file, sectionId), sectionFile, 'section', /^Section \d+\.\d+(?::(?: (.*))?)?$/, 'Section 1.1: …')
        const ids = section.kept
        const sectionIdSaid = one(ids?.id)
        if (!sectionIdSaid) throw new PageError(sectionFile, `It does not say what section it is, as <!-- section: {id: "…"} --> under its heading.`)
        const also = ids?.also
        const { text, passages } = withPassages(folder, sectionFolder(id, sectionId), sectionFile, section.words, ids?.passages)
        return {
          id: sectionIdSaid,
          title: section.title,
          ...(text !== undefined ? { text } : {}),
          ...(one(ids?.policy) ? { policy: one(ids?.policy) } : {}),
          ...(Array.isArray(also) ? { also } : {}),
          ...(passages ? { passages } : {}),
          ...(one(ids?.covers) ? { covers: one(ids?.covers) } : {}),
        }
      })
      return { id: one(page.kept?.id) ?? id, title: page.title, sections, ...(one(page.kept?.from) ? { from: one(page.kept?.from) } : {}) }
    })

  const chapterIn = (body: string, id: Id): Chapter => {
    const file = `${body}/${id}/${PAGE}`
    const raw = pageAt(file, `${body}/${PAGE}`, id)
    const page = pageOf(raw, file, 'chapter', /^Chapter \d+: (.*)$/, 'Chapter 1: …')
    const kept = page.kept
    const listed = partsListed(raw)
    const [before, after] = wordsAround(page.words, listed)
    // Those of its opening words, and of its closing ones, are each where they are linked to.
    const those = (words: string | undefined) => (Array.isArray(kept?.passages) ? kept.passages.filter((passage) => words?.includes(`](./${passage}/${PAGE})`)) : [])
    const [opening, ending] = [before, after].map((words) => withPassages(folder, `${body}/${id}`, file, words, those(words)))
    const [intro, closing] = [opening.text, ending.text]
    const passages = [...(opening.passages ?? []), ...(ending.passages ?? [])]
    const partsIn = (at: string, from: string, ids: Id[]): Part[] =>
      ids.map((partId) => {
        const partFile = `${at}/${partId}/${PAGE}`
        const partRaw = pageAt(partFile, from, partId)
        const part = pageOf(partRaw, partFile, 'part', /^(.*)$/, 'its heading')
        const ids = part.kept
        const partIdSaid = one(ids?.id)
        if (!partIdSaid) throw new PageError(partFile, `It does not say what part it is, as <!-- part: {id: "…"} --> under its heading.`)
        const listedHere = partsListed(partRaw)
        const [around, closing] = wordsAround(part.words, listedHere)
        const { text, passages } = withPassages(folder, `${at}/${partId}`, partFile, around, ids?.passages)
        const inner = partsIn(`${at}/${partId}`, partFile, listedHere?.ids ?? [])
        return {
          id: partIdSaid,
          title: part.title,
          ...(text !== undefined ? { text } : {}),
          ...(one(ids?.policy) ? { policy: one(ids?.policy) } : {}),
          ...(Array.isArray(ids?.also) ? { also: ids.also } : {}),
          ...(passages ? { passages } : {}),
          ...(one(ids?.covers) ? { covers: one(ids?.covers) } : {}),
          ...(inner.length > 0 ? { parts: inner } : {}),
          ...(closing !== undefined ? { closing } : {}),
        }
      })
    const parts = partsIn(`${body}/${id}`, file, listed?.ids ?? [])
    return {
      id: one(kept?.id) ?? id,
      title: page.title,
      ...(intro !== undefined ? { intro } : {}),
      ...(parts.length > 0 ? { parts } : {}),
      ...(closing !== undefined ? { closing } : {}),
      ...(passages.length > 0 ? { passages } : {}),
      ...(one(kept?.owner) ? { owner: one(kept?.owner) } : {}),
      ...(['membership', 'board'].includes(one(kept?.adoptedBy) ?? '') ? { adoptedBy: one(kept?.adoptedBy) as Chapter['adoptedBy'] } : {}),
      ...(one(kept?.program) === 'yes' ? { program: true as const } : {}),
      procedures: Array.isArray(kept?.procedures) ? kept.procedures : listedIn(under(raw, 'Procedures')),
      ...(one(kept?.standard) ? { standard: one(kept?.standard) } : {}),
      ...(one(kept?.policy) ? { policy: one(kept?.policy) } : {}),
      ...(Array.isArray(kept?.also) ? { also: kept.also } : {}),
      policies: Array.isArray(kept?.policies) ? kept.policies : [],
      ...(one(kept?.from) ? { from: one(kept?.from) } : {}),
    }
  }
  const chaptersOf = (body: string) => listedIn(under(folder.get(`${body}/${PAGE}`) ?? '', 'Chapters')).map((id) => chapterIn(body, id))
  const chapters = [
    ...chaptersOf(MEMBERSHIP),
    ...chaptersOf(leadFolder(handbook)),
    ...Object.keys(handbook.committees)
      .sort()
      .flatMap((id) => chaptersOf(committeeFolder(id))),
  ]
  const title = bylaws === undefined ? undefined : blocksOf(bylaws.replace(/\r\n?/g, '\n')).find(({ level }) => level === 1)?.heading
  return { ...(title !== undefined && title !== BYLAWS_TITLE ? { title } : {}), articles, chapters }
}
