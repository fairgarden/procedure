import { after } from 'next/server'
import { and, eq, lte } from 'drizzle-orm'
import { isPreview } from './config.ts'
import { db } from './db.ts'
import { tellOfDays } from './drafts.ts'
import { sendAfter, sendEmails } from './emails.ts'
import { withoutValues } from './log.ts'
import { sendNotices, tellAfter, toSend } from './notices.ts'
import { lookingFor, now } from './outbox.ts'
import { emails, notices } from './schema.ts'
import { resolveSite, siteToDo, type Site } from './site.ts'

/** Once whoever came by has their answer, what is to be sent by email is: see `outbox.ts`. */
export const afterwards = (site: Site): void => {
  after(() => tellAfter(site))
  after(() => sendAfter(site))
}

/** Each by itself: that one can't be done keeps nothing from the others. */
const each = (what: () => Promise<void>) => what().catch((error: unknown) => console.error('[procedure] what was due could not be done', withoutValues(error)))

/** That a day has come is worked out from everything about a draft, so not each time that somebody calls. */
const looking = lookingFor('days')
const EVERYWHERE = '*'

/** The same on every site there is, as far as anything is due there; with what comes about by its day alone, and nobody doing anything. */
export const doAllThatIsDue = async (at: Site | undefined): Promise<void> => {
  if (looking.isTime(EVERYWHERE)) await each(tellOfDays)
  const database = await db()
  const waiting = await Promise.all([
    database.selectDistinct({ tenant: notices.tenant }).from(notices).where(and(toSend(), lte(notices.nextAt, now))),
    database.selectDistinct({ tenant: emails.tenant }).from(emails).where(and(eq(emails.preview, isPreview()), lte(emails.nextAt, now))),
  ])
  const [toTell, toWrite] = waiting.map((rows) => rows.flatMap(({ tenant }) => siteToDo(at, tenant) ?? []))
  for (const site of toTell) await each(() => sendNotices(site))
  for (const site of toWrite) await each(() => sendEmails(site))
}

/**
 * `/api/webhooks/due`: that, for a schedule to call now and then, so that
 * nothing waits for somebody to come by. Who asks is nothing to it: it is told
 * nothing, and nothing is done sooner than its time.
 */
export const doWhatIsDue = (request: Request, segment: unknown): Response => {
  const at = resolveSite(segment, request.headers)
  after(() => each(() => doAllThatIsDue(at)))
  return new Response(null, { status: 202 })
}
