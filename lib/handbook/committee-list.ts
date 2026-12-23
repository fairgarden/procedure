import { addChapter, addCommittee, adoptedAs, removeCommittee } from '../forms/outline.ts'
import { boardName, inTheirWords } from './bodies.ts'
import { isList, listOf, LISTS, LISTS_OF, nameKey, type ListOf } from './committee-names.ts'
import { listOf as listTerm } from './library/terms.ts'
import { BOARD_LIST_CHAPTER, LIST_CHAPTER, YOUR_COMMITTEES } from './limits.ts'
import { idFrom, policiesHeld, policiesIn, type Chapter, type Committee, type Handbook, type Id, type Position, type StatementPolicy, type Term } from './model.ts'
import { isFixed } from './repository.ts'

/**
 * The lists of committees. A committee that the bylaws give a power of its
 * own, as a seat on the executive committee, is made there, by the section
 * that gives it (see `setIn` in `model.ts`). Every other is made by a policy:
 * the members', in a chapter they adopt, so that another takes a vote of
 * theirs and no change to the bylaws; or the board's, in one that it adopts.
 * Nobody else creates one, and that is so for task forces too, which have a
 * list beside each: one is for a single job, and comes off it once it has
 * reported.
 */
const ofBoard = (list: ListOf): boolean => list === 'board' || list === 'board-task-forces'
const ofTaskForces = (list: ListOf): boolean => list === 'members-task-forces' || list === 'board-task-forces'

/** The term that names them. */
const NAMED = 'added'

type ListTerm = Extract<Term, { type: 'list' }>

const termIn = (policy: Pick<StatementPolicy, 'terms'>): ListTerm | undefined => policy.terms?.find((term): term is ListTerm => term.id === NAMED && term.type === 'list')

/** Where they are listed, in a chapter that can be changed here. */
export const committeeListIn = (handbook: Handbook, list: ListOf): { chapter: Chapter; policy: StatementPolicy } | undefined => {
  for (const chapter of handbook.pnp.chapters) {
    for (const id of policiesHeld(chapter)) {
      const policy = Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined
      if (policy?.kind === 'statement' && isList(policy, list) && !isFixed(handbook, { kind: 'policies', id }) && !isFixed(handbook, { kind: 'chapters', id: chapter.id })) return { chapter, policy }
    }
  }
  return undefined
}

export const placeOf = ({ id }: Pick<Chapter, 'id'>) => `pnp/${id}` as const

const usual = (handbook: Handbook, list: ListOf): Omit<StatementPolicy, 'id'> => {
  const said = (what: string) => ({ kind: 'statement' as const, topic: 'meetings' as const, purpose: `Everyone knows which ${what} there are, and starting another takes no change to the bylaws.` })
  const board = boardName(handbook.organization)
  const named = `{${NAMED}}`
  if (list === 'board') return { ...said('committees'), title: BOARD_LIST_CHAPTER, text: `The ${board} has created these committees, each for a part of its own work: ${named}. It says who is on each, and each answers to it. It can create another, or close one, by a vote at a meeting of its own.` }
  if (list === 'board-task-forces') return { ...said('task forces'), title: 'Task forces of the board', text: `The ${board} has created these task forces, each for a single job: ${named}. It says who is on each. One is done once it has reported to the ${board} on its job, and comes off this list then.` }
  return inTheirWords(
    handbook,
    list === 'members'
      ? {
          ...said('committees'),
          // Where the board is everybody who votes, there is no other kind.
          title: handbook.organization.boardRun ? BOARD_LIST_CHAPTER : LIST_CHAPTER,
          text: `Besides any that the bylaws name, the members have created these committees, each by a vote at a meeting: ${named}. They can create another, or close one, the same way. Each chooses its own head, unless the members choose to elect one. A power that no other committee has comes from the bylaws.`,
        }
      : {
          ...said('task forces'),
          title: 'Task forces',
          text: `The members have created these task forces, each by a vote at a meeting and for a single job: ${named}. Each chooses its own head, unless the members choose to elect one. One is done once it has reported to the members on its job, and comes off this list then.`,
        }
  )
}

/** The other list of whoever has one: they are beside each other. */
const BESIDE = { members: 'members-task-forces', 'members-task-forces': 'members', board: 'board-task-forces', 'board-task-forces': 'board' } as const satisfies Record<ListOf, ListOf>

const startList = (handbook: Handbook, list: ListOf): { chapter: Chapter; policy: StatementPolicy } => {
  const written = usual(handbook, list)
  const beside = committeeListIn(handbook, BESIDE[list])?.chapter
  const chapter = beside ?? addChapter(handbook, usual(handbook, ofBoard(list) ? 'board' : 'members').title)
  if (!beside) adoptedAs(handbook, chapter, ofBoard(list) ? 'board' : 'membership')
  const id = Object.hasOwn(handbook.policies, LISTS[list]) ? idFrom(written.title, Object.keys(handbook.policies), 'policy') : LISTS[list]
  const policy: StatementPolicy = { id, ...written, terms: [listTerm(NAMED, ofTaskForces(list) ? 'The task forces' : 'The committees', [])], ...(ofTaskForces(list) ? {} : { covers: YOUR_COMMITTEES }) }
  handbook.policies[id] = policy
  chapter.policies.push(id)
  return { chapter, policy }
}

/** Changes `handbook`: a committee no words make yet is on the list of them, or the board's, where it is one of those. */
export const enlist = (handbook: Handbook, id: Id): void => {
  const committee = handbook.committees[id]
  if (committee.setIn) return
  const on = listOf(committee)
  const { chapter, policy } = committeeListIn(handbook, on) ?? startList(handbook, on)
  committee.setIn = placeOf(chapter)
  if (committee.head && Object.hasOwn(handbook.positions, committee.head)) handbook.positions[committee.head].setIn ??= committee.setIn
  const list = termIn(policy)
  const named = { id, label: committee.name }
  // Only where its words say who is on it: anywhere else nobody would read the name.
  if (list && policy.text.includes(`{${NAMED}}`)) {
    if (!list.value.some((one) => one.id === id)) list.value.push(named)
    return
  }
  if (list) return
  // Written by hand, and names none a program could read: what it says stays, and these come after it.
  policy.terms = [...(policy.terms ?? []), listTerm(NAMED, 'Those added since', [named])]
  const also = ofBoard(on) ? `The ${boardName(handbook.organization)} has also created` : 'The members have also created'
  policy.text = `${policy.text}\n\n${inTheirWords(handbook, also)} {${NAMED}}.`
}

/** A committee made here, by the way they are made: on the list, where the bylaws do not make it. */
export const createCommittee = (handbook: Handbook, name: string, { of, taskForce, reportsBy, purpose, handles }: Partial<Omit<Committee, 'id' | 'name'>> = {}): Committee => {
  const { id } = addCommittee(handbook, name)
  handbook.committees[id] = { ...handbook.committees[id], ...(of ? { of } : {}), ...(taskForce ? { taskForce, ...(reportsBy ? { reportsBy } : {}) } : {}), ...(purpose ? { purpose } : {}), ...(handles && handles.length > 0 ? { handles: [...handles] } : {}) }
  enlist(handbook, id)
  return handbook.committees[id]
}

/**
 * Changes `handbook`, whose bylaws give the heads of these committees a seat
 * between the members' meetings, by the policy `by`: which makes the
 * committees the bylaws' own, and their heads the members' to elect. One that
 * had a seat by it and is not named any more is on the list of the rest.
 */
export const seatCommittees = (handbook: Handbook, by: Id, names: readonly string[]): void => {
  const inBylaws = handbook.bylaws.articles.flatMap((article) => article.sections.flatMap((section) => (policiesIn(section).includes(by) ? [`bylaws/${article.id}/${section.id}` as const] : [])))[0]
  const inPnp = handbook.pnp.chapters.find((chapter) => policiesHeld(chapter).includes(by))
  const where = inBylaws ?? (inPnp && placeOf(inPnp))
  if (!where) return
  const fixed = (kind: 'committees' | 'positions', id: Id) => isFixed(handbook, { kind, id })
  const headOf = ({ head }: Committee): Position | undefined => (head && Object.hasOwn(handbook.positions, head) && !fixed('positions', head) ? handbook.positions[head] : undefined)
  const wanted = new Set(names.map(nameKey))
  for (const committee of Object.values(handbook.committees)) {
    if (committee.setIn !== where || wanted.has(nameKey(committee.name)) || fixed('committees', committee.id)) continue
    delete committee.setIn
    const head = headOf(committee)
    if (head && !head.on.includes('officers')) {
      head.on = head.on.filter((body) => body !== 'executive')
      delete head.chosen
      delete head.setIn
    }
    enlist(handbook, committee.id)
  }
  const before = committeesNow(handbook)
  for (const name of names) {
    const committee = Object.values(handbook.committees).find((one) => nameKey(one.name) === nameKey(name)) ?? addCommittee(handbook, name)
    if (fixed('committees', committee.id)) continue
    for (const key of ['of', 'taskForce', 'reportsBy'] as const) delete committee[key]
    committee.setIn = where
    const head = headOf(committee)
    if (!head) continue
    if (!head.on.some((body) => body === 'executive' || body === 'officers')) head.on.push('executive')
    head.chosen = 'elected'
    head.setIn = where
  }
  // Those that were on the list are the bylaws' now.
  keepListed(handbook, before)
}

/** The committees there were, before something was changed. */
export const committeesNow = (handbook: Pick<Handbook, 'committees'>): Handbook['committees'] => structuredClone(handbook.committees)

/**
 * Changes `handbook`: each list says of each committee on it what was changed
 * since `before`, by whichever way. One that is gone, or is made somewhere
 * else, comes off it, and one with another name has that. The words around
 * them are the group's, and stay.
 */
export const keepListed = (handbook: Handbook, before: Handbook['committees']): void => {
  for (const list of LISTS_OF) keepOneListed(handbook, before, list)
}

const keepOneListed = (handbook: Handbook, before: Handbook['committees'], on: ListOf): void => {
  const found = committeeListIn(handbook, on)
  const list = found && termIn(found.policy)
  if (!found || !list) return
  const { chapter, policy } = found
  const listed = list.value.flatMap((one) => {
    // Listed by name alone, and no committee here.
    if (!Object.hasOwn(before, one.id)) return [one]
    const now = Object.hasOwn(handbook.committees, one.id) ? handbook.committees[one.id] : undefined
    if (!now || listOf(now) !== on || now.setIn !== placeOf(chapter)) return []
    return [one.label === before[one.id].name ? { ...one, label: now.name } : one]
  })
  const emptied = listed.length === 0 && list.value.length > 0
  list.value = listed
  if (!emptied || policy.text !== usual(handbook, on).text) return
  // With none, it says nothing.
  delete handbook.policies[policy.id]
  chapter.policies = chapter.policies.filter((id) => id !== policy.id)
  const { id: _id, title: _title, adoptedBy: _adoptedBy, owner: _owner, policies, procedures, ...words } = chapter
  if (policies.length + procedures.length + Object.keys(words).length === 0) handbook.pnp.chapters = handbook.pnp.chapters.filter((one) => one !== chapter)
}

/** Changes `handbook`: a committee is made by these words, as the bylaws' section that gives it its power; or by the list of them, where those are left out. */
export const makeBy = (handbook: Handbook, id: Id, where: Committee['setIn'], before: Handbook['committees']): void => {
  const committee = handbook.committees[id]
  const list = committeeListIn(handbook, listOf(committee))
  if (where ? committee.setIn === where : committee.setIn && (!committee.setIn.startsWith('bylaws/') || (list && committee.setIn === placeOf(list.chapter)))) return
  const head = committee.head && Object.hasOwn(handbook.positions, committee.head) ? handbook.positions[committee.head] : undefined
  if (head && head.setIn === committee.setIn) delete head.setIn
  delete committee.setIn
  if (!where) return enlist(handbook, id)
  committee.setIn = where
  if (head) head.setIn ??= where
  keepListed(handbook, before)
}

/** Changes `handbook`: a committee that was on one list, `before`, and is somebody else's now is on theirs. One made by other words is still made by those. */
export const relist = (handbook: Handbook, id: Id, before: Handbook['committees']): void => {
  const committee = handbook.committees[id]
  const from = committeeListIn(handbook, listOf(before[id]))
  if (committee.setIn && !(from && committee.setIn === placeOf(from.chapter))) return
  const head = committee.head && Object.hasOwn(handbook.positions, committee.head) ? handbook.positions[committee.head] : undefined
  if (head?.setIn === committee.setIn) delete head?.setIn
  delete committee.setIn
  enlist(handbook, id)
  keepListed(handbook, before)
}

/** Changes `handbook`: a task force has reported, so it is done, and off the list with whoever was only on it. */
export const endTaskForce = (handbook: Handbook, id: Id): void => {
  if (!Object.hasOwn(handbook.committees, id) || !handbook.committees[id].taskForce) return
  const before = committeesNow(handbook)
  removeCommittee(handbook, id)
  keepListed(handbook, before)
}

/**
 * What was done to a list the members adopted, or the board, where that goes
 * back on none of it: there are more on it, or all that is off it is a task
 * force, which was only ever there until it had reported.
 */
export const doneToList = (was: StatementPolicy | undefined, is: StatementPolicy | undefined, same: (one: unknown, other: unknown) => boolean): 'adds' | 'finishes' | undefined => {
  const list = was && LISTS_OF.find((each) => isList(was, each))
  if (!was || !list || (is && !isList(is, list))) return undefined
  const [old, now] = [termIn(was)?.value, is ? termIn(is)?.value : []]
  if (!old || !now) return undefined
  const bare = (policy: StatementPolicy) => ({ ...policy, terms: policy.terms?.map((term) => (term.id === NAMED ? { ...term, value: [] } : term)) })
  if (is && !same(bare(was), bare(is))) return undefined
  const on = (all: typeof old, one: (typeof old)[number]) => all.some((other) => same(one, other))
  const [less, more] = [old.some((one) => !on(now, one)), now.some((one) => !on(old, one))]
  if (less && !ofTaskForces(list)) return undefined
  return more ? 'adds' : 'finishes'
}
