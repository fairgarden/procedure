import { additionsSaid } from './additions.ts'
import { apartFromTyped, calling, MEMBERS, votersOf, type Named } from './calling.ts'
import { pathOf } from './files.ts'
import { isFixed } from './repository.ts'
import { BodyRef, decides, type Article, type Handbook, type Inconsistency, type Organization, type Position, type Source } from './model.ts'
import { everywhere, rename, saying } from './naming.ts'
import { saidFor, type Answers, type Question } from './questions.ts'
import { usualWords, writtenBy } from './usual.ts'
import { digestOfThing } from './written.ts'

/**
 * Who acts for the organization between its members' meetings. Most small
 * groups have an executive committee, of the officers and whoever sits with
 * them. Some have a board of directors instead; and some have both, where the
 * executive committee is the board's and acts for it between its meetings.
 * They are two bodies, whatever each is called.
 */
export const LEADS = ['executive', 'board', 'both'] as const
export type Leads = (typeof LEADS)[number]

export const USUAL_BOARD = 'Board of Directors'
export const USUAL_EXECUTIVE = 'executive committee'

type Led = Pick<Organization, 'leads' | 'board' | 'executive'>

export const hasBoard = ({ leads }: Led): boolean => leads === 'board' || leads === 'both'
export const hasExecutive = ({ leads }: Led): boolean => leads !== 'board'

/** The one that looks after what no committee does: the board, where there is one. */
export const leadOf = (organization: Led): 'board' | 'executive' => (hasBoard(organization) ? 'board' : 'executive')

export const boardName = ({ board }: Led): string => board ?? USUAL_BOARD
/** In the middle of a sentence, after "the". */
export const executiveName = ({ executive }: Led): string => executive ?? USUAL_EXECUTIVE

/** The one that acts between the members' meetings as the examples tell it, where they say "the executive committee". */
export const actingName = (organization: Led): string => (hasExecutive(organization) ? executiveName(organization) : boardName(organization))

/** What an officer sits on, besides the officers, unless somebody says otherwise. */
export const officerSeats = (organization: Led & Pick<Organization, 'officersApart'>): BodyRef[] => [
  'officers',
  ...(hasBoard(organization) && !organization.officersApart ? (['board'] as const) : []),
  ...(hasExecutive(organization) ? (['executive'] as const) : []),
]

export const bodyExists = ({ organization, committees }: Pick<Handbook, 'organization' | 'committees'>, body: BodyRef): boolean => {
  if (body === 'officers') return true
  if (body === 'board') return hasBoard(organization)
  if (body === 'executive') return hasExecutive(organization)
  return Object.hasOwn(committees, body.slice('committee:'.length))
}

/** Who decided something: everybody who votes, or another body of the organization's. */
export type Deciding = 'membership' | BodyRef

/** Whether there is such a body. */
export const canDecide = (handbook: Pick<Handbook, 'organization' | 'committees'>, body: string): body is Deciding => body === 'membership' || (BodyRef.safeParse(body).success && bodyExists(handbook, body as BodyRef))

/** What a body is called in a sentence: "the members", "the Board of Directors", "the Events Committee". */
export const decidingName = ({ organization, committees }: Pick<Handbook, 'organization' | 'committees'>, body: Deciding): string => {
  if (body === 'membership') return `the ${votersOf(organization).many}`
  if (body === 'board') return `the ${boardName(organization)}`
  if (body === 'executive') return `the ${executiveName(organization)}`
  if (body === 'officers') return 'the officers'
  const id = body.slice('committee:'.length)
  return `the ${Object.hasOwn(committees, id) ? committees[id].name : id}`
}

const bare = (name: string | undefined): string | undefined => name?.trim().replace(/^the\s+/i, '') || undefined

/**
 * Changes `handbook`: say which of the two there are, and what each is called.
 * What the group has written already says the new name, in place of the old
 * one; a board starts with directors to sit on it, and one that is gone takes
 * with it whoever sat on nothing else.
 */
export const setLeads = (handbook: Handbook, { leads, board: named, executive, officersApart }: { leads: Leads; board?: string; executive?: string; officersApart?: boolean }): void => {
  const { organization } = handbook
  const before = { acting: actingName(organization), board: hasBoard(organization) ? boardName(organization) : undefined, executive: hasExecutive(organization) ? executiveName(organization) : undefined }
  delete organization.leads
  delete organization.board
  delete organization.executive
  delete organization.officersApart
  if (leads !== 'executive') {
    organization.leads = leads
    organization.board = bare(named) ?? USUAL_BOARD
    if (officersApart) organization.officersApart = true
  }
  const called = bare(executive)
  if (leads !== 'board' && called && called.toLowerCase() !== USUAL_EXECUTIVE) organization.executive = called

  const board = before.board && hasBoard(organization) ? [[before.board, boardName(organization)] as const] : []
  const itself = before.executive && hasExecutive(organization) ? [[before.executive, executiveName(organization)] as const] : []
  rename(handbook, new Map([...board, [before.acting, actingName(organization)]]), new Map([...board, ...itself]))

  for (const position of Object.values(handbook.positions)) {
    const on = position.on.filter((body) => bodyExists(handbook, body))
    if (on.length === position.on.length) continue
    position.on = on
    if (on.length === 0) delete handbook.positions[position.id]
  }
  if (!hasBoard(organization)) for (const committee of Object.values(handbook.committees)) delete committee.of
}

/** Put every officer where an officer sits, and leave what committees they are on. */
export const seatOfficers = ({ organization, positions }: Handbook): void => {
  for (const position of Object.values(positions)) {
    if (position.on.includes('officers')) position.on = [...officerSeats(organization), ...position.on.filter((body) => body.startsWith('committee:'))]
  }
}

/** Whether the head of each committee sits on the executive committee, as in most groups, or the group answered otherwise. */
export const headsSit = (handbook: Pick<Handbook, 'answers'>): boolean => {
  const seated = saidFor(handbook, 'leading')?.seated
  return !Array.isArray(seated) || seated.some((who) => who === 'heads')
}

/** Whether somebody was elected to where they sit, and not only for a committee they head. */
export const isElected = ({ covers, chosen }: Pick<Position, 'covers' | 'chosen'>): boolean => covers === 'leading' || chosen === 'elected'

/** Somebody has to be able to sit on a new board. */
export const seatDirectors = (handbook: Handbook): void => {
  if (!hasBoard(handbook.organization) || Object.values(handbook.positions).some(({ on }) => on.includes('board'))) return
  handbook.positions.director ??= { id: 'director', title: 'Director', on: [], chosen: 'elected' }
  handbook.positions.director.on.push('board')
}

/** What it calls each body it has: its board, whoever acts between meetings, and its committees. */
const bodiesOf = ({ organization, committees }: Pick<Handbook, 'organization' | 'committees'>): string[] => [
  ...(hasBoard(organization) ? [boardName(organization)] : []),
  actingName(organization),
  ...Object.values(committees).map(({ name }) => name),
]

const textsIn = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : []

/** What is noted for the group to look over once whoever votes is called something else. */
const CALLED = 'what-whoever-votes-is-called'
const LISTED = 8

/**
 * Changes `handbook`: what whoever votes is called, or that its board alone
 * does. What a basic or an example wrote says so from now on, just as it would
 * had it been written afterwards. What the group wrote is left as it is, and
 * noted for it to look over where it uses the word there was before.
 */
export const setVoters = (handbook: Handbook, { boardRun = false, member, sends }: { boardRun?: boolean; member?: { one: string; many: string }; sends?: { one: string; many: string } }): void => {
  const { organization, bylaws, pnp } = handbook
  const before = votersOf(organization)
  const covered = bylaws.articles.flatMap(({ sections }) => sections.flatMap(({ covers }): Source[] => (covers ? [`basic:${covers}`] : [])))
  const sources = [...new Set([...Object.values(handbook.written ?? {}).map(({ by }) => by), ...covered, ...Object.values(handbook.positions).flatMap(({ covers }): Source[] => (covers ? [`basic:${covers}`] : []))])]
  // As it is said of any group, too: a rule let be when this became a federation, or its board's alone, has those words.
  const { sends: _sends, boardRun: _boardRun, ...people } = organization
  const library = new Map(sources.map((by) => [by, [...new Set([handbook, { ...handbook, organization: people }].flatMap((whose) => textsIn(writtenBy(whose, by))))]]))
  const was = new Map([...library].map(([by, texts]) => [by, inTheirWords(handbook, texts)]))
  delete organization.member
  delete organization.boardRun
  delete organization.sends
  if (sends) organization.sends = sends
  if (boardRun) organization.boardRun = true
  if (member && member.many.toLowerCase() !== votersOf(organization).many.toLowerCase()) organization.member = member
  const after = votersOf(organization)
  if (before.one === after.one && before.many === after.many && before.meeting === after.meeting) return

  // What each wrote, by what it said before: the same words can be somebody who votes in one, and anybody at all in another.
  const now = new Map([...library].map(([by, texts]) => [by, new Map(inTheirWords(handbook, texts).map((text, index) => [was.get(by)![index], text]))]))
  const change = apartFromTyped(handbook, usualWords(), calling(before, after, bodiesOf(handbook)))
  const theirs: string[] = []
  const said = <T>(thing: T, from: readonly Source[], named: string | undefined, untouched: (text: string) => boolean = () => false): T => {
    const words = from.flatMap((by) => now.get(by) ?? [])
    let kept = false
    const written = everywhere(thing, (text) => {
      const known = words.find((each) => each.has(text))?.get(text)
      if (known !== undefined) return known
      // Written by a release that said it otherwise: still not the group's.
      if (untouched(text)) return change(text)
      kept ||= change(text) !== text
      return text
    })
    if (kept && named) theirs.push(named)
    return written
  }

  for (const kind of ['policies', 'procedures'] as const) {
    for (const [id, thing] of Object.entries(handbook[kind])) {
      if (isFixed(handbook, { kind, id })) continue
      const path = pathOf(kind, id)
      const note = handbook.written?.[path]
      const asWritten = note !== undefined && note.digest === digestOfThing(thing)
      const added = 'kind' in thing && decides(thing) ? additionsSaid(thing) : () => false
      const written = said(thing, note ? [note.by] : [], thing.title, (text) => asWritten && !added(text))
      ;(handbook[kind] as Record<string, typeof thing>)[id] = written
      if (asWritten) handbook.written = { ...handbook.written, [path]: { ...note, digest: digestOfThing(written) } }
    }
  }
  const sourcesOf = ({ covers, policy, also = [] }: Article['sections'][number]): Source[] => [
    ...(covers ? [`basic:${covers}` as const] : []),
    ...[...(policy ? [policy] : []), ...also].flatMap((id) => handbook.written?.[pathOf('policies', id)]?.by ?? []),
  ]
  bylaws.articles = bylaws.articles.map((article) => {
    if (isFixed(handbook, { kind: 'articles', id: article.id })) return article
    const { sections, ...rest } = article
    return { ...said(rest, sections.flatMap(sourcesOf), article.title), sections: sections.map((section) => said(section, sourcesOf(section), section.title)) }
  })
  pnp.chapters = pnp.chapters.map((chapter) => {
    if (isFixed(handbook, { kind: 'chapters', id: chapter.id })) return chapter
    const from = [...chapter.policies.map((id) => pathOf('policies', id)), ...chapter.procedures.map((id) => pathOf('procedures', id))]
    return said(chapter, from.flatMap((path) => handbook.written?.[path]?.by ?? []), chapter.title)
  })
  for (const [id, position] of Object.entries(handbook.positions)) if (!isFixed(handbook, { kind: 'positions', id })) handbook.positions[id] = said(position, position.covers ? [`basic:${position.covers}`] : [], position.title)
  for (const [id, committee] of Object.entries(handbook.committees)) if (!isFixed(handbook, { kind: 'committees', id })) handbook.committees[id] = said(committee, [], committee.name)

  const rest = (handbook.inconsistencies ?? []).filter(({ id }) => id !== CALLED)
  const places = [...new Set(theirs)]
  const listed = places.length > LISTED ? `${places.slice(0, LISTED).map((title) => `“${title}”`).join(', ')}, and ${places.length - LISTED} more` : places.map((title) => `“${title}”`).join(', ')
  const note: Inconsistency = {
    id: CALLED,
    title: 'What whoever votes is called',
    question: `Whoever votes was called “${before.many}”, and is called “${after.many}” now. Should what the group wrote itself say so too?`,
    says: `These use the word there was before, in the group’s own words, which were not changed: ${listed}.`,
    policies: [],
  }
  if (places.length > 0) handbook.inconsistencies = [...rest, note]
  else if (rest.length > 0) handbook.inconsistencies = rest
  else delete handbook.inconsistencies
}

/**
 * The answers, with what was left as it was asked in the library's own words
 * again. A question is asked in the group's words; and what nobody changed in
 * it is not something they typed.
 */
export const asInLibrary = (handbook: Pick<Handbook, 'organization' | 'answers'>, questions: readonly Question[], answers: Answers): Answers => {
  const usual = questions.flatMap((question) => (question.kind === 'text' || question.kind === 'rows' ? textsIn([question.value, question.elsewhere]) : []))
  const back = new Map(inTheirWords(handbook, usual).flatMap((text, index) => (text === usual[index] ? [] : [[text, usual[index]] as const])))
  if (back.size === 0) return answers
  const ours = (text: string) => back.get(text) ?? text
  return { ...answers, text: (id) => ours(answers.text(id)), rows: (id) => answers.rows(id).map((row) => Object.fromEntries(Object.entries(row).map(([column, text]) => [column, ours(text)]))) }
}

/** What the basics and the examples say, as this group would: its own name for whoever acts between meetings, and for whoever votes. */
export const inTheirWords = <T>(handbook: Pick<Handbook, 'organization'> & Named, written: T): T => {
  const { organization } = handbook
  const names = new Map([[USUAL_EXECUTIVE, actingName(organization)]])
  if (!organization.member && !organization.boardRun) return saying(written, names)
  // Whoever votes first, while whoever sits on the executive committee is still one of its members.
  const change = calling(MEMBERS, votersOf(organization))
  return saying(
    everywhere(written, apartFromTyped(handbook, usualWords(), (text) => (organization.boardRun && text === 'Membership' ? 'Directors' : change(text)))),
    names
  )
}
