import { and, eq, sql } from 'drizzle-orm'
import { db } from './db.ts'
import { DraftError, lockedDraft } from './drafts.ts'
import { inForce } from './documents.ts'
import type { Handbook, Id } from './handbook/model.ts'
import { positionsHeld } from './handbook/positions.ts'
import { everyoneAssigned, standingOf, worksOn, type Standing } from './people.ts'
import { drafts, type Draft, type Referral } from './schema.ts'

/**
 * Referring a change from one committee to another, as an events committee
 * that has an idea for a concert series leaves the planning of it to a
 * programs committee. The other committee then works on the draft as its own.
 *
 * It is the referring committee that approves what comes of it, unless the
 * organization's rule for changing its policies and procedures leaves that to
 * the committee it was referred to (`referredDecide`): see `approval.ts`.
 * Until it is adopted, it can be taken back.
 *
 * A committee does this at a meeting, and whoever heads it, who runs those,
 * writes it down here; or anybody on it, where nobody heads it.
 */

/** Those of the committees somebody is on that they can refer something for. */
export const refersFor = async (tenant: string, { committees }: Handbook, standing: Pick<Standing, 'committees' | 'positions'>): Promise<Id[]> => {
  const theirs = standing.committees.filter((id) => Object.hasOwn(committees, id))
  const heads = new Set(standing.positions.map(({ id }) => id))
  const others = theirs.filter((id) => committees[id].head !== undefined && !heads.has(committees[id].head!))
  if (others.length === 0) return theirs
  const { handbook } = await inForce(tenant)
  // Loosely: somebody whose role is an old name of that position is not its holder, and that does not make it everybody else's to do.
  const held = new Set((await everyoneAssigned(tenant)).flatMap(({ roles }) => positionsHeld(handbook, roles, { loosely: true }).map(({ id }) => id)))
  return theirs.filter((id) => !others.includes(id) || !held.has(committees[id].head!))
}

const change = async (tenant: string, id: string, by: string, from: Id, next: (draft: Draft, handbook: Handbook, standing: Standing) => Referral[]): Promise<void> => {
  const { handbook } = await inForce(tenant)
  const standing = await standingOf(tenant, by)
  if (!(await refersFor(tenant, handbook, standing)).includes(from)) throw new DraftError('not_allowed')
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    await tx
      .update(drafts)
      .set({ referrals: next(draft, handbook, standing), updatedAt: sql`now()` })
      .where(and(eq(drafts.tenant, tenant), eq(drafts.id, id)))
  })
}

/** Leave a draft to another committee, in place of any that this one left it to before. */
export const refer = (tenant: string, id: string, by: string, { from, to }: { from: Id; to: Id }): Promise<void> =>
  change(tenant, id, by, from, (draft, { committees }, standing) => {
    // Whoever it is referred to can write in it, which only somebody who can as well lets them.
    if (!worksOn(standing, draft) || from === to || !Object.hasOwn(committees, to)) throw new DraftError('not_allowed')
    return [...draft.referrals.filter((referral) => referral.from !== from), { from, to, by, at: new Date().toISOString() }]
  })

/** Take it back: it is this committee's own to write and approve again. */
export const takeBack = (tenant: string, id: string, by: string, from: Id): Promise<void> => change(tenant, id, by, from, ({ referrals }) => referrals.filter((referral) => referral.from !== from))
