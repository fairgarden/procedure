import { canonical, changedFiles, filesOf, treeOf, type ChangeKind } from './files.ts'
import type { Handbook, Id } from './model.ts'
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
  /** The chapters it touches, for showing. */
  chapters: Id[]
}

const differs = (a: unknown, b: unknown) => canonical(a ?? null) !== canonical(b ?? null)

/** The organizations whose rules bind this one: the parents it follows. */
const parentsOf = ({ origins }: Handbook): Id[] =>
  Object.values(origins)
    .flatMap(({ id, kind }) => (kind === 'parent' ? [id] : []))
    .sort()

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
  const isOffice = (id: Id) => [before, after].some((handbook) => handbook.positions[id]?.on.some((body) => body === 'officers' || body === 'board'))

  // In them before or after: taking a rule out of the bylaws is an amendment as much as putting one in.
  const bylaws =
    differs(before.bylaws, after.bylaws) ||
    // Who acts for the members is theirs to say; and so is whose rules bind them, beside their own.
    differs(before.organization.leads, after.organization.leads) ||
    differs(parentsOf(before), parentsOf(after)) ||
    policies.some((id) => homes.some((home) => home.get(id)?.place === 'bylaws')) ||
    positions.some(isOffice)

  const committees = new Set<Id>()
  const chapters = new Set<Id>()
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
    // Which chapters there are, and in what order.
    differs(before.pnp.chapters.map(({ id }) => id), after.pnp.chapters.map(({ id }) => id))

  const ids = new Set([...before.pnp.chapters, ...after.pnp.chapters].map(({ id }) => id))
  for (const id of ids) {
    const [was, is] = [before, after].map(({ pnp }) => pnp.chapters.find((chapter) => chapter.id === id))
    const inside = [was, is].some(
      (chapter) =>
        chapter?.procedures.some((procedure) => procedures.has(procedure)) ||
        chapter?.policies.some((policy) => changedPolicies.has(policy))
    )
    if (!inside && !differs(was, is)) continue
    chapters.add(id)
    // Handing a chapter over takes the committee it leaves and the one it goes to.
    const owners = [was?.owner, is?.owner].filter((owner) => owner !== undefined)
    for (const owner of owners) committees.add(owner)
    if (owners.length === 0) lead = true
    if (was && differs(was.owner, is?.owner)) lead = true
  }

  // Printed nowhere, so nobody's: the checks refuse it too.
  const placed = new Set([...before.pnp.chapters, ...after.pnp.chapters].flatMap((chapter) => chapter.procedures))
  if ([...procedures].some((id) => !placed.has(id))) lead = true
  if (policies.some((id) => homes.every((home) => !home.has(id)))) lead = true

  return { bylaws, committees: [...committees].sort(), lead, chapters: [...chapters] }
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
