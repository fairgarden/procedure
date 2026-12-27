import { and, eq, gt, or, sql, type SQL } from 'drizzle-orm'
import { db, type Executor, type Transaction } from './db.ts'
import { people, revocations } from './schema.ts'
import type { Session } from './session.ts'

/**
 * What is over before its time: the one list that every request with a
 * session is checked against (`knownSession`), and every sign-in before it
 * begins one (`rememberSignIn`).
 *
 * What ends somebody's sessions has a moment, by the clock of whoever says so,
 * and is only ever compared with one by the same clock: this database's, or
 * the id service's, which the `iat` of an ID token is by.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type RevocationKind =
  /** One session, by its `jti`: they signed out of it here. */
  | 'session'
  /** Every session from one sign-in at the id service, by its `sid`: it ended there. */
  | 'sign-in'
  /** Every session of somebody that began here before a moment, by this database's clock: what they are to the organization has changed. */
  | 'begun'
  /** Every session of somebody by an ID token from before a moment, by the id service's clock: it ended all there were. */
  | 'told'

/** For how long a session is good. */
export const SESSION_HOURS = 12
/** Until when something about a session matters: as long as one can last, and an hour more, since clocks differ. */
export const OUTLASTED = sql`now() + ${`${SESSION_HOURS + 1} hours`}::interval`
/** How many rows that no longer matter go as another comes: more than come, and few enough that nobody waits for it. */
const AT_ONCE = 20

/** The moment by this database's clock, in milliseconds: what a session is dated with. */
export const databaseNow = async (): Promise<number> => {
  const { rows } = await (await db()).execute<{ now: number }>(sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as now`)
  return rows[0].now
}

/**
 * One transaction that has somebody to itself, for whatever says that something
 * of theirs is over or has changed, and for whatever begins a session: either
 * finds what the other did. It is a lock by their name, and not on their row,
 * since there is none of somebody who is only just coming in.
 */
export const holding = async <Result>(tenant: string, sub: string, work: (tx: Transaction) => Promise<Result>): Promise<Result> =>
  (await db()).transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`procedure:person:${tenant}:${sub}`}, 0))`)
    return work(tx)
  })

/** Whether anything on the list is about a session. One of the release before has no `jti`, `sid` or `toldAt`, and is over by whatever is about the person. */
export const isOver = (tenant: string, { sub, jti, sid, at, toldAt = 0 }: Pick<Session, 'sub' | 'jti' | 'sid' | 'at' | 'toldAt'>): SQL<boolean> => {
  const listed = (kind: RevocationKind, id: string, from?: number) =>
    and(eq(revocations.kind, kind), eq(revocations.id, id), from === undefined ? undefined : gt(revocations.before, new Date(from)))
  const about = or(jti ? listed('session', jti) : undefined, sid ? listed('sign-in', sid) : undefined, listed('begun', sub, at), listed('told', sub, toldAt))
  return sql<boolean>`exists (select 1 from ${revocations} where ${and(eq(revocations.tenant, tenant), about)})`
}

/** Put something on the list. What is there already stays for longer, and with the later of the two moments: the older can come after the newer. */
export const revoke = async (executor: Executor, tenant: string, kind: RevocationKind, id: string, before: Date | SQL | null = null): Promise<void> => {
  await executor
    .insert(revocations)
    .values({ tenant, kind, id, before, until: OUTLASTED })
    .onConflictDoUpdate({
      target: [revocations.tenant, revocations.kind, revocations.id],
      set: { before: sql`greatest(${revocations.before}, excluded.before)`, until: sql`excluded.until` },
    })
  await forgetSome(executor, tenant)
}

/**
 * Take out a few rows that no longer matter, the oldest first, and none that
 * somebody else is at. The last thing in its transaction: it has other
 * people's rows until that is over, and two that each went on to a row of the
 * other's would wait for one another.
 *
 * Never a member or an advisor, whatever their row says. The release before
 * knows nothing of `forgetAt`, and where it is put back it leaves that on
 * somebody it lets in.
 */
export const forgetSome = async (executor: Executor, tenant: string): Promise<void> => {
  const nobody = sql`not ${people.member} and not ${people.advisor}`
  for (const [table, until, only] of [[revocations, revocations.until, sql`true`], [people, people.forgetAt, nobody]] as const) {
    await executor.execute(
      sql`delete from ${table} where ctid = any(array(select ctid from ${table} where ${table.tenant} = ${tenant} and ${until} < now() and ${only} order by ${until} limit ${AT_ONCE} for update skip locked))`
    )
  }
}
