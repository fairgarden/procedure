import type { BodyRef, Handbook, Organization } from './model.ts'
import { apartFromTyped, calling, MEMBERS, votersOf } from './calling.ts'
import { everywhere, rename, reword, saying } from './naming.ts'
import { usualWords } from './usual.ts'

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

const bare = (name: string | undefined): string | undefined => name?.trim().replace(/^the\s+/i, '') || undefined

/**
 * Changes `handbook`: say which of the two there are, and what each is called.
 * What the group has written already says the new name, in place of the old
 * one; a board starts with directors to sit on it, and one that is gone takes
 * with it whoever sat on nothing else.
 */
export const setLeads = (handbook: Handbook, { leads, board, executive, officersApart }: { leads: Leads; board?: string; executive?: string; officersApart?: boolean }): void => {
  const { organization } = handbook
  const before = { acting: actingName(organization), board: hasBoard(organization) ? boardName(organization) : undefined }
  delete organization.leads
  delete organization.board
  delete organization.executive
  delete organization.officersApart
  if (leads !== 'executive') {
    organization.leads = leads
    organization.board = bare(board) ?? USUAL_BOARD
    if (officersApart) organization.officersApart = true
  }
  const called = bare(executive)
  if (leads !== 'board' && called && called.toLowerCase() !== USUAL_EXECUTIVE) organization.executive = called

  rename(
    handbook,
    new Map([
      ...(before.board && hasBoard(organization) ? [[before.board, boardName(organization)] as const] : []),
      [before.acting, actingName(organization)],
    ])
  )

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

/** Changes `handbook`: what whoever votes is called, or that its board alone does. What is written already says so. */
export const setVoters = (handbook: Handbook, { boardRun = false, member }: { boardRun?: boolean; member?: { one: string; many: string } }): void => {
  const { organization } = handbook
  const before = votersOf(organization)
  delete organization.member
  delete organization.boardRun
  if (boardRun) organization.boardRun = true
  if (member && member.many.toLowerCase() !== votersOf(organization).many) organization.member = member
  const change = calling(before, votersOf(organization), bodiesOf(handbook))
  // The article they are in is named for them, too.
  const [was, is] = [before.many === 'directors' ? 'Directors' : 'Membership', organization.boardRun ? 'Directors' : 'Membership']
  reword(handbook, apartFromTyped(handbook.answers, usualWords(), (text) => (text === was ? is : change(text))))
}

/** What the basics and the examples say, as this group would: its own name for whoever acts between meetings, and for whoever votes. */
export const inTheirWords = <T>({ organization, answers }: Pick<Handbook, 'organization'> & Partial<Pick<Handbook, 'answers'>>, written: T): T => {
  const names = new Map([[USUAL_EXECUTIVE, actingName(organization)]])
  if (!organization.member && !organization.boardRun) return saying(written, names)
  // Whoever votes first, while whoever sits on the executive committee is still one of its members.
  const change = calling(MEMBERS, votersOf(organization))
  return saying(
    everywhere(written, apartFromTyped(answers, usualWords(), (text) => (organization.boardRun && text === 'Membership' ? 'Directors' : change(text)))),
    names
  )
}
