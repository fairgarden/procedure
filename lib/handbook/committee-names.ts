import { ON_LIST } from './limits.ts'
import { fitsAnId, idFrom, titleKey, type Committee, type Handbook, type Id, type Joining, type Organization, type Policy, type Position } from './model.ts'

/** What a committee is called, however somebody typed it, and which policies list them: see `committee-list.ts`. */

/** "Compost" is the Compost Committee, or the Compost Task Force; and "Tool crew" is what it is. */
export const inFull = (name: string, taskForce = false): string =>
  (/\b(committee|team|group|crew|council|circle|club|board|task force|working group|panel)\b/i.test(name) ? name : `${name} ${taskForce ? 'Task Force' : 'Committee'}`)

/** What tells two names apart: "The Membership Committee" and "Membership" are one. */
export const nameKey = (name: string): string => name.toLowerCase().replace(/^the\s+/, '').replace(/&/g, 'and').replace(/\s+committee$/, '').trim()

/** The committee somebody means by a name, as an answer to a question has it: "the Events Committee". */
export const committeeNamed = ({ committees }: Pick<Handbook, 'committees'>, name: string): Id | undefined => Object.values(committees).find((committee) => nameKey(committee.name) === nameKey(name))?.id

/** How somebody comes to be on a committee, in words. Who may be on one at all is for another policy to say. */
export const JOINING_SAID: Readonly<Record<Joining, string>> = {
  open: 'Anybody who may be on it can join by themselves.',
  head: 'Whoever wants to join asks its head.',
  vote: 'It votes on who joins.',
}

/** What a committee's head is called, unless somebody says otherwise. */
export const headTitle = (name: string): string => `${name} Head`

/**
 * A committee's head, where the committee has taken another name and their
 * title is still from the one it was made with, which its id has: “Garden
 * Committee Head”, of the Records Committee. That of a Garden Committee made
 * since would be the same.
 */
export const headAsWas = ({ positions }: Pick<Handbook, 'positions'>, { id, name, head }: Pick<Committee, 'id' | 'name' | 'head'>): Position | undefined => {
  const position = head !== undefined && Object.hasOwn(positions, head) ? positions[head] : undefined
  if (!position || !name) return undefined
  if (titleKey(position.title) === titleKey(headTitle(name)) || !fitsAnId(position.title)) return undefined
  const title = idFrom(position.title, [], '')
  // With a number after it, where that id was another's.
  return [id, id.replace(/-\d+$/, '')].some((made) => title === `${made}-head`) ? position : undefined
}

/**
 * The kinds of committee there are, by who creates one, which is where it is
 * kept: the bylaws; the members, by a vote, in a chapter they adopt; or the
 * board, for a part of its own work, in a chapter it adopts. The members and
 * the board create task forces the same way, each for one job and then done.
 */
export const COMMITTEE_KINDS = ['organization', 'member', 'board'] as const
export type CommitteeKind = (typeof COMMITTEE_KINDS)[number]

export const committeeKind = ({ boardRun }: Pick<Organization, 'boardRun'>, { of, setIn }: Pick<Committee, 'of' | 'setIn'>): CommitteeKind =>
  of === 'board' ? 'board' : setIn?.startsWith('bylaws/') ? 'organization' : boardRun ? 'board' : 'member'

/** What each list is called by, where nobody has another in its place: see `standards.ts`. */
export const LISTS = {
  members: 'committees-the-members-created',
  'members-task-forces': 'task-forces-the-members-created',
  board: 'the-boards-committees',
  'board-task-forces': 'the-boards-task-forces',
} as const
export type ListOf = keyof typeof LISTS
export const LISTS_OF = Object.keys(LISTS) as ListOf[]

/** Which list a committee is on, where no other words make it. */
export const listOf = ({ of, taskForce }: Pick<Committee, 'of' | 'taskForce'>): ListOf => (of === 'board' ? (taskForce ? 'board-task-forces' : 'board') : taskForce ? 'members-task-forces' : 'members')

/** What a committee on a list is, besides on it. */
export const onList = (list: ListOf): Pick<Committee, 'of' | 'taskForce'> => ({ ...(list.startsWith('board') ? { of: 'board' as const } : {}), ...(list.endsWith('task-forces') ? { taskForce: true as const } : {}) })

const STANDARD = 'procedure.fairgarden.org/policies/additional-committees'

/** Whether a policy is the list of the committees that the members created, or that the board did, or of their task forces. */
export const isList = ({ id, standard, kind }: Pick<Policy, 'id' | 'standard' | 'kind'>, list: ListOf): boolean => kind === 'statement' && (standard ? list === 'members' && standard === STANDARD : id === LISTS[list])

/** What the form says makes a committee: a section of the bylaws, or a list it is on. Nothing, where nothing does yet, which is not for saving it to settle. */
export const madeByOn = (committee: Committee): string => (committee.setIn?.startsWith('bylaws/') ? committee.setIn : committee.setIn ? ON_LIST[listOf(committee)] : '')
