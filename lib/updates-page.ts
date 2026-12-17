import { cache } from 'react'
import { writingOf } from '@fairgarden/procedure/lib/checklist-page'
import { draftHandbook, draftsOf, inForce, type Draft } from '@fairgarden/procedure/lib/drafts'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { updatesIn, type Update } from '@fairgarden/procedure/lib/handbook/updates'
import { keptIn } from '@fairgarden/procedure/lib/kept'
import { worksOn, type Standing } from '@fairgarden/procedure/lib/people'

export interface UpdatesNow {
  updates: Update[]
  /** What they are updates to. */
  handbook: Handbook
  /** The draft they are looked over in, which they are updates to, where this person can work on it: go on with it there. */
  draft?: Draft
  /** One they are being looked over in, that this person cannot work on: to say so, and where. */
  underway?: Draft
}

/** The draft started for taking in improvements that is still open, the one changed last first. */
export const updatingOf = (drafts: readonly Draft[]): Draft | undefined => drafts.find(({ kind }) => kind === 'updates')

/**
 * What has been improved in the questions and examples that what is in force
 * was written from, and is still to be looked at. While a draft is open for
 * that, it is what is left to look at in it; while nothing is in force, it is
 * of the draft somebody is writing. Worked out once for the sidebar's count and
 * the page that lists them.
 */
export const updatesNow = cache(async (tenant: string, person: Standing): Promise<UpdatesNow> => {
  const [now, kept, open] = await Promise.all([inForce(tenant), keptIn(tenant), draftsOf(tenant)])
  const updating = now.adoption ? updatingOf(open) : writingOf(open, person)
  if (updating && worksOn(person, updating)) {
    const handbook = await draftHandbook(updating)
    return { updates: updatesIn(handbook, kept), handbook, draft: updating }
  }
  return { updates: updatesIn(now.handbook, kept), handbook: now.handbook, ...(updating ? { underway: updating } : {}) }
})
