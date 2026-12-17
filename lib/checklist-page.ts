import { draftHandbook, draftsOf, inForce, type InForce } from '@fairgarden/procedure/lib/drafts'
import { checklistOf, isOpen, itemIn, standingOfItem, type Item } from '@fairgarden/procedure/lib/handbook/checklist'
import type { Standing } from '@fairgarden/procedure/lib/handbook/basics'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { worksOn, type Standing as Person } from '@fairgarden/procedure/lib/people'
import type { Draft } from '@fairgarden/procedure/lib/schema'

/** An item as a page lists it. */
export interface Listed {
  item: Item
  standing: Standing
  /** Where it is taken care of, or could be. */
  href: string
  /** The draft that has it settled, where what is in force does not. */
  draft?: string
}

/** A draft's checklist, with each item where that draft settles it. */
export const listedIn = (handbook: Handbook, draft: string): Listed[] =>
  checklistOf(handbook).map((item) => ({ item, standing: standingOfItem(handbook, item), href: `/drafts/${draft}/checklist/${item.id}` }))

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
  /** While nothing is in force yet, the draft they are writing: what they check off goes in it, and the list is of it. */
  writing?: Draft
}

/**
 * The checklist of what is in force. What is not settled there may be on its
 * way: somebody about to write it is told of the draft that has it already. A
 * group with nothing in force has one set of documents to write, and not a
 * draft for each thing on the list.
 */
export const checklistNow = async (tenant: string, person: Person): Promise<ChecklistNow> => {
  const [now, drafts] = await Promise.all([inForce(tenant), draftsOf(tenant)])
  const writing = now.adoption ? undefined : writingOf(drafts, person)
  if (writing) return { ...now, drafts, writing, listed: listedIn(await draftHandbook(writing), writing.id) }
  const open = checklistOf(now.handbook).map((item) => ({ item, standing: standingOfItem(now.handbook, item) }))
  const underway = open.some(({ standing }) => isOpen(standing))
    ? await Promise.all(drafts.slice(0, READ).map(async (draft) => ({ draft, handbook: await draftHandbook(draft) })))
    : []
  const listed = open.map(({ item, standing }): Listed => {
    const there = isOpen(standing)
      ? underway.find(({ handbook }) => {
          const same = itemIn(handbook, item.id)
          return same !== undefined && standingOfItem(handbook, same) === 'settled'
        })
      : undefined
    if (!there) return { item, standing, href: `/drafts/new/${item.id}` }
    const { id, title } = there.draft
    return { item, standing: 'started', draft: title, href: worksOn(person, there.draft) ? `/drafts/${id}/checklist/${item.id}` : `/drafts/${id}` }
  })
  return { ...now, drafts, listed }
}
