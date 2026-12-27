import { boardName, bodyExists, executiveName, hasBoard, hasExecutive } from './bodies.ts'
import { adHocRef, BOARD, committeeRef, EXECUTIVE, MEMBERSHIP, OFFICERS, type GroupRef } from '../groups.ts'
import { fitsAnId, idFrom, titleKey, type BodyRef, type Committee, type Handbook, type Id, type Position } from './model.ts'

/**
 * From the roles another service says somebody has to the bodies they are on
 * here. The documents say what positions there are and where each sits; the
 * service that assigns them, `id` or another, says which are whose, by a
 * position's id or its title, or by a committee or group itself for somebody
 * who is simply on it. A role that is none of these means nothing here.
 */

const withoutThe = (role: string) => role.replace(/^the\s+/i, '')
/** "Secretary", "secretary" and "The Secretary" are all one. */
const nameOf = (role: string): string => titleKey(withoutThe(role))
/** The id those words make, which is the same for any two in other letters than an id has. */
const idOf = (role: string): Id => idFrom(withoutThe(role))

type Named = Pick<Handbook, 'organization' | 'positions' | 'committees'>
type Kept = Position | Committee

/**
 * `loosely`: by an id that something else goes by now, too; and by the id that
 * the words of a role make, where nothing is called that. In other letters
 * than an id has it is no name of anything in particular, but it can be what
 * something here was called before. Only for where what nobody is on, or
 * holds, is somebody else's to do: see `rosterOf`.
 */
interface Reading {
  loosely?: boolean
}

const calledNow = (kept: Kept): string => ('title' in kept ? kept.title : kept.name)

/** What somebody's roles name: no role that has no word in it does. */
const namedBy = ({ organization, positions, committees }: Named, roles: readonly string[], { loosely }: Reading): ReadonlySet<string> => {
  const names = new Set(roles.map(nameOf))
  if (loosely) {
    const called = new Set([...[...Object.values(positions), ...Object.values(committees)].map(calledNow), boardName(organization), executiveName(organization)].map(nameOf))
    for (const role of roles) if (!called.has(nameOf(role))) names.add(idOf(role))
  }
  names.delete('')
  return names
}

const goesBy = (names: ReadonlySet<string>, name: string, { loosely }: Reading): boolean => names.has(nameOf(name)) || (loosely === true && names.has(idOf(name)))

/** The Garden Committee is the committee called "Garden", too. */
const bare = (name: string): string => name.replace(/-committee$/, '')
/** The id that something goes by now, whatever its own is: none for "2. Vorsitzender", which is not `vorsitzender`. */
const idNow = (kept: Kept): string => bare((fitsAnId(calledNow(kept)) && nameOf(calledNow(kept))) || idOf(calledNow(kept)))

/** Something else that goes by the name this one's id is. */
const alsoCalled = ({ positions, committees }: Named, kept: Kept): Kept | undefined =>
  [...Object.values(positions), ...Object.values(committees)].find((other) => other !== kept && idNow(other) === bare(kept.id))

/** What goes by the name that this one had before, which is its id still: a Garden Committee, where the Records Committee was that. */
export const calledAsItWas = (handbook: Named, kept: Kept): string | undefined => {
  const other = idNow(kept) === bare(kept.id) ? undefined : alsoCalled(handbook, kept)
  return other && calledNow(other)
}

/**
 * Whether one of these roles is this position, or being on this committee: by
 * its name, or by its id, which it keeps as its name changes. Its id counts
 * only where nothing else goes by that name by now, as policies/roles.rego has
 * it: a "Garden Committee" that is the Records Committee since is not whoever
 * is on the Garden Committee that came after it.
 */
const isAmong = (handbook: Named, names: ReadonlySet<string>, kept: Kept, reading: Reading): boolean =>
  goesBy(names, calledNow(kept), reading) || (names.has(kept.id) && (reading.loosely || !alsoCalled(handbook, kept)))

export const positionsHeld = (handbook: Named, roles: readonly string[], reading: Reading = {}): Position[] => {
  const names = namedBy(handbook, roles, reading)
  return Object.values(handbook.positions).filter((position) => isAmong(handbook, names, position, reading))
}

export const bodiesOf = (
  handbook: Named,
  /** Every group in no document that is still going, by its id. */
  adHoc: readonly { id: string; createdBy: string }[],
  { sub, roles, member }: { sub: string; roles: readonly string[]; member: boolean },
  reading: Reading = {}
): GroupRef[] => {
  const names = namedBy(handbook, roles, reading)
  const bodies = new Set<GroupRef>(positionsHeld(handbook, roles, reading).flatMap(({ on }) => on.filter((body) => bodyExists(handbook, body))))
  for (const committee of Object.values(handbook.committees)) if (isAmong(handbook, names, committee, reading)) bodies.add(committeeRef(committee.id))
  // Whoever brought a group together is in it, before anybody has been assigned to it.
  for (const { id, createdBy } of adHoc) if (names.has(id) || createdBy === sub) bodies.add(adHocRef(id))
  // A body itself, for somebody on it in no position: the first officers, before
  // the documents have any positions to assign, are an `officers` role.
  const { organization } = handbook
  // Documents that put nobody among the officers have an executive body that is all of them (as policies/roles.rego has it).
  if (bodies.has(EXECUTIVE) && !Object.values(handbook.positions).some(({ on }) => on.includes('officers'))) bodies.add(OFFICERS)
  if (names.has('officers') || names.has('officer')) bodies.add(OFFICERS)
  if (hasBoard(organization) && (names.has('board') || goesBy(names, boardName(organization), reading))) bodies.add(BOARD)
  if (hasExecutive(organization) && (names.has('executive') || goesBy(names, executiveName(organization), reading))) bodies.add(EXECUTIVE)
  // The officers are on the executive committee, whatever else sits on it. A board's directors are its own.
  if (bodies.has(OFFICERS) && hasExecutive(handbook.organization)) bodies.add(EXECUTIVE)
  if (member) bodies.add(MEMBERSHIP)
  return [...bodies]
}

/** Positions that go by one title: a role of that name is each of them, whatever each sits on. */
export const titledAlike = ({ positions }: Pick<Handbook, 'positions'>): Position[][] => {
  const byName = new Map<string, Position[]>()
  for (const position of Object.values(positions)) {
    const name = nameOf(position.title)
    if (name) byName.set(name, [...(byName.get(name) ?? []), position])
  }
  return [...byName.values()].filter(({ length }) => length > 1)
}

/**
 * What another service says somebody is, for whoever sets people up there:
 * each by its name. Its id says nothing they need, and can be what something
 * else is called by now. A group that is in no document goes by its id alone:
 * `as` is that, where its name makes another.
 */
export const rolesThereAre = (handbook: Named, adHoc: readonly { id: Id; name: string }[]): { id: Id; name: string; as?: Id }[] => [
  ...Object.values(handbook.positions).map(({ id, title }) => ({ id, name: title })),
  ...Object.values(handbook.committees).map(({ id, name }) => ({ id, name })),
  ...adHoc.map(({ id, name }) => (nameOf(name) === id ? { id, name } : { id, name, as: id })),
]

/** The positions on a body, in the order they were written. */
export const positionsOn = ({ positions }: Pick<Handbook, 'positions'>, body: BodyRef): Position[] =>
  Object.values(positions).filter(({ on }) => on.includes(body) || (body === 'executive' && on.includes('officers')))
