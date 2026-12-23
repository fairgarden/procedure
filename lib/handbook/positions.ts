import { boardName, bodyExists, executiveName, hasBoard, hasExecutive } from './bodies.ts'
import { adHocRef, BOARD, committeeRef, EXECUTIVE, MEMBERSHIP, OFFICERS, type GroupRef } from '../groups.ts'
import { idFrom, type BodyRef, type Handbook, type Id, type Position } from './model.ts'

/**
 * From the roles another service says somebody has to the bodies they are on
 * here. The documents say what positions there are and where each sits; the
 * service that assigns them, `id` or another, says which are whose, by a
 * position's id or its title, or by a committee or group itself for somebody
 * who is simply on it. A role that is none of these means nothing here.
 */

/** "Secretary", "secretary" and "The Secretary" are all one. */
const nameOf = (role: string): Id => idFrom(role.replace(/^the\s+/i, ''))

export const positionsHeld = ({ positions }: Pick<Handbook, 'positions'>, roles: readonly string[]): Position[] => {
  const names = new Set(roles.map(nameOf))
  return Object.values(positions).filter(({ id, title }) => names.has(id) || names.has(nameOf(title)))
}

export const bodiesOf = (
  handbook: Pick<Handbook, 'organization' | 'positions' | 'committees'>,
  /** Every group in no document that is still going, by its id. */
  adHoc: readonly { id: string; createdBy: string }[],
  { sub, roles, member }: { sub: string; roles: readonly string[]; member: boolean }
): GroupRef[] => {
  const names = new Set(roles.map(nameOf))
  const bodies = new Set<GroupRef>(positionsHeld(handbook, roles).flatMap(({ on }) => on.filter((body) => bodyExists(handbook, body))))
  for (const { id, name } of Object.values(handbook.committees)) if (names.has(id) || names.has(nameOf(name))) bodies.add(committeeRef(id))
  // Whoever brought a group together is in it, before anybody has been assigned to it.
  for (const { id, createdBy } of adHoc) if (names.has(id) || createdBy === sub) bodies.add(adHocRef(id))
  // A body itself, for somebody on it in no position: the first officers, before
  // the documents have any positions to assign, are an `officers` role.
  const { organization } = handbook
  // Documents that put nobody among the officers have an executive body that is all of them (as policies/roles.rego has it).
  if (bodies.has(EXECUTIVE) && !Object.values(handbook.positions).some(({ on }) => on.includes('officers'))) bodies.add(OFFICERS)
  if (names.has('officers') || names.has('officer')) bodies.add(OFFICERS)
  if (hasBoard(organization) && (names.has('board') || names.has(nameOf(boardName(organization))))) bodies.add(BOARD)
  if (hasExecutive(organization) && (names.has('executive') || names.has(nameOf(executiveName(organization))))) bodies.add(EXECUTIVE)
  // The officers are on the executive committee, whatever else sits on it. A board's directors are its own.
  if (bodies.has(OFFICERS) && hasExecutive(handbook.organization)) bodies.add(EXECUTIVE)
  if (member) bodies.add(MEMBERSHIP)
  return [...bodies]
}

/** The positions on a body, in the order they were written. */
export const positionsOn = ({ positions }: Pick<Handbook, 'positions'>, body: BodyRef): Position[] =>
  Object.values(positions).filter(({ on }) => on.includes(body) || (body === 'executive' && on.includes('officers')))
