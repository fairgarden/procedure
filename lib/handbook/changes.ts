import { canonical, changedFiles, filesOf, treeOf, type ChangeKind } from './files.ts'
import { isAgreeing, isBinding } from './bindings.ts'
import { headsSit, isElected } from './bodies.ts'
import { committeesWithin, goesBackOn, meansOtherwise } from './budget-changes.ts'
import { holderOf } from './inherit.ts'
import { policiesHeld, type Handbook, type Id, type Policy } from './model.ts'
import { homesOf } from './placement.ts'

/**
 * What a draft touches, as the people who look after each part would see it:
 * which decides whose approval it takes. Anything that says who looks after
 * what, or how the documents change, is for the executive committee, or the board.
 */
export interface Touched {
  /** Anything in the bylaws: its articles, a policy in them, or how they are changed. */
  bylaws: boolean
  /** Committees whose chapters it touches: as they are, and as it would have them. */
  committees: Id[]
  /** Something no committee looks after. */
  lead: boolean
  /** Something the members adopt, or go back on: what they adopted once is theirs to change. */
  members?: 'adopt' | 'change'
  /** The chapters it touches, for showing. */
  chapters: Id[]
}

const differs = (a: unknown, b: unknown) => canonical(a ?? null) !== canonical(b ?? null)

const speaksForAll = (policy: Policy): boolean => isBinding(policy) || isAgreeing(policy)

/** The organizations whose rules bind this one: the parents it follows. */
const parentsOf = ({ origins }: Handbook): Id[] =>
  Object.values(origins)
    .flatMap(({ id, kind }) => (kind === 'parent' ? [id] : []))
    .sort()

/** What of the organization's own settings says who decides, which nobody can change without them. A body's name is one: whoever is assigned to that name is on it. */
const governedBy = ({ organization: { leads, board, executive, officersApart, boardRun, member, sends } }: Handbook) => ({ leads, board, executive, officersApart, boardRun, member, sends })

export const touchedBy = (before: Handbook, after: Handbook): Touched => {
  const policies = [...new Set([...Object.keys(before.policies), ...Object.keys(after.policies)])].filter((id) =>
    differs(before.policies[id], after.policies[id])
  )
  const procedures = new Set(
    [...new Set([...Object.keys(before.procedures), ...Object.keys(after.procedures)])].filter((id) =>
      differs(before.procedures[id], after.procedures[id])
    )
  )
  const homes = [homesOf(before), homesOf(after)]
  const changedPolicies = new Set(policies)

  // Which officers there are is the bylaws' to say, so to add one is to amend them.
  const positions = [...new Set([...Object.keys(before.positions), ...Object.keys(after.positions)])].filter((id) =>
    differs(before.positions[id], after.positions[id])
  )
  // So is who else sits with them, but for the head of each committee, where the bylaws have those sit: one that heads nothing any more is not one.
  // Nor is somebody elected to it, whatever else they head.
  const elected = new Set([before, after].flatMap(({ positions: there }) => Object.values(there).flatMap((position) => (isElected(position) ? [position.id] : []))))
  const seated = [before, after].map(({ positions: there, committees }) => {
    const heads = new Set(headsSit(before) ? Object.values(committees).flatMap(({ head }) => (head && !elected.has(head) ? [head] : [])) : [])
    return new Set(Object.values(there).flatMap(({ id, on }) => (on.includes('executive') && !heads.has(id) ? [id] : [])))
  })
  const isOffice = (id: Id) => [before, after].some((handbook) => handbook.positions[id]?.on.some((body) => body === 'officers' || body === 'board')) || seated.some((sits) => sits.has(id))

  // In them before or after: taking a rule out of the bylaws is an amendment as much as putting one in.
  const bylaws =
    differs(before.bylaws, after.bylaws) ||
    // Who has a vote, and who acts for them, is theirs to say; and so is whose rules bind them, beside their own.
    differs(governedBy(before), governedBy(after)) ||
    differs(parentsOf(before), parentsOf(after)) ||
    policies.some((id) => homes.some((home) => home.get(id)?.place === 'bylaws')) ||
    positions.some(isOffice) ||
    [...seated[1]].some((id) => !seated[0].has(id)) ||
    headsSit(before) !== headsSit(after)

  const committees = new Set<Id>()
  const chapters = new Set<Id>()
  let members: Touched['members']
  // Before or after: to take one from them, or to say that they adopted it, is theirs as well. A parent's is its own members', who adopted it there.
  const areTheMembers = (id: Id) =>
    [before, after].some((handbook) => handbook.pnp.chapters.some((chapter) => chapter.id === id && chapter.adoptedBy === 'membership' && !holderOf(handbook, { kind: 'chapters', id })))
  let lead =
    differs(before.organization, after.organization) ||
    differs(before.committees, after.committees) ||
    positions.some((id) => !isOffice(id)) ||
    differs(before.pnp.changes, after.pnp.changes) ||
    // Who else is given these documents, and what makes them one of those who are.
    differs(before.affiliations, after.affiliations) ||
    differs(before.affiliates, after.affiliates) ||
    differs(before.checklist, after.checklist) ||
    // Noting where the documents disagree with themselves, or that they no longer do, changes none of their words.
    differs(before.inconsistencies, after.inconsistencies) ||
    // Where the documents came from, and what of a parent's is held as it came: what the checks go by.
    differs(before.origins, after.origins) ||
    // Which chapters there are, and in what order, but for those that are the members' to adopt.
    differs(...([before, after].map(({ pnp }) => pnp.chapters.flatMap(({ id }) => (areTheMembers(id) ? [] : [id]))) as [Id[], Id[]])) ||
    // Though the members' are in some order too, which numbers all of them: one that becomes theirs, or stops being, goes to its place with that.
    differs(...([before, after].map(({ pnp }, index) => pnp.chapters.flatMap(({ id, adoptedBy }) => ([after, before][index].pnp.chapters.some((other) => other.id === id && other.adoptedBy === adoptedBy) ? [id] : []))) as [Id[], Id[]]))

  const ids = new Set([...before.pnp.chapters, ...after.pnp.chapters].map(({ id }) => id))
  for (const id of ids) {
    const [was, is] = [before, after].map(({ pnp }) => pnp.chapters.find((chapter) => chapter.id === id))
    const inside = [was, is].some(
      (chapter) =>
        chapter?.procedures.some((procedure) => procedures.has(procedure)) ||
        (chapter && policiesHeld(chapter).some((policy) => changedPolicies.has(policy)))
    )
    // Nothing in it is different, and a budget the members adopted is another one all the same.
    const otherwise = areTheMembers(id) && is !== undefined && policiesHeld(is).some((policy) => !changedPolicies.has(policy) && meansOtherwise(before, after, policy))
    if (!inside && !otherwise && !differs(was, is)) continue
    chapters.add(id)
    // Whoever approved it approves it again: the members, but for the part of a budget they gave a committee to spend.
    if (areTheMembers(id)) {
      const [held, holds] = [was, is].map((chapter) => (chapter ? policiesHeld(chapter) : []))
      const within = [...new Set([...held, ...holds])].filter((policy) => changedPolicies.has(policy)).map((policy) => committeesWithin(before, after, policy))
      const alone = !otherwise && !differs(was, is) && !was?.procedures.some((procedure) => procedures.has(procedure))
      if (alone && within.every((given) => given !== undefined)) for (const committee of within.flat()) committees.add(committee)
      else {
        // Adding to what they adopted goes back on none of it.
        const words = (chapter: typeof was) => chapter && { ...chapter, policies: [], procedures: [] }
        const back =
          was?.adoptedBy === 'membership' &&
          (otherwise ||
            differs(words(was), words(is)) ||
            was.procedures.some((procedure) => procedures.has(procedure) || !is?.procedures.includes(procedure)) ||
            held.some((policy) => (changedPolicies.has(policy) ? goesBackOn(before, after, policy) : !holds.includes(policy))))
        if (back || !members) members = back ? 'change' : 'adopt'
      }
      continue
    }
    // Handing a chapter over takes the committee it leaves and the one it goes to.
    const owners = [was?.owner, is?.owner].filter((owner) => owner !== undefined)
    for (const owner of owners) committees.add(owner)
    if (owners.length === 0) lead = true
    if (was && differs(was.owner, is?.owner)) lead = true
  }

  // What binds somebody else to the documents, or this organization to another's, is the whole of it speaking, whichever chapter it is in.
  if (policies.some((id) => [before, after].some((handbook) => Object.hasOwn(handbook.policies, id) && speaksForAll(handbook.policies[id])))) lead = true

  // Printed nowhere, so nobody's: the checks refuse it too.
  const placed = new Set([...before.pnp.chapters, ...after.pnp.chapters].flatMap((chapter) => chapter.procedures))
  if ([...procedures].some((id) => !placed.has(id))) lead = true
  if (policies.some((id) => homes.every((home) => !home.has(id)))) lead = true

  return { bylaws, committees: [...committees].sort(), lead, ...(members ? { members } : {}), chapters: [...chapters] }
}

/** What is read first comes first: the bylaws and the rules in them, then how things are done, then the rest. */
const READ_FIRST = ['bylaws/', 'policies/', 'procedures/', 'pnp/', 'positions/', 'committees/', 'affiliations/', 'affiliates/', 'organization.json']

/** What differs from one set of documents to the next, in the order they are read. */
export const changesBetween = (before: Handbook, after: Handbook): { path: string; change: ChangeKind }[] => {
  const homes = [homesOf(after), homesOf(before)]
  const rank = (path: string) => {
    const at = READ_FIRST.findIndex((start) => path.startsWith(start))
    const id = path.slice('policies/'.length, -'.json'.length)
    const inBylaws = path.startsWith('policies/') && (homes.find((home) => home.has(id))?.get(id)?.place ?? 'pnp') === 'bylaws'
    // A policy of the P&P goes with the procedures that turn on it.
    return inBylaws ? 0.5 : path.startsWith('policies/') ? 2.5 : at < 0 ? READ_FIRST.length : at
  }
  // Already by name, which a sort keeps where two are as good as each other.
  return changedFiles(treeOf(filesOf(before)), treeOf(filesOf(after))).sort((a, b) => rank(a.path) - rank(b.path))
}
