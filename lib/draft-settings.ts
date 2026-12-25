import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from './db.ts'
import { isFinished } from './drafts.ts'
import type { Handbook, Id } from './handbook/model.ts'
import { worksOn, type Standing } from './people.ts'
import { refersFor } from './referrals.ts'
import { drafts, type Draft } from './schema.ts'

/** What whoever is looking can do with a draft itself, apart from what is in it. */
export interface Settings {
  /** They write it: what it is called, whom it is for, and whether it goes on at all are theirs to say. */
  editable: boolean
  /** Of their own committees, those that can still leave it to another; and which others there are. */
  referring: Id[]
  elsewhere: Id[]
  /** The committees whose leaving it to another they can take back. */
  theirs: Id[]
  /** Whether there is any of that: it has a page of its own then, and a way to it. */
  settles: boolean
}

/** Of the drafts underway, by their ids, what stands in for the page of one goes by. */
export interface Underway {
  /** Whose settings are theirs, whoever is looking: there is a way to them. */
  settles: string[]
  /** In which there is nothing yet, as each begins: it has only the one part, and so no tabs. */
  blank: string[]
}

/** That, as near as can be told without reading any of them. */
export const underwayFor = async (tenant: string, standing: Standing): Promise<Underway> => {
  if (!standing.drafts) return { settles: [], blank: [] }
  const underway = await (await db())
    .select({
      id: drafts.id,
      author: drafts.author,
      groups: drafts.groups,
      referrals: drafts.referrals,
      // Nothing saved since the version it started from, nor written.
      blank: sql<boolean>`${drafts.head} is not distinct from ${drafts.base} and ${drafts.working} is null`,
    })
    .from(drafts)
    .where(and(eq(drafts.tenant, tenant), inArray(drafts.state, ['open', 'review'])))
  return {
    settles: underway.flatMap((draft) => (worksOn(standing, draft) || draft.referrals.some(({ from }) => standing.committees.includes(from)) ? [draft.id] : [])),
    blank: underway.flatMap(({ id, blank }) => (blank ? [id] : [])),
  }
}

export const settingsOf = async (draft: Draft, standing: Standing, /** Those in force, which is whose approval counts. */ current: Handbook): Promise<Settings> => {
  if (isFinished(draft)) return { editable: false, referring: [], elsewhere: [], theirs: [], settles: false }
  const editable = worksOn(standing, draft)
  const refers = await refersFor(draft.tenant, current, standing)
  const left = refers.filter((id) => !draft.referrals.some(({ from }) => from === id))
  const others = Object.keys(current.committees).filter((id) => left.length > 1 || id !== left[0])
  const on = editable && left.length > 0 && others.length > 0
  const theirs = draft.referrals.flatMap(({ from }) => (refers.includes(from) ? [from] : []))
  return { editable, referring: on ? left : [], elsewhere: on ? others : [], theirs, settles: editable || theirs.length > 0 }
}
