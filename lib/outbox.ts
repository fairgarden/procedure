import { sql } from 'drizzle-orm'

/**
 * What another service is asked to send, once whoever brought it about has
 * their answer: an email to somebody (`emails.ts`), and a notice to every
 * member (`notices.ts`). Each is written in the transaction in which it comes
 * about, so there is the one exactly where there is the other. Nobody waits for
 * a service that is slow, and nothing they did fails with one that is down. What
 * was not taken is tried again as anybody comes by, or as a schedule calls,
 * less and less often.
 */

/** While one is being sent nobody else sends it: far longer than any service is waited for. */
export const LEASE_S = 90
export const MOST_AT_ONCE = 10
/** Tried again right away, once, in case it was only a moment; then after this, and twice as long each time. */
export const RIGHT_AWAY_S = 2
const FIRST_WAIT_S = 30
const LONGEST_WAIT_S = 60 * 60
export const waitAfter = (attempts: number) => (attempts === 1 ? RIGHT_AWAY_S : Math.min(FIRST_WAIT_S * 2 ** (attempts - 2), LONGEST_WAIT_S))

export const now = sql`clock_timestamp()`
export const inSeconds = (seconds: number) => sql`clock_timestamp() + ${seconds} * interval '1 second'`
export const inDays = (days: number) => sql`clock_timestamp() + ${days} * interval '1 day'`

/** What this process remembers of it, once for all: a build has this module more than once, in its pages and in its routes. */
interface Remembered {
  /** When something was last written. Whoever did may not be done yet as somebody else looks, so it is looked for a while longer. */
  writtenAt: number
  /** When it was last looked for what is left from before, by the tenant. */
  looked: Map<string, number>
}
const LOOKED_FOR_MS = 30_000
/** How often it is looked for what is left from before, for each tenant. */
const LOOK_AGAIN_MS = 15_000

/** When to look for what is to be sent, as somebody comes by: for what they brought about, and now and then for what is left from others. */
export const lookingFor = (what: string) => {
  const key = Symbol.for(`@fairgarden/procedure/${what}`)
  const remembered = ((globalThis as Record<symbol, Remembered | undefined>)[key] ??= { writtenAt: -Infinity, looked: new Map() })
  return {
    wasWritten: (): void => {
      remembered.writtenAt = Date.now()
    },
    isTime: (tenant: string): boolean => {
      const at = Date.now()
      const { writtenAt, looked } = remembered
      if (at - writtenAt > LOOKED_FOR_MS && at - (looked.get(tenant) ?? 0) < LOOK_AGAIN_MS) return false
      if (looked.size > 1000) looked.clear()
      looked.set(tenant, at)
      return true
    },
  }
}
