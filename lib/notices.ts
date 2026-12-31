import { setTimeout as wait } from 'node:timers/promises'
import { and, eq, getTableColumns, isNull, lte, or, sql } from 'drizzle-orm'
import { isPreview } from './config.ts'
import { db, type Executor } from './db.ts'
import { digestOf, NotTaken, signerOf } from './delivering.ts'
import { beginningOf } from './handbook/dates.ts'
import { withoutValues } from './log.ts'
import { inSeconds, LEASE_S, lookingFor, now, waitAfter } from './outbox.ts'
import { drafts, notices, type Draft } from './schema.ts'
import { hasMembersService, membersUrl } from './services.ts'
import { siteToDo, type Site } from './site.ts'

/**
 * Telling every member, by email, of a draft that they vote on. Whoever they
 * are is the members service's to know, so that is asked to: this one writes
 * what it says, in every language it has, and is told when it was sent, and how
 * many of them it could not be sent to. See the members service's `notices.ts`
 * for its side.
 *
 * The days a vote has to wait count from then, and not from when the draft was
 * put in review: so for as long as they have not been told, there has been no
 * notice. It is tried for as long as that version is in review. Where it comes
 * to nothing, or takes far too long, an officer is asked whether everyone was
 * told in another way. Where the bylaws ask for no notice, nothing waits for
 * it: see `countsFromTelling`.
 *
 * Whoever has theirs on paper is sent a letter, which somebody has to print and
 * mail. Everybody's notice waits for that too, and the draft's page says so.
 *
 * And where nothing here can tell the members anything, which is what the first
 * answer says, they are told by people, as they always were, and the days count
 * from when it was put in review. Not where that is said later on: by then
 * everyone looking has been told that an email is on its way.
 */

const VERSION = 'members.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-notice+jwt'
/** Longer than the members service waits for the one that sends it, in every language. */
const PATIENCE_MS = 60_000
/** As somebody goes on changing a draft in review, each version of it is another: they are told of the last of several. */
const SETTLES_S = 30 * 60
/** Where it has not gone to all of them so long after it was tried first, whoever is waiting for it is asked whether everybody was told in another way. */
const LATE_MS = 60 * 60_000
/** How long one that comes by goes on at it, and how long it waits between two goes. What is left is somebody else's. */
const WORKS_FOR_MS = 45_000
const WAITS_S = 16
/** It goes to a few of them at a time: asked again soon whether all of them have it, and then twice as long after each time, but for this. */
const LOOKED_AT_S = 5 * 60
/** Nobody has it in front of them just now, as it is changed or on its way to the repository: looked at again after this. */
const LATER_S = 60 * 60
/** What it says where it has nothing to send any with. */
const NOT_HERE = 501
/** What it says of a notice that would be no better another time. */
const NEVER = new Set([400, 413, 422])

export type NoticeRow = typeof notices.$inferSelect

const looking = lookingFor('notices')
/** What is still to be sent: a preview's by a preview, and the site's by the site. */
export const toSend = () => and(eq(notices.preview, isPreview()), eq(notices.failed, false))
const ofSite = (tenant: string) => and(eq(notices.tenant, tenant), toSend())
const its = ({ tenant, id }: Pick<NoticeRow, 'tenant' | 'id'>) => and(eq(notices.tenant, tenant), eq(notices.id, id))
const ofDraft = ({ tenant, id }: Pick<Draft, 'tenant' | 'id'>) => and(eq(notices.tenant, tenant), eq(notices.draft, id))

/** The one about a draft's version that is still to be sent. */
export const waitingNotice = async (executor: Executor, draft: Pick<Draft, 'tenant' | 'id' | 'announcedCommit'>): Promise<NoticeRow | undefined> => {
  const [row] = await executor.select().from(notices).where(ofDraft(draft))
  return row && row.commit === draft.announcedCommit ? row : undefined
}

/** Whether it can't be sent, or was still not with everybody as that was asked long after. That it is long ago says nothing: it may have gone since it was asked last. */
export const isStuck = ({ failed, overdue }: Pick<NoticeRow, 'failed' | 'overdue'>): boolean => failed || overdue
/** Whether it is, now that it was asked about and has not gone to all of them. */
const isLate = ({ triedAt }: NoticeRow): boolean => triedAt !== null && Date.now() - triedAt.getTime() > LATE_MS

/** Nobody is to be told of the version there was any more. What there was, where they had yet to be. */
export const dropNotice = async (tx: Executor, draft: Pick<Draft, 'tenant' | 'id'>): Promise<NoticeRow | undefined> => (await tx.delete(notices).where(ofDraft(draft)).returning())[0]

/** Everybody is to be told of this version, `soon`, or once nobody has changed it again for a while. `again` where some of them may have been told of one before. Nothing where there is no telling them from here. */
export const writeNotice = async (tx: Executor, { tenant, id }: Pick<Draft, 'tenant' | 'id'>, commit: string, { soon, again }: { soon: boolean; again: boolean }): Promise<void> => {
  if (!hasMembersService()) return
  await tx.insert(notices).values({ tenant, draft: id, commit, preview: isPreview(), nextAt: soon ? now : inSeconds(SETTLES_S), again })
  looking.wasWritten()
}

/** Take on one that is to be sent now, if nobody has. */
const take = async (tenant: string): Promise<NoticeRow | undefined> => {
  const database = await db()
  const due = database
    .$with('due')
    .as(database.select({ id: notices.id }).from(notices).where(and(ofSite(tenant), lte(notices.nextAt, now))).orderBy(notices.nextAt).limit(1).for('update', { skipLocked: true }))
  const [row] = await database
    .with(due)
    .update(notices)
    .set({ attempts: sql`${notices.attempts} + 1`, triedAt: sql`coalesce(${notices.triedAt}, ${now})`, nextAt: inSeconds(LEASE_S) })
    .from(due)
    .where(and(eq(notices.tenant, tenant), eq(notices.id, due.id)))
    .returning(getTableColumns(notices))
  return row
}

const secondsUntilNext = async (tenant: string): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${notices.nextAt}) - ${now})::float8` }).from(notices).where(ofSite(tenant))
  return seconds
}

/** Everybody was told of it, then, but for so many, which `counts` or not. Where it has been changed meanwhile, that is what they knew of it before. */
const wasSent = async ({ tenant, draft: id, commit, ...row }: NoticeRow, { sentAt, unreached }: { sentAt: Date; unreached: number }, counts: boolean): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const draft = and(eq(drafts.tenant, tenant), eq(drafts.id, id))
    await tx.select({ id: drafts.id }).from(drafts).where(draft).for('update')
    const [still] = await tx.delete(notices).where(its({ tenant, ...row })).returning({ id: notices.id })
    if (still) await tx.update(drafts).set({ unreached, ...(counts ? { announcedAt: sentAt } : {}) }).where(and(draft, eq(drafts.announcedCommit, commit)))
    else await tx.update(drafts).set({ priorCommit: commit, priorAt: sentAt }).where(and(draft, eq(drafts.state, 'review'), sql`${drafts.announcedCommit} is distinct from ${commit}`, isNull(drafts.scopeBy), or(isNull(drafts.priorAt), lte(drafts.priorAt, sentAt))))
  })

/** What became of it: it was sent to everybody it could be; or is on its way; or can't be sent to anybody, or not from here at all. */
type Became = { is: 'sent'; sentAt: Date; /** The day the last letter was mailed, where any of them has theirs on paper. */ mailedOn?: string; unreached: number } | { is: 'going'; letters: number } | { is: 'failed' | 'not-here' }

const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))

/** Ask the members service to send it, or how far it is with that. */
const ask = async (site: Site, url: string, spec: Record<string, unknown>): Promise<Became> => {
  const body = JSON.stringify({ apiVersion: VERSION, kind: 'Notice', spec })
  const sign = await signerOf(site)
  const token = await sign({ digest: digestOf(body) }, TOKEN_TYPE, url, '60s')
  let response: Response
  try {
    response = await fetch(`${url}/api/v1alpha1/notices`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.timeout(PATIENCE_MS),
      redirect: 'error',
    })
  } catch (error) {
    throw new NotTaken('The members service could not be reached', { cause: error })
  }
  if (response.status === NOT_HERE) return { is: 'not-here' }
  if (NEVER.has(response.status)) {
    console.error(`[procedure] the members service turned a notice away, with ${response.status}`)
    return { is: 'failed' }
  }
  if (!response.ok) throw new NotTaken(`The members service answered ${response.status}`)
  const { phase, sentAt, mailedOn, letters, unreached } = ((await response.json().catch(() => undefined)) as { status?: Record<string, unknown> } | undefined)?.status ?? {}
  if (phase === 'Sending') return { is: 'going', letters: typeof letters === 'number' ? letters : 0 }
  if (phase === 'Failed') return { is: 'failed' }
  const at = new Date(phase === 'Sent' && typeof sentAt === 'string' ? sentAt : Number.NaN)
  if (Number.isNaN(at.getTime())) throw new NotTaken('The members service did not say what became of it')
  return { is: 'sent', sentAt: at, ...(isDay(mailedOn) ? { mailedOn } : {}), unreached: typeof unreached === 'number' ? unreached : 0 }
}

/** Have one sent, or see how far it is, or that there is nothing to send. What is in the way, where something is. */
const sendOne = async (site: Site, row: NoticeRow): Promise<Error | undefined> => {
  const database = await db()
  try {
    const url = await membersUrl(site)
    const { noticeFor } = await import('./notice-written.tsx')
    const notice = await noticeFor(site, row)
    if (notice === 'later') {
      // Nothing was asked: it is no nearer to being late, or to having been tried.
      await database.update(notices).set({ nextAt: inSeconds(LATER_S), attempts: row.attempts - 1, triedAt: null, overdue: false }).where(its(row))
      return undefined
    }
    const became: Became = notice && url ? await ask(site, url, notice.spec) : { is: 'not-here' }
    if (became.is === 'sent') {
      // A letter is with everybody else's as of the day it was mailed, and by the calendar there: at what hour is not known.
      const mailedAt = became.mailedOn ? beginningOf(notice!.organization, became.mailedOn) : became.sentAt
      await wasSent(row, { ...became, sentAt: mailedAt > became.sentAt ? mailedAt : became.sentAt }, notice!.counts)
    } else if (became.is === 'going') await database.update(notices).set({ begun: true, letters: became.letters, overdue: isLate(row), nextAt: inSeconds(Math.min(2 ** row.attempts, LOOKED_AT_S)) }).where(its(row))
    // Nobody is to vote on it any more, or nothing waits for it; or from the first there was no telling them from here.
    else if (!notice?.counts || (became.is === 'not-here' && row.attempts === 1)) await database.delete(notices).where(its(row))
    else await database.update(notices).set({ failed: true }).where(its(row))
    return undefined
  } catch (error) {
    await database.update(notices).set({ overdue: isLate(row), nextAt: inSeconds(waitAfter(row.attempts)) }).where(its(row))
    return withoutValues(error)
  }
}

/** Have every notice sent that is to be on a site, as far as that can be now. */
export const sendNotices = async (of: Site): Promise<void> => {
  // On its own domain, whichever address of this deployment somebody came by.
  const site = siteToDo(of, of.tenant)
  if (!site) return
  const until = Date.now() + WORKS_FOR_MS
  while (Date.now() < until) {
    const row = await take(site.tenant)
    const problem = row && (await sendOne(site, row))
    if (problem) console.warn('[procedure] the members have not been told of a draft yet', problem)
    const next = await secondsUntilNext(site.tenant)
    if (next === null || next > WAITS_S || Date.now() + next * 1000 > until) return
    if (next > 0 || !row) await wait(Math.max(0.2, next) * 1000)
  }
}

/** The same as somebody comes by, once they have their answer. It never throws. */
export const tellAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await sendNotices(site).catch((error: unknown) => console.error('[procedure] the members could not be told of a draft', withoutValues(error)))
}
