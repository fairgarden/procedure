import { baseHandbook, draftHandbook, draftsOf, inForce, type InForce } from '@fairgarden/procedure/lib/drafts'
import { aboutOf } from '@fairgarden/procedure/lib/handbook/about'
import { askedFor, checklistOf, othersOf, isOpen, settledIn, standingOfItem, type Item } from '@fairgarden/procedure/lib/handbook/checklist'
import type { Standing } from '@fairgarden/procedure/lib/handbook/basics'
import { evaluatorFor } from '@fairgarden/procedure/lib/bundles'
import { compareOn } from '@fairgarden/procedure/lib/comparing'
import type { Comparison } from '@fairgarden/procedure/lib/handbook/consistent'
import { inconsistenciesOf, settledSince } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { clashesIn, type Clash } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { FIRST_ITEMS } from '@fairgarden/procedure/lib/handbook/first'
import { FIRST_MILESTONE, stagesOf, type Stage } from '@fairgarden/procedure/lib/handbook/milestones'
import { disagreementsIn, type Disagreement } from '@fairgarden/procedure/lib/handbook/overlaps'
import { suggestionsIn, type MoveSuggestion } from '@fairgarden/procedure/lib/handbook/suggestions'
import { asTheyAre, keptIn } from '@fairgarden/procedure/lib/kept'
import type { About, Handbook, Id, Inconsistency } from '@fairgarden/procedure/lib/handbook/model'
import { worksOn, type Standing as Person } from '@fairgarden/procedure/lib/people'
import type { Draft } from '@fairgarden/procedure/lib/schema'
import type { Site } from '@fairgarden/procedure/lib/site'

/**
 * Where an item stands on a list: as `standingOfItem` says, or `drafting`,
 * settled in a draft and not yet in what is in force. Until the members adopt
 * it, it is not quite checked off.
 */
export type ListedStanding = Standing | 'drafting'

/** An item as a page lists it. */
export interface Listed {
  item: Item
  standing: ListedStanding
  /** Where it is taken care of, or could be. */
  href: string
  /** The draft that has it settled, where what is in force does not. */
  draft?: string
  /** Why the group does without it, where it said. */
  because?: string
}

/** Why a group does without an item, where it said. */
const becauseIn = (handbook: Handbook, id: string): { because?: string } => {
  const because = handbook.checklist?.because
  return because && Object.hasOwn(because, id) ? { because: because[id] } : {}
}

/**
 * A draft's checklist, with each item where that draft settles it. Beside
 * what is in force, `adopted`, what the draft settles and that does not is
 * still being drafted.
 */
export const listedIn = (handbook: Handbook, draft: string, adopted?: Handbook): Listed[] => {
  return checklistOf(handbook).map((item) => {
    const standing = standingOfItem(handbook, item)
    // Asked of what is in force by the item itself: one that a parent asks for is not on the list of documents that do not say what it asks.
    const drafting = adopted !== undefined && standing === 'settled' && standingOfItem(adopted, item) !== 'settled'
    return { item, standing: drafting ? 'drafting' : standing, href: `/drafts/${draft}/checklist/${item.id}`, ...(standing === 'unneeded' ? becauseIn(handbook, item.id) : {}) }
  })
}

/** What is not on the list, to be found by a group that turns out to need it: opened under `at`. */
export const othersIn = (handbook: Handbook, at: string): Listed[] => othersOf(handbook).map((item) => ({ item, standing: 'open', href: `${at}/${item.id}` }))

/** Those that go beside something on the list, by its id, for whoever would like them; and the rest of what is not on it. */
export const apartFrom = (listed: readonly Listed[], others: readonly Listed[]): { beside: Map<string, Listed[]>; rest: Listed[] } => {
  const on = new Set(listed.map(({ item }) => item.id))
  const goesBeside = ({ item }: Listed) => item.beside !== undefined && on.has(item.beside)
  return { beside: Map.groupBy(others.filter(goesBeside), ({ item }) => item.beside!), rest: others.filter((other) => !goesBeside(other)) }
}

/** How much of a list is checked off: adopted, being drafted, and done without, of everything on it. */
export const tally = (listed: readonly Pick<Listed, 'standing'>[]) => ({
  settled: listed.filter(({ standing }) => standing === 'settled').length,
  drafting: listed.filter(({ standing }) => standing === 'drafting').length,
  unneeded: listed.filter(({ standing }) => standing === 'unneeded').length,
  // What a group does without is not left to do.
  total: listed.filter(({ standing }) => standing !== 'unneeded').length,
})

/** A milestone as a page lists it: what is in it, and where the group is with it. */
export interface ListedStage {
  stage: Stage
  things: Listed[]
  /** `done` once all of it is adopted or done without; `now` for the one a group is on; `open` for any other. */
  state: 'done' | 'now' | 'open'
  /** Which it is, from 1, of all there are on the list. */
  number: number
  count: number
}

/** Nothing of it is left to write or to adopt. */
const isDone = (things: readonly Pick<Listed, 'standing'>[]) => things.every(({ standing }) => standing === 'settled' || standing === 'unneeded')

/** What is left to write of a list: neither settled, nor being drafted, nor done without. */
export const leftIn = (things: readonly Listed[]): Listed[] => things.filter(({ standing }) => standing === 'open' || standing === 'started')

/** The milestone a group is on: the first with anything left to write, or written and not adopted yet. */
export const stageNow = (listed: readonly Listed[]): Stage | undefined =>
  stagesOf(listed.map(({ item }) => item)).find((stage) => !isDone(listed.filter(({ item }) => item.milestone === stage)))

/**
 * The milestone a draft is about: the first it writes anything of that has
 * something left to write, or else the first it writes anything of, or the one
 * the group is on where it has written nothing of the list. One draft takes on
 * one milestone at most, so what it offers to go on with is the rest of this
 * one, and not everything there is.
 */
export const stageOfDraft = (listed: readonly Listed[]): Stage | undefined => {
  const drafted = listed.filter(({ standing }) => standing === 'drafting').map(({ item }) => item)
  // One page of first questions writes the first milestone, and for a group that knows it already, what kind of non-profit it is, which most come to later. That answer does not make a first draft one about a later milestone.
  const first = drafted.some(({ milestone }) => milestone === FIRST_MILESTONE)
  const wrote = stagesOf(drafted.filter(({ id, milestone }) => !(first && milestone !== FIRST_MILESTONE && FIRST_ITEMS.includes(id))))
  // Where it has gone on past one it finished, it is about the one it is partway through.
  return wrote.find((stage) => leftIn(listed.filter(({ item }) => item.milestone === stage)).length > 0) ?? wrote[0] ?? stageNow(listed)
}

/** A list by its milestones, in order; `now` is the one to show as where the group is, where that is not the first that is not done. */
export const stagesIn = (listed: readonly Listed[], now: Stage | undefined = stageNow(listed)): ListedStage[] => {
  const stages = stagesOf(listed.map(({ item }) => item))
  return stages.map((stage, index) => {
    const things = listed.filter(({ item }) => item.milestone === stage)
    return { stage, things, state: stage === now ? 'now' : isDone(things) ? 'done' : 'open', number: index + 1, count: stages.length }
  })
}

/** Somewhere the documents disagree with themselves, as a page lists it. */
export interface ListedInconsistency {
  inconsistency: Inconsistency
  /** `drafting` once a draft has settled it and what is in force has not. */
  standing: 'open' | 'drafting'
  /** Where it is settled, or could be. */
  href: string
  /** The draft that has it settled. */
  draft?: string
}

/** Where two policies in force disagree, asked of the compiled policies in force; none, where they cannot be had just now. */
const disagreementsInForce = async (tenant: string, { adoption, handbook }: InForce): Promise<Disagreement[]> => {
  if (!adoption?.bundle) return []
  try {
    return disagreementsIn(handbook, await evaluatorFor(tenant, adoption.bundle))
  } catch (error) {
    console.error('[procedure] the policies in force could not be compared', error)
    return []
  }
}

/**
 * What was found by holding the policies against one another: two that have
 * somebody different decide, what does not go with the rest of the documents,
 * and meetings on the same day. Each is worked out its own way, and all of
 * them are read in one list. What could not be compared comes with it, or that
 * nothing could be: see `Comparison`.
 */
export interface FoundByComparing extends Comparison {
  /** Where two policies in force have somebody different decide the same thing, as the compiled policies answer: see `overlaps.ts`. */
  disagreements: Disagreement[]
  /** Regular meetings on the same day as one of an organization it is a part of, or two of its own at once: see `meeting-days.ts`. */
  clashes: Clash[]
}

export const countFound = ({ disagreements, findings, clashes }: Pick<FoundByComparing, 'disagreements' | 'findings' | 'clashes'>): number => disagreements.length + findings.length + clashes.length

/** The same of a draft, which is not compiled for a page: whom two of its policies have decide is said by its checks. */
export const foundInDraft = async (site: Site, handbook: Handbook): Promise<FoundByComparing> => ({ ...(await compareOn(site, handbook)), disagreements: [], clashes: clashesIn(handbook) })

/** Where one of them is put right: the questions its policy was written from, where they are to be answered, or else the policy. */
export const whereAnswered = (handbook: Handbook, policy: Id, draft?: string): string => {
  const asked = askedFor(handbook, 'policies', policy)
  if (draft) return `/drafts/${draft}/${asked ?? `policies/${policy}`}`
  return asked?.startsWith('checklist/') ? `/drafts/new/${asked.slice('checklist/'.length)}` : `/policies/${policy}`
}

/** All of it, of what is in force. */
export const foundInForce = async (site: Site, now: InForce): Promise<FoundByComparing> => ({ ...(await foundInDraft(site, now.handbook)), disagreements: await disagreementsInForce(site.tenant, now) })

/** While nothing is in force: the draft somebody is writing, their own first, or one of their group's. */
export const writingOf = (drafts: readonly Draft[], person: Person): Draft | undefined => {
  const theirs = drafts.filter((draft) => worksOn(person, draft))
  return theirs.find(({ author }) => author === person.sub) ?? theirs[0]
}

/** More than these under way at once, and the rest are found on the page of drafts. */
const READ = 10

export interface ChecklistNow extends InForce {
  drafts: Draft[]
  listed: Listed[]
  /** What is not on it, and other groups write down. */
  others: Listed[]
  /** What the group said it does, which the list goes by. */
  about?: readonly About[]
  /** Where what is in force disagrees with itself, or the draft they are writing does. */
  inconsistencies: ListedInconsistency[]
  /** And what the checks found in it. */
  found: FoundByComparing
  /** Sections of the bylaws that would be easier to keep up to date in the P&P, but what the group put aside: see `suggestions.ts`. */
  suggestions: MoveSuggestion[]
  /** While nothing is in force yet, the draft they are writing: what they check off goes in it, and the list is of it. */
  writing?: Draft
}

/**
 * The checklist of what is in force. What is not settled there may be on its
 * way: somebody about to write it is told of the draft that has it already. A
 * group with nothing in force has one set of documents to write, and not a
 * draft for each thing on the list.
 */
export const checklistNow = async (site: Site, person: Person): Promise<ChecklistNow> => {
  const { tenant } = site
  const [found, drafts, kept] = await Promise.all([inForce(tenant), draftsOf(tenant), keptIn(tenant)])
  const now = { ...found, handbook: await asTheyAre(site, found.handbook) }
  const writing = now.adoption ? undefined : writingOf(drafts, person)
  if (writing) {
    const handbook = await asTheyAre(site, await draftHandbook(writing))
    const inconsistencies = inconsistenciesOf(handbook).map((inconsistency): ListedInconsistency => ({ inconsistency, standing: 'open', href: `/drafts/${writing.id}/inconsistencies` }))
    return { ...now, drafts, writing, listed: listedIn(handbook, writing.id, now.handbook), others: othersIn(handbook, `/drafts/${writing.id}/checklist`), about: aboutOf(handbook), inconsistencies, found: await foundInDraft(site, handbook), suggestions: suggestionsIn(handbook, kept) }
  }
  const open = checklistOf(now.handbook).map((item) => ({ item, standing: standingOfItem(now.handbook, item) }))
  const noted = inconsistenciesOf(now.handbook)
  const others = othersIn(now.handbook, '/drafts/new')
  const underway =
    open.some(({ standing }) => isOpen(standing)) || noted.length > 0 || others.some(({ item }) => item.beside)
      ? await Promise.all(
          drafts.slice(0, READ).map(async (draft) => {
            const handbook = await asTheyAre(site, await draftHandbook(draft))
            return { draft, handbook, done: settledIn(handbook) }
          })
        )
      : []
  // What is only for whoever would like it is on the list once a draft has it.
  const taken = others.filter(({ item }) => open.some((one) => one.item.id === item.beside) && underway.some(({ done }) => done.has(item.id)))
  const listed = open.flatMap((one) => [one, ...taken.filter(({ item }) => item.beside === one.item.id).map(({ item }) => ({ item, standing: 'open' as const }))]).map(({ item, standing }): Listed => {
    const there = isOpen(standing) ? underway.find(({ done }) => done.has(item.id)) : undefined
    if (!there) return { item, standing, href: `/drafts/new/${item.id}`, ...(standing === 'unneeded' ? becauseIn(now.handbook, item.id) : {}) }
    const { id, title } = there.draft
    return { item, standing: 'drafting', draft: title, href: worksOn(person, there.draft) ? `/drafts/${id}/checklist/${item.id}` : `/drafts/${id}` }
  })
  // Settled in a draft is what it took off the list that it started from: one started before it was noted never had it to take off.
  const settling =
    noted.length > 0
      ? await Promise.all(
          underway.map(async ({ draft, handbook }) => {
            const base = draft.base === (now.adoption?.commit ?? null) ? now.handbook : await baseHandbook(draft)
            return { draft, settled: new Set(settledSince(handbook, base).map(({ id }) => id)) }
          })
        )
      : []
  const inconsistencies = noted.map((inconsistency): ListedInconsistency => {
    const there = settling.find(({ settled }) => settled.has(inconsistency.id))
    if (!there) return { inconsistency, standing: 'open', href: `/inconsistencies#${inconsistency.id}` }
    const { id, title } = there.draft
    return { inconsistency, standing: 'drafting', draft: title, href: worksOn(person, there.draft) ? `/drafts/${id}/inconsistencies` : `/drafts/${id}` }
  })
  return { ...now, drafts, listed, others: others.filter((other) => !taken.includes(other)), about: aboutOf(now.handbook), inconsistencies, found: await foundInForce(site, now), suggestions: suggestionsIn(now.handbook, kept) }
}
