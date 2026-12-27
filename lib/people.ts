import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db, type Executor } from './db.ts'
import type { Roster, Seated } from './handbook/approval.ts'
import type { Id } from './handbook/model.ts'
import { handbookAt, inForce, latestAdoption } from './documents.ts'
import { idFrom, type Position } from './handbook/model.ts'
import { bodiesOf, positionsHeld } from './handbook/positions.ts'
import { BOARD, committeeIn, committeeRef, EXECUTIVE, MEMBERSHIP, OFFICERS, type AdHocKind, type GroupRef } from './groups.ts'
import { adHocGroups, people, type Draft } from './schema.ts'
import type { Session } from './session.ts'

/**
 * Who may do what here, by the bodies they are on: `groups.ts` says what each
 * is. It is for members, and whoever the group has advise it: nobody else reads
 * anything (see `session.ts`).
 * Anyone on any body, as every member is, can start a draft, and work on one a
 * body of theirs works on; an officer can work on any.
 *
 * Nobody is put on anything here. The positions there are, and what each sits
 * on, are in the documents; which are somebody's, the id service says as they
 * sign in (see `auth.ts`). Before there are any positions to assign, a role
 * that names the officers themselves makes somebody one.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type Person = typeof people.$inferSelect

/** What something is by where an affiliate's own site did it, in place of somebody's `sub`: see `countersigning.ts`. */
const AFFILIATE = 'affiliate:'
export const byAffiliate = (id: Id) => `${AFFILIATE}${id}`
export const affiliateBehind = (by: string): Id | undefined => (by.startsWith(AFFILIATE) ? by.slice(AFFILIATE.length) : undefined)

export interface Standing {
  sub: string
  officer: boolean
  /** On whatever looks after what no committee does: the executive committee, as every officer is, or the board. */
  leads: boolean
  /** Every body they are on. */
  groups: GroupRef[]
  /** The positions they hold, of those there are. */
  positions: Position[]
  committees: Id[]
  /** Anyone in any body, and an advisor: they may start a draft, and say something about any. */
  drafts: boolean
  /** Helps the group without being of it: no body is theirs, so nothing they say of a draft counts for or against it. */
  advisor: boolean
}

/**
 * Keep who signed in, with only an address they have proven is theirs, and what
 * another service says they are. Of somebody who is no member nothing is kept;
 * of one who was, only that they are not any more, beside what they did here.
 */
export const rememberSignIn = async (
  tenant: string,
  { sub, email, emailVerified, name, member, advisor = false, roles = [] }: Pick<Session, 'sub' | 'email' | 'emailVerified' | 'name'> & { member: boolean; advisor?: boolean; roles?: string[] }
): Promise<void> => {
  const database = await db()
  if (!member && !advisor) {
    await database
      .update(people)
      .set({ member, advisor, roles: [], updatedAt: sql`now()` })
      .where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
    return
  }
  const known = { email: (emailVerified && email) || null, name, member, advisor: advisor && !member, roles: member ? roles : [] }
  await database
    .insert(people)
    .values({ tenant, sub, ...known })
    .onConflictDoUpdate({ target: [people.tenant, people.sub], set: { ...known, updatedAt: sql`now()` } })
}

/** Whether they could read here when they last signed in, in this browser or another, as a member and an advisor can; and since when a session has to be. */
export const readsHere = async (tenant: string, sub: string): Promise<{ reads: boolean; since?: Date }> => {
  const [person] = await (await db())
    .select({ member: people.member, advisor: people.advisor, since: people.sessionsEndedAt })
    .from(people)
    .where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
  return { reads: person?.member === true || person?.advisor === true, ...(person?.since ? { since: person.since } : {}) }
}

/** What they are to the organization has changed: they are nothing here until they sign in again, and are told anew. */
export const endSessionsOf = async (tenant: string, sub: string): Promise<void> => {
  await (await db())
    .update(people)
    .set({ sessionsEndedAt: sql`now()`, member: false, advisor: false, roles: [], updatedAt: sql`now()` })
    .where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
}

/** Whoever advises the group, as far as they have been here. */
export const advisorsOf = async (tenant: string): Promise<Person[]> =>
  (await db()).select().from(people).where(and(eq(people.tenant, tenant), eq(people.advisor, true))).orderBy(asc(people.name))

/** The bodies there are to be on: what is in force, and the groups in no document. */
const structureOf = async (tenant: string, executor: Executor) => {
  const latest = await latestAdoption(executor, tenant)
  const handbook = await handbookAt(executor, tenant, latest?.commit ?? null)
  const adHoc = (await executor.select().from(adHocGroups).where(eq(adHocGroups.tenant, tenant))).filter(({ endedAt }) => endedAt === null)
  return { handbook, adHoc }
}

export const standingOf = async (tenant: string, sub: string, executor?: Executor): Promise<Standing> => {
  const database = executor ?? (await db())
  const [person] = await database.select().from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
  if (!person) return { sub, officer: false, leads: false, groups: [], positions: [], committees: [], drafts: false, advisor: false }
  const { handbook, adHoc } = await structureOf(tenant, database)
  // A group that somebody started as a member is not theirs as an advisor.
  const groups = person.advisor ? [] : bodiesOf(handbook, adHoc, person)
  return {
    sub,
    officer: groups.includes(OFFICERS),
    leads: groups.some((group) => group === OFFICERS || group === EXECUTIVE || group === BOARD),
    groups,
    positions: positionsHeld(handbook, person.roles),
    committees: groups.flatMap((group) => committeeIn(group) ?? []),
    drafts: groups.length > 0 || person.advisor,
    advisor: person.advisor,
  }
}

/** The bodies that work on a draft: those it was given to, and the committees it was referred to. */
export const bodiesOn = ({ groups, referrals }: Pick<Draft, 'groups' | 'referrals'>): GroupRef[] => [...new Set([...groups, ...referrals.map(({ to }) => committeeRef(to))])]

/** Whoever started a draft works on it, with everyone on the bodies that do; and an officer on any. */
export const worksOn = ({ sub, officer, groups }: Standing, draft: Pick<Draft, 'author' | 'groups' | 'referrals'>): boolean =>
  officer || draft.author === sub || bodiesOn(draft).some((group) => groups.includes(group))

/** Everybody who holds a position or sits on something, of all who have signed in: a few, however many members there are. */
const assigned = (tenant: string) => and(eq(people.tenant, tenant), sql`${people.roles} <> '[]'::jsonb`)

export const everyoneAssigned = async (tenant: string): Promise<Person[]> => (await db()).select().from(people).where(assigned(tenant))

/** Who is on what, for working out whose approval counts. */
export const rosterOf = async (tenant: string, executor?: Executor): Promise<Roster> => {
  const database = executor ?? (await db())
  const { handbook, adHoc } = await structureOf(tenant, database)
  const everyone = await database.select().from(people).where(assigned(tenant))
  const seated = (reading?: { loosely: true }) => {
    const [officers, lead, board] = [new Set<string>(), new Set<string>(), new Set<string>()]
    const byCommittee = new Map<Id, Set<string>>()
    for (const person of everyone) {
      for (const group of bodiesOf(handbook, adHoc, person, reading)) {
        if (group === OFFICERS) officers.add(person.sub)
        if (group === EXECUTIVE || group === BOARD) lead.add(person.sub)
        if (group === BOARD) board.add(person.sub)
        const committee = committeeIn(group)
        if (committee) byCommittee.set(committee, (byCommittee.get(committee) ?? new Set()).add(person.sub))
      }
    }
    return { officers, lead, board, seats: byCommittee }
  }
  const [now, loosely] = [seated(), seated({ loosely: true })]
  // A board nobody sits on yet: the officers stand in, or nothing could be adopted to seat one. Not where somebody does by a name that is another's since: see `Roster`.
  const led = loosely.lead.size > 0
  const standingIn = ({ officers, lead, ...rest }: typeof now): Seated => ({ ...rest, lead: led ? lead : officers })
  return { ...standingIn(now), loosely: standingIn(loosely) }
}

/**
 * What to call people, by their `sub`. Someone who has not shared a name is
 * `unnamed`: their address was shared with this service, and not with
 * everyone who reads here.
 */
export const namesOf = async (tenant: string, subs: Iterable<string>, unnamed: string): Promise<Map<string, string>> => {
  const wanted = [...new Set(subs)]
  if (wanted.length === 0) return new Map()
  const found = await (await db())
    .select()
    .from(people)
    .where(and(eq(people.tenant, tenant), inArray(people.sub, wanted)))
  const names = new Map(found.map(({ sub, name }) => [sub, name ?? unnamed]))
  // An affiliate, for what its own site sent: nobody here did it.
  const organizations = wanted.filter((by) => affiliateBehind(by) !== undefined)
  if (organizations.length > 0) {
    const { affiliates } = (await inForce(tenant)).handbook
    for (const by of organizations) {
      const id = affiliateBehind(by)!
      if (Object.hasOwn(affiliates, id)) names.set(by, affiliates[id].name)
    }
  }
  return new Map(wanted.map((sub) => [sub, names.get(sub) ?? unnamed]))
}

export type AdHocGroup = typeof adHocGroups.$inferSelect

export const adHocGroupsOf = async (tenant: string): Promise<AdHocGroup[]> =>
  (await db()).select().from(adHocGroups).where(eq(adHocGroups.tenant, tenant)).orderBy(asc(adHocGroups.createdAt))

/** Named for what it is, and by no name a position or committee goes by already: the service that assigns people has only that to tell them apart. */
export const createAdHocGroup = async (
  tenant: string,
  by: string,
  { kind, name, purpose }: { kind: AdHocKind; name: string; purpose: string | null }
): Promise<AdHocGroup> =>
  (await db()).transaction(async (tx) => {
    const { handbook } = await structureOf(tenant, tx)
    const groups = await tx.select({ id: adHocGroups.id }).from(adHocGroups).where(eq(adHocGroups.tenant, tenant))
    const taken = [...groups.map(({ id }) => id), ...Object.keys(handbook.committees), ...Object.keys(handbook.positions), OFFICERS, BOARD, EXECUTIVE, MEMBERSHIP]
    const [made] = await tx
      .insert(adHocGroups)
      .values({ tenant, id: idFrom(name, taken, 'group'), kind, name, purpose, createdBy: by })
      .returning()
    return made
  })

export const endAdHocGroup = async (tenant: string, id: string): Promise<void> => {
  await (await db())
    .update(adHocGroups)
    .set({ endedAt: sql`now()` })
    .where(and(eq(adHocGroups.tenant, tenant), eq(adHocGroups.id, id), isNull(adHocGroups.endedAt)))
}
