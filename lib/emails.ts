import { setTimeout as wait } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { and, eq, getTableColumns, inArray, lte, sql } from 'drizzle-orm'
import { isPreview } from './config.ts'
import { db, type Executor } from './db.ts'
import { deliver, NotTaken } from './delivering.ts'
import type { Id } from './handbook/model.ts'
import { withoutValues } from './log.ts'
import { inDays, inSeconds, LEASE_S, lookingFor, MOST_AT_ONCE, now, RIGHT_AWAY_S, waitAfter } from './outbox.ts'
import { emails } from './schema.ts'
import { deliveryUrl, siteToDo, type Site } from './site.ts'

/**
 * What somebody is sent an email about, as it waits for them and nobody else.
 * What it is about is written down as it comes about (`telling.ts`), and the
 * email once it goes: see `outbox.ts` for how it gets there, and
 * `emails-written.tsx` for what it says. Where no service delivers email, none
 * is sent, and everything here is on a page all the same.
 *
 * What every member is told of is something else: see `notices.ts`.
 */

/** What an email is about. */
export type About =
  /** Their approval is one of those that a draft in review needs. `again` where they had said something of a version before. */
  | { what: 'approval'; draft: string; again?: true }
  /** Somebody asked for changes to what they wrote, in this version of it. */
  | { what: 'changes'; draft: string; commit: string; by: string }
  /** A draft has everything it needs, and an officer can adopt it. */
  | { what: 'ready'; draft: string; commit: string }
  /** They sign for the organization, and these wait for that: policies of its own that bind somebody, and those by which it agrees to one of another organization's. */
  | { what: 'sign'; ours: Id[]; agreed: Id[] }
  /** Another organization, that this one follows by that name, has adopted these, which bind this one once it agrees and both have signed. */
  | { what: 'bound'; parent: string; policies: Id[] }

/** How long it is tried for: after that it is old news. */
const GIVEN_UP_DAYS = 3
/** How long one that comes by goes on at it. What is left is somebody else's. */
const WORKS_FOR_MS = 45_000

export type Row = typeof emails.$inferSelect

const looking = lookingFor('emails')
/** Those of a preview are a preview's to send, and those of the site the site's. */
const ofThisOne = (tenant: string) => and(eq(emails.tenant, tenant), eq(emails.preview, isPreview()))

/**
 * Each of these is sent an email, once the transaction in which this comes
 * about is over. One about the same that nobody has begun to send is about this
 * as well, as what it says is written as it goes.
 */
export const writeTo = async (tx: Pick<Executor, 'insert' | 'select'>, tenant: string, whom: Iterable<string>, about: About): Promise<void> => {
  const people = [...new Set(whom)]
  if (people.length === 0) return
  // Held on to until this is over, or it could go, and be read, before there is anything of this to see.
  const waiting = await tx
    .select({ sub: emails.sub, about: emails.about })
    .from(emails)
    .where(and(ofThisOne(tenant), eq(emails.attempts, 0), inArray(emails.sub, people)))
    .orderBy(emails.id)
    .for('update')
  const more = people.filter((sub) => !waiting.some((one) => one.sub === sub && isDeepStrictEqual(one.about, about)))
  if (more.length > 0) await tx.insert(emails).values(more.map((sub) => ({ tenant, sub, about, preview: isPreview(), nextAt: now, expiresAt: inDays(GIVEN_UP_DAYS) })))
  looking.wasWritten()
}

const its = ({ tenant, id }: Row) => and(eq(emails.tenant, tenant), eq(emails.id, id))

/** Take on what is to be sent now, if nobody has. */
const take = async (tenant: string): Promise<Row[]> => {
  const database = await db()
  const due = database
    .$with('due')
    .as(database.select({ id: emails.id }).from(emails).where(and(ofThisOne(tenant), lte(emails.nextAt, now))).orderBy(emails.nextAt).limit(MOST_AT_ONCE).for('update', { skipLocked: true }))
  return database
    .with(due)
    .update(emails)
    .set({ attempts: sql`${emails.attempts} + 1`, nextAt: inSeconds(LEASE_S) })
    .from(due)
    .where(and(eq(emails.tenant, tenant), eq(emails.id, due.id)))
    .returning(getTableColumns(emails))
}

const secondsUntilNext = async (tenant: string): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${emails.nextAt}) - ${now})::float8` }).from(emails).where(ofThisOne(tenant))
  return seconds
}

/** Write one, and have it sent. Undefined where that is done with, and else what is in the way. */
const sendOne = async (site: Site, url: string, row: Row): Promise<Error | undefined> => {
  const database = await db()
  try {
    // Only here: whoever only has something written down needs none of how it looks.
    const { emailFor } = await import('./emails-written.tsx')
    const email = await emailFor(site, row)
    if (email) await deliver(site, url, row.sub, { ...email, expiresAt: row.expiresAt }, `${row.about.what}-${row.id}`)
    await database.delete(emails).where(its(row))
    return undefined
  } catch (error) {
    if (error instanceof NotTaken && error.isFinal) {
      await database.delete(emails).where(its(row))
      console.error(`[procedure] an email about ${row.about.what} was turned away, and is not sent`, withoutValues(error))
      return undefined
    }
    await database.update(emails).set({ nextAt: inSeconds(waitAfter(row.attempts)) }).where(its(row))
    return withoutValues(error)
  }
}

/** Send what there is to send on a site, as far as it can be now. */
export const sendEmails = async (of: Site): Promise<void> => {
  // On its own domain, whichever address of this deployment somebody came by.
  const site = siteToDo(of, of.tenant)
  if (!site) return
  const { tenant } = site
  const [url, until] = [deliveryUrl(site), Date.now() + WORKS_FOR_MS]
  const gone = await (await db()).delete(emails).where(and(ofThisOne(tenant), url ? lte(emails.expiresAt, now) : undefined)).returning({ id: emails.id })
  if (!url) return
  if (gone.length > 0) console.warn(`[procedure] ${gone.length} emails could not be sent in ${GIVEN_UP_DAYS} days, and are not any more`)
  while (Date.now() < until) {
    const taken = await take(tenant)
    const problems = await Promise.all(taken.map((row) => sendOne(site, url, row)))
    const problem = problems.find((one) => one !== undefined)
    if (problem) console.warn('[procedure] an email has not been sent yet', problem)
    const next = await secondsUntilNext(tenant)
    if (next === null || next > RIGHT_AWAY_S) return
    // What somebody else is just writing, or has a hold of, is not to be had yet.
    if (next > 0 || problem || taken.length === 0) await wait(Math.max(0.2, next) * 1000)
  }
}

/** Send them as somebody comes by, once they have their answer. It never throws. */
export const sendAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await sendEmails(site).catch((error: unknown) => console.error('[procedure] what is to be sent could not be', withoutValues(error)))
}
