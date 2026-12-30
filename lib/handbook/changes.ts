import { canonical, changedFiles, filesOf, filesToldOf, treeOf, type FileChange } from './files.ts'
import { isAgreeing, isBinding } from './bindings.ts'
import { hasBoard, headsSit, isElected } from './bodies.ts'
import { doneToList } from './committee-list.ts'
import { committeesWithin, goesBackOn, meansOtherwise } from './budget-changes.ts'
import { holderOf } from './inherit.ts'
import { ownPoliciesIn, policiesHeld, policiesIn, type Chapter, type Handbook, type Id, type Policy } from './model.ts'
import { homesOf } from './placement.ts'
import { STANDARDS } from './standards.ts'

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
  /** Something the board adopts itself, which nobody approves for it. */
  board?: true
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

/** What other services ask that a policy answers, or would: by what it says it fills, or by being the usual one for it. */
const answers = (policy: Policy | undefined): string | undefined => policy && (policy.standard ?? STANDARDS.find(({ usual }) => usual === policy.id)?.name)
const answersMore = (before: Handbook, after: Handbook, id: Id): boolean => {
  const [was, is] = [before, after].map(({ policies }) => answers(Object.hasOwn(policies, id) ? policies[id] : undefined))
  return is !== undefined && is !== was
}

/** Whether a list of committees or of task forces only has more on it, or only ones that are done are off it. */
const toList = (before: Handbook, after: Handbook, id: Id): ReturnType<typeof doneToList> => {
  const [was, is] = [before, after].map(({ policies }) => (Object.hasOwn(policies, id) ? policies[id] : undefined))
  return was?.kind === 'statement' && (!is || is.kind === 'statement') ? doneToList(was, is, (one, other) => !differs(one, other)) : undefined
}

/**
 * The bylaws as the members adopted them: which of a section's words have a page
 * of their own, and which policy is read from which of them, is how they are
 * kept. Setting the same words out another way changes none of them.
 */
const asAdopted = ({ articles, ...rest }: Handbook['bylaws']) => ({
  ...rest,
  ...(rest.changes.setIn ? { changes: { ...rest.changes, setIn: sectionOf(rest.changes.setIn) } } : {}),
  articles: articles.map((article) => ({
    ...article,
    sections: article.sections.map((section) => {
      const { passages: _passages, policy: _policy, also: _also, ...words } = section
      return { ...words, policies: section.text === undefined ? policiesIn(section) : policiesIn(section).toSorted() }
    }),
  })),
})

/**
 * Whether what the bylaws say is put another way without changing any of their
 * words: a passage that was there has another name, or a policy that was read
 * from some of a section's words is read from others. Each says of the words
 * what the members have not, and is for them. A policy that is read from
 * fewer of the same words, or from more, is only kept on another page.
 */
const saysOtherwise = (before: Handbook, after: Handbook): boolean => {
  const [was, is] = [before, after].map((handbook) => {
    const sections = handbook.bylaws.articles.flatMap(({ id, sections: all }) => all.map((section) => ({ at: `${id}/${section.id}`, section })))
    const titles = new Map(sections.flatMap(({ at, section }) => (section.passages ?? []).map((passage) => [`${at}/${passage.id}`, passage.title] as const)))
    // A policy can be read with more than one of them: see `readWith`.
    const words = new Map<Id, { at: string; words: string }>()
    for (const { at, section } of sections) {
      const { passages: _passages, ...whole } = section
      for (const policy of policiesIn(whole)) words.set(policy, { at, words: section.text ?? '' })
      for (const passage of section.passages ?? []) for (const policy of ownPoliciesIn(passage)) words.set(policy, { at, words: passage.text })
    }
    return { titles, words }
  })
  if ([...was.titles].some(([at, title]) => is.titles.has(at) && is.titles.get(at) !== title)) return true
  return [...was.words].some(([policy, { at, words }]) => {
    const now = is.words.get(policy)
    // In another section, or none, it is a change by itself, as `asAdopted` has it.
    return now !== undefined && now.at === at && !now.words.includes(words) && !words.includes(now.words)
  })
}

/** Whether the board adopts some chapter itself, so that a vote of the members is not all that a change to it takes. */
export const boardAdopts = (handbook: Handbook): boolean => hasBoard(handbook.organization) && handbook.pnp.chapters.some(({ id, adoptedBy }) => adoptedBy === 'board' && !holderOf(handbook, { kind: 'chapters', id }))

/** The section of the bylaws something is set in, where that is a passage of it. Anywhere else, as it is. */
const sectionOf = (where: string): string => (where.startsWith('bylaws/') ? where.split('/').slice(0, 3).join('/') : where)
const setWhole = <T extends { setIn?: string }>(thing: T | undefined): T | undefined => (thing?.setIn ? { ...thing, setIn: sectionOf(thing.setIn) } : thing)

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

  // A committee is made, or done away with, by the words that make it: the bylaws, or what the members adopted.
  // Whoever adopts those needs nobody else's say, for it or for the head that comes and goes with it.
  // Before or after: to take a chapter from them, or to say that they adopted it, is theirs as well. A parent's is its own members', who adopted it there.
  const adopts = (by: NonNullable<Chapter['adoptedBy']>) => (chapter: Id | undefined) =>
    [before, after].some((handbook) => handbook.pnp.chapters.some(({ id, adoptedBy }) => id === chapter && adoptedBy === by && !holderOf(handbook, { kind: 'chapters', id })))
  const [areTheMembers, areTheBoards] = [adopts('membership'), adopts('board')]
  const made = [...new Set([...Object.keys(before.committees), ...Object.keys(after.committees)])].flatMap((id) => {
    const [was, is] = [before, after].map(({ committees: there }) => (Object.hasOwn(there, id) ? there[id] : undefined))
    const { setIn = '', head } = (is ?? was)!
    const [document, chapter] = setIn.split('/')
    if ((was && is) || !(document === 'bylaws' || (document === 'pnp' && (areTheMembers(chapter) || areTheBoards(chapter))))) return []
    return [{ id, head, gone: !is, done: !is && was?.taskForce === true, inBylaws: document === 'bylaws', chapter }]
  })
  const theirsToMake = new Set(made.map(({ id }) => id))
  // One that is there before and after, and is made by other words, or by the same ones as something else: a committee that becomes a task force is one nobody votes on ending.
  // It is for whoever adopts the words it leaves, and for whoever adopts those it goes to.
  const remade = [...Object.keys(before.committees)].flatMap((id) => {
    if (!Object.hasOwn(after.committees, id)) return []
    const [was, is] = [before.committees[id], after.committees[id]]
    const [from, to] = [was, is].map(({ setIn = '' }) => sectionOf(setIn))
    return from === to && was.taskForce === is.taskForce && was.of === is.of ? [] : [{ from, to }]
  })
  // One that no such words make is theirs whose list it would be on: nobody else creates one.
  const unmade = Object.values(after.committees).filter(({ id }) => !Object.hasOwn(before.committees, id) && !theirsToMake.has(id))
  const others = ({ committees: there }: Handbook) => Object.fromEntries(Object.entries(there).filter(([id]) => !theirsToMake.has(id)))

  // Which officers there are is the bylaws' to say, so to add one is to amend them.
  const positions = [...new Set([...Object.keys(before.positions), ...Object.keys(after.positions)])].filter((id) =>
    differs(setWhole(before.positions[id]), setWhole(after.positions[id]))
  )
  // So is who else sits with them, but for the head of each committee, where the bylaws have those sit: one that heads nothing any more is not one.
  // Nor is somebody elected to it, whatever else they head.
  const elected = new Set([before, after].flatMap(({ positions: there }) => Object.values(there).flatMap((position) => (isElected(position) ? [position.id] : []))))
  const seated = [before, after].map(({ positions: there, committees }) => {
    const heads = new Set(headsSit(before) ? Object.values(committees).flatMap(({ id, head }) => (head && !elected.has(head) && Object.hasOwn(before.committees, id) ? [head] : [])) : [])
    return new Set(Object.values(there).flatMap(({ id, on }) => (on.includes('executive') && !heads.has(id) ? [id] : [])))
  })
  const isOffice = (id: Id) => [before, after].some((handbook) => handbook.positions[id]?.on.some((body) => body === 'officers' || body === 'board')) || seated.some((sits) => sits.has(id))

  // In them before or after: taking a rule out of the bylaws is an amendment as much as putting one in.
  const bylaws =
    differs(asAdopted(before.bylaws), asAdopted(after.bylaws)) ||
    saysOtherwise(before, after) ||
    // Who has a vote, and who acts for them, is theirs to say; and so is whose rules bind them, beside their own.
    differs(governedBy(before), governedBy(after)) ||
    differs(parentsOf(before), parentsOf(after)) ||
    policies.some((id) => homes.some((home) => home.get(id)?.place === 'bylaws')) ||
    positions.some(isOffice) ||
    made.some(({ inBylaws }) => inBylaws) ||
    remade.some(({ from, to }) => [from, to].some((where) => where.startsWith('bylaws/'))) ||
    [...seated[1]].some((id) => !seated[0].has(id)) ||
    headsSit(before) !== headsSit(after)

  // A program that a committee runs is that committee's to start and to end: a list of them is no more than what each has going.
  const runs = (id: Id): boolean => {
    const [was, is] = [before, after].map(({ pnp }) => pnp.chapters.find((chapter) => chapter.id === id))
    const { program, owner } = (is ?? was)!
    return !(was && is) && program === true && owner !== undefined && Object.hasOwn(before.committees, owner) && !holderOf(is ? after : before, { kind: 'chapters', id })
  }

  const committees = new Set<Id>()
  const chapters = new Set<Id>()
  let members: Touched['members']
  let board = false
  let lead =
    differs(before.organization, after.organization) ||
    differs(others(before), others(after)) ||
    // How the bylaws are kept, with every word of them as it was: which page each is on.
    (!bylaws && differs(before.bylaws, after.bylaws)) ||
    [...Object.keys(before.positions)].some((id) => Object.hasOwn(after.positions, id) && before.positions[id].setIn !== after.positions[id].setIn && !positions.includes(id)) ||
    positions.some((id) => !isOffice(id) && !made.some(({ head, gone }) => head === id && !Object.hasOwn((gone ? after : before).positions, id))) ||
    differs(before.pnp.changes, after.pnp.changes) ||
    // Who else is given these documents, and what makes them one of those who are.
    differs(before.affiliations, after.affiliations) ||
    differs(before.affiliates, after.affiliates) ||
    differs(before.checklist, after.checklist) ||
    // Noting where the documents disagree with themselves, or that they no longer do, changes none of their words.
    differs(before.inconsistencies, after.inconsistencies) ||
    // Where the documents came from, and what of a parent's is held as it came: what the checks go by.
    differs(before.origins, after.origins) ||
    // Which chapters there are, and in what order, but for those that are the members' or the board's to adopt.
    differs(...([before, after].map(({ pnp }) => pnp.chapters.flatMap(({ id }) => (areTheMembers(id) || areTheBoards(id) || runs(id) ? [] : [id]))) as [Id[], Id[]])) ||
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
    // A task force is there until it has reported. Taking it off the list then goes against nothing anybody voted for: it is keeping the list up to date.
    const listed = [...new Set([was, is].flatMap((chapter) => (chapter ? policiesHeld(chapter) : [])))].filter((policy) => changedPolicies.has(policy))
    const besides = (chapter: typeof was) => chapter && { ...chapter, policies: chapter.policies.filter((policy) => !listed.includes(policy)) }
    if (listed.length > 0 && listed.every((policy) => toList(before, after, policy) === 'finishes') && (is ? !differs(besides(was), besides(is)) : besides(was)?.policies.length === 0)) {
      lead = true
      continue
    }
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
            held.some((policy) => (changedPolicies.has(policy) ? goesBackOn(before, after, policy) && !toList(before, after, policy) : !holds.includes(policy))))
        if (back || !members) members = back ? 'change' : 'adopt'
      }
      continue
    }
    if (areTheBoards(id)) {
      board = true
      continue
    }
    // A program says how it is run. For it to answer what other services ask too, as who may join, is more than its committee's to say.
    if (is?.program && ((is.standard !== undefined && is.standard !== was?.standard) || policiesHeld(is).some((policy) => changedPolicies.has(policy) && answersMore(before, after, policy)))) lead = true
    // Handing a chapter over takes the committee it leaves and the one it goes to.
    const owners = [was?.owner, is?.owner].filter((owner) => owner !== undefined)
    for (const owner of owners) committees.add(owner)
    if (owners.length === 0) lead = true
    if (was && !runs(id) && differs(was.owner, is?.owner)) lead = true
    // Nor does a committee make a chapter it was given one that it can end.
    if (was && is && differs(was.program, is.program)) lead = true
  }

  for (const { inBylaws, chapter, gone, done } of made) {
    if (inBylaws) continue
    chapters.add(chapter)
    if (done) {
      lead = true
      continue
    }
    // Whether or not the list there says so.
    if (!areTheMembers(chapter)) board = true
    else if (gone || !members) members = gone ? 'change' : 'adopt'
  }

  for (const { from, to } of remade) {
    for (const [where, back] of [[from, true], [to, false]] as const) {
      const [document, chapter] = where.split('/')
      if (document !== 'pnp') continue
      if (areTheMembers(chapter)) members = back || members === 'change' ? 'change' : 'adopt'
      else if (areTheBoards(chapter)) board = true
    }
  }
  for (const { of } of unmade) {
    if (of === 'board') board = true
    else members ??= 'adopt'
  }

  // What binds somebody else to the documents, or this organization to another's, is the whole of it speaking, whichever chapter it is in.
  if (policies.some((id) => [before, after].some((handbook) => Object.hasOwn(handbook.policies, id) && speaksForAll(handbook.policies[id])))) lead = true

  // Printed nowhere, so nobody's: the checks refuse it too.
  const placed = new Set([...before.pnp.chapters, ...after.pnp.chapters].flatMap((chapter) => chapter.procedures))
  if ([...procedures].some((id) => !placed.has(id))) lead = true
  if (policies.some((id) => homes.every((home) => !home.has(id)))) lead = true

  // Whatever it is, somebody besides whoever wrote it agrees to it.
  const nobodys = !bylaws && !lead && !board && !members && committees.size === 0
  if (nobodys && changedFiles(treeOf(filesOf(before)), treeOf(filesOf(after))).length > 0) lead = true

  return { bylaws, committees: [...committees].sort(), lead, ...(board ? { board } : {}), ...(members ? { members } : {}), chapters: [...chapters] }
}

/** What is read first comes first: the bylaws and the rules in them, then how things are done, then the rest. */
const READ_FIRST = ['bylaws/', 'policies/', 'procedures/', 'pnp/', 'positions/', 'committees/', 'affiliations/', 'affiliates/', 'organization.json']

const inReadingOrder = (changes: FileChange[], before: Handbook, after: Handbook): FileChange[] => {
  const homes = [homesOf(after), homesOf(before)]
  const rank = (path: string) => {
    const at = READ_FIRST.findIndex((start) => path.startsWith(start))
    const id = path.slice('policies/'.length, -'.json'.length)
    const inBylaws = path.startsWith('policies/') && (homes.find((home) => home.has(id))?.get(id)?.place ?? 'pnp') === 'bylaws'
    // A policy of the P&P goes with the procedures that turn on it.
    return inBylaws ? 0.5 : path.startsWith('policies/') ? 2.5 : at < 0 ? READ_FIRST.length : at
  }
  // Already by name, which a sort keeps where two are as good as each other.
  return changes.sort((a, b) => rank(a.path) - rank(b.path))
}

/** What differs from one set of documents to the next, in the order they are read. */
export const changesBetween = (before: Handbook, after: Handbook): FileChange[] => inReadingOrder(changedFiles(treeOf(filesOf(before)), treeOf(filesOf(after))), before, after)

/** The same for whoever reads it, and decides it: with the first article, how the bylaws change from then on. See `filesToldOf`. */
export const changesTold = (before: Handbook, after: Handbook): FileChange[] => inReadingOrder(filesToldOf(treeOf(filesOf(before)), treeOf(filesOf(after))), before, after)
