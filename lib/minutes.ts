import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { db } from './db.ts'
import type { Approved, DecisionSpec } from './decision-spec.ts'
import { correctionOf, heldNow } from './drafts.ts'
import type { Held } from './handbook/correcting.ts'
import { adoptions, decisions } from './schema.ts'

/**
 * What a version of the documents rests on, where a meeting decided it: the
 * minutes that have it, whether those are approved yet, and what they were put
 * right by. It is in force either way; this is for whoever reads it to know.
 */

export interface OnMinutes {
  /** The day of the meeting that decided it, and where the minutes of that are. */
  heldOn: string
  minutes: string
  approved: Approved | null
  /** Where this version is what it was put right to: at which meeting. */
  corrected?: Pick<NonNullable<DecisionSpec['corrected']>, 'heldOn' | 'minutes'>
  /** The version that puts this one right, once that is in force. */
  since?: number
  /** The day it was to take effect, where minutes put only that right, and it was in force by then: null, as soon as it was adopted. And at which meeting they did. */
  day?: { on: string | null; heldOn: string }
  /** The files of the documents that say what was decided. Not there, where nobody had said in words what that was: then all of it rests on it. */
  as?: string[]
  /** Where what was adopted isn't all as it was decided, what is and what isn't: see `correcting.ts`. */
  otherwise?: Held
}

/** Whether a file of the documents says what they decided. */
export const isAsDecided = ({ as }: OnMinutes, path: string): boolean => as === undefined || as.includes(path)

/** By the drafts that the versions were: none, for one that no meeting's own app told. Where one carries out more than one decision, the last of them. */
export const minutesBehind = async (tenant: string, drafts: readonly string[]): Promise<Map<string, OnMinutes>> => {
  const behind = new Map<string, OnMinutes>()
  if (drafts.length === 0) return behind
  const database = await db()
  const told = await database
    .select()
    .from(decisions)
    .where(and(eq(decisions.tenant, tenant), or(inArray(decisions.draft, [...drafts]), sql`exists (select 1 from jsonb_array_elements(${decisions.was}) as told where ${inArray(sql`told ->> 'draft'`, [...drafts])})`)))
    .orderBy(decisions.createdAt)
  const later = told.flatMap(({ draft, was }) => [...was.map((telling) => telling.draft), draft]).filter((id) => id !== null)
  const numbers = new Map(later.length === 0 ? [] : (await database.select({ draft: adoptions.draft, number: adoptions.number }).from(adoptions).where(and(eq(adoptions.tenant, tenant), inArray(adoptions.draft, later)))).map(({ draft, number }) => [draft, number] as const))
  const carrying = drafts.filter((id) => told.some(({ draft, was }) => draft === id || was.some((telling) => telling.draft === id)))
  const held = new Map((await Promise.all(carrying.map(async (id) => (await heldNow({ tenant, id })).map((one) => [`${id} ${one.uid}`, one.held] as const)))).flat())
  for (const decision of told) {
    const { uid, spec, draft, was, approved } = decision
    // One that too few were there for puts nothing right yet, and is no part of what is read.
    const isStanding = draft !== null || was.length === 0 || (await correctionOf(database, decision))?.met !== false
    const tellings = [...was, ...(isStanding ? [{ spec, draft }] : [])]
    tellings.forEach((telling, index) => {
      if (telling.draft === null || !drafts.includes(telling.draft)) return
      const { corrected } = telling.spec
      const how = held.get(`${telling.draft} ${uid}`)
      const after = tellings.slice(index + 1)
      const next = after.find((other) => other.draft !== null && other.draft !== telling.draft && numbers.has(other.draft))
      // As it was put right to since, up to what changed it again: with no draft of its own, there was nothing to change for that.
      const { effectiveOn: on = null, corrected: right } = (next ? after.slice(0, after.indexOf(next)) : after).findLast(({ draft: its, spec: said }) => its === null && said.corrected?.vote.adopted)?.spec ?? telling.spec
      behind.set(telling.draft, {
        heldOn: telling.spec.heldOn,
        minutes: telling.spec.minutes,
        approved,
        ...(corrected && index > 0 ? { corrected: { heldOn: corrected.heldOn, minutes: corrected.minutes } } : {}),
        ...(next ? { since: numbers.get(next.draft!) } : {}),
        ...(right && on !== (telling.spec.effectiveOn ?? null) ? { day: { on, heldOn: right.heldOn } } : {}),
        ...(how ? { as: how.as } : {}),
        ...(how && (!how.is || how.otherwise.length > 0) ? { otherwise: how } : {}),
      })
    })
  }
  return behind
}
