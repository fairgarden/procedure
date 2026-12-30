import { randomUUID } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { db } from './db.ts'
import { adoptionOfDraft, DraftError, findDraft, finishedAs, isFinished, lockedDraft, onWhatIsInForce } from './drafts.ts'
import { blankUnder, versionOf } from './documents.ts'
import type { Handbook } from './handbook/model.ts'
import { foundAgain, keptOf, namesOfLines, partsBetween, placeOf, readChosen, readReach, type Lines, type Part, type Place } from './lines.ts'
import { standingOf, worksOn, type Standing } from './people.ts'
import { reachesOf } from './reaches.ts'
import { comments, type Draft } from './schema.ts'

/**
 * What people say about particular lines of what a draft changes, and what is
 * answered to that. There is nothing to send off at the end: each is there for
 * everybody as soon as it is posted. None of it stands in the way of a draft,
 * settled or not.
 */

export type Comment = typeof comments.$inferSelect
/** One that is on some lines, and not an answer to another. */
export type OnLines = Comment & { path: string; first: number; last: number; lines: Lines }
export interface Thread {
  on: OnLines
  replies: Comment[]
}

/** While it is being written, and while it is in review. */
const underWay = ({ state }: Pick<Draft, 'state'>) => state === 'open' || state === 'review'

type Whose = Pick<Draft, 'state' | 'author' | 'groups' | 'referrals'>

/** Whoever may say what they think of a draft in review, and whoever is writing it. */
export const mayComment = (standing: Standing, draft: Whose): boolean => underWay(draft) && (standing.drafts || worksOn(standing, draft))

/** Whoever made it, and whoever is writing the draft: to say that it is dealt with, or that it is not after all. */
export const maySettle = (standing: Standing, draft: Whose, { person }: Pick<Comment, 'person'>): boolean => underWay(draft) && (person === standing.sub || worksOn(standing, draft))

/**
 * Both sides of what a draft changes: what is in force, and that with the
 * draft's changes in it, as it is being written. In review, those are what was
 * sent: what somebody is asked to agree to, and says something about. One that
 * was adopted is beside what was in force before it; nothing, for one of
 * several that a single update of the site brought, which has no version of its
 * own.
 */
const comparedIn = async (draft: Draft): Promise<{ before: Handbook; after: Handbook } | undefined> => {
  const { tenant, id, state } = draft
  if (state === 'adopted') {
    const adoption = await adoptionOfDraft(tenant, id)
    const after = adoption && (await versionOf(tenant, adoption.number))
    if (!after) return undefined
    const before = adoption.number > 1 ? await versionOf(tenant, adoption.number - 1) : undefined
    return { before: before?.handbook ?? blankUnder(after.handbook), after: after.handbook }
  }
  // Of one that was given up, whatever had been typed as well: nobody will save it now. What has been adopted since is on both sides, and is not what it changes.
  const { current, merged } = await onWhatIsInForce(state === 'closed' ? { ...draft, state: 'open' } : draft)
  return { before: current, after: merged }
}

/** The same, a part after another, by their lines. */
export const partsOf = async (draft: Draft): Promise<Part[]> => {
  const sides = await comparedIn(draft)
  return sides ? partsBetween(sides.before, sides.after) : []
}

/** What was said about the lines of a draft, each with what was answered, the oldest first. */
export const threadsOf = async ({ tenant, id }: Pick<Draft, 'tenant' | 'id'>): Promise<Thread[]> => {
  const all = await (await db())
    .select()
    .from(comments)
    .where(and(eq(comments.tenant, tenant), eq(comments.draft, id)))
    .orderBy(comments.createdAt)
  return all.flatMap((on) => (isOnLines(on) ? [{ on, replies: all.filter(({ replyTo }) => replyTo === on.id) }] : []))
}

const isOnLines = (comment: Comment): comment is OnLines => comment.replyTo === null && comment.path !== null && comment.first !== null && comment.last !== null && comment.lines !== null

/** Where each is now, of those whose lines still read as they did. */
export const placesOf = (parts: readonly Part[], threads: readonly Thread[]): Map<string, Place> =>
  new Map(
    threads.flatMap(({ on }) => {
      const place = placeOf(parts, on)
      return place ? [[on.id, place] as const] : []
    })
  )

/** Those that are not settled, as somebody going through them would come to them: in the order of what the draft changes, and then those whose lines have changed since. */
export const waitingIn = (parts: readonly Part[], threads: readonly Thread[], places: ReadonlyMap<string, Place>): Thread[] => {
  const at = ({ on: { id } }: Thread) => {
    const place = places.get(id)
    return place ? [parts.indexOf(place.part), place.last] : [parts.length, 0]
  }
  return threads.filter(({ on }) => !on.settledAt).toSorted((one, other) => at(one)[0] - at(other)[0] || at(one)[1] - at(other)[1])
}

/** Comment on some lines of what a draft changes. `reach` is what the form sent for how far it goes: see `reachesOf`. */
export const leaveComment = async (tenant: string, id: string, by: string, { path, first, reach, from, to, body }: { path: string; first: number; reach: string; /** The words that were chosen, where they were: see `Chosen`. */ from?: number; to?: number; body: string }): Promise<string> => {
  const draft = await findDraft(tenant, id)
  if (!draft) throw new DraftError('not_found')
  if (isFinished(draft)) throw finishedAs(draft)
  const part = (await partsOf(draft)).find((one) => one.path === path)
  const comment = randomUUID()
  await (await db()).transaction(async (tx) => {
    const now = await lockedDraft(tx, tenant, id)
    if (!mayComment(await standingOf(tenant, by, tx), now)) throw new DraftError('not_allowed')
    const lines = readReach(part, first, reach)
    // They have been changed since they were shown them, or this very moment.
    if (!part || !lines || now.updatedAt.getTime() !== draft.updatedAt.getTime()) throw new DraftError('changed_meanwhile')
    const kept = keptOf(part, lines.first, lines.last)
    const chosen = readChosen(kept.on, from, to)
    await tx.insert(comments).values({ tenant, id: comment, draft: id, commit: now.head, person: by, body, path, ...lines, lines: { ...kept, ...(chosen ? { chosen } : {}) } })
  })
  return comment
}

/** For whoever has no JavaScript to look for it with, and has just been refused: where the paragraph is now that their form was about, with those around it. Nowhere, once it reads any other way, or for somebody who may not comment on it. */
export const stillThere = async (tenant: string, id: string, by: string, { path, first, reach }: { path: string; first: number; reach: string }): Promise<{ first: number; lines: Lines; reaches: ReturnType<typeof reachesOf> } | undefined> => {
  const draft = await findDraft(tenant, id)
  if (!draft || !mayComment(await standingOf(tenant, by), draft)) return undefined
  const part = (await partsOf(draft)).find((one) => one.path === path)
  const at = part && foundAgain(part, first, reach)
  return part && at !== undefined ? { first: at, lines: keptOf(part, at, at), reaches: reachesOf(namesOfLines(part), at) } : undefined
}

/** Of one draft: a comment on some lines of it. */
const itsComment = (tenant: string, draft: string, id: string) => and(eq(comments.tenant, tenant), eq(comments.draft, draft), eq(comments.id, id), isNull(comments.replyTo))

/** Answer one. */
export const replyTo = async (tenant: string, id: string, by: string, to: string, body: string): Promise<string> => {
  const comment = randomUUID()
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    if (!mayComment(await standingOf(tenant, by, tx), draft)) throw new DraftError('not_allowed')
    const [on] = await tx.select({ id: comments.id }).from(comments).where(itsComment(tenant, id, to))
    if (!on) throw new DraftError('not_found')
    await tx.insert(comments).values({ tenant, id: comment, draft: id, commit: draft.head, person: by, body, replyTo: to })
  })
  return comment
}

/** Say that what one asks has been dealt with; or, with `settled` false, that it has not. */
export const settleComment = async (tenant: string, id: string, by: string, comment: string, settled: boolean): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const draft = await lockedDraft(tx, tenant, id)
    const [on] = await tx.select().from(comments).where(itsComment(tenant, id, comment)).for('update')
    if (!on) throw new DraftError('not_found')
    if (!maySettle(await standingOf(tenant, by, tx), draft, on)) throw new DraftError('not_allowed')
    // Somebody else has done it meanwhile: when it was, and by whom, stays.
    if ((on.settledAt !== null) === settled) return
    await tx
      .update(comments)
      .set({ settledAt: settled ? new Date() : null, settledBy: settled ? by : null })
      .where(itsComment(tenant, id, comment))
  })
}
