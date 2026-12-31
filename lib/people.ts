import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { newerClaims, type ClaimsChange, type ClaimValue, type LastTold } from '@fairgarden/policy/signals'
import { db, type Executor, type Transaction } from './db.ts'
import type { Roster, Seated } from './handbook/approval.ts'
import type { Id } from './handbook/model.ts'
import { handbookAt, inForce, latestAdoption } from './documents.ts'
import { signatoriesOf } from './handbook/bindings.ts'
import { idFrom, type Handbook, type Position } from './handbook/model.ts'
import { bodiesOf, positionsHeld } from './handbook/positions.ts'
import { BOARD, committeeIn, committeeRef, EXECUTIVE, MEMBERSHIP, OFFICERS, type AdHocKind, type GroupRef } from './groups.ts'
import { forgetSome, holding, isOver, OUTLASTED, revoke } from './revocations.ts'
import { adHocGroups, people, type Draft, type KeptClaim } from './schema.ts'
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

/** The same, where another service of the site did it, as Meetings does what a meeting voted: see `amendments.ts`. */
const SERVICE = 'service:'
export const byService = (name: string) => `${SERVICE}${name}`
export const serviceBehind = (by: string): string | undefined => (by.startsWith(SERVICE) ? by.slice(SERVICE.length) : undefined)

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

/** What somebody is to the organization, as the id service has it from whichever service says. */
interface Membership {
  member: boolean
  advisor: boolean
  roles: string[]
}
const NOTHING: Membership = { member: false, advisor: false, roles: [] }

/** What somebody lets this service know: null of what they share no more, and nothing of what was not said. */
interface Told {
  name?: string | null
  email?: string | null
  membership?: Membership | null
}

/** What is known of somebody, in a transaction that has them to itself: and held, so that nobody takes it for old meanwhile. */
const personIn = async (tx: Transaction, tenant: string, sub: string): Promise<Person | undefined> =>
  (await tx.select().from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub))).for('update'))[0]

/** When this service was last told of a claim. An address is one thing here, with whether it is verified. */
const lastTold =
  (person: Person | undefined): LastTold =>
  (claim) => {
    const at = person?.told[(claim === 'email_verified' ? 'email' : claim) as KeptClaim]
    return at === undefined ? undefined : new Date(at)
  }

/** Write what somebody is told to be, and when that was, in a transaction that has them to itself. */
const keep = async (tx: Transaction, tenant: string, sub: string, person: Person | undefined, { name, email, membership }: Told, at: Date): Promise<void> => {
  const told = Object.fromEntries(Object.entries({ name, email, membership }).flatMap(([claim, is]) => (is === undefined ? [] : [[claim, at.getTime()]])))
  if (Object.keys(told).length === 0) return
  // Whoever has been in stays, beside what they did here. Of anybody else it is only for a session of theirs to go by.
  const stays = [person, membership].some((one) => one?.member || one?.advisor) || person?.forgetAt === null
  const set = {
    ...(name ? { name } : {}),
    ...(email === undefined ? {} : { email }),
    ...(membership === undefined ? {} : (membership ?? NOTHING)),
    told: { ...person?.told, ...told },
    forgetAt: stays ? null : OUTLASTED,
  }
  await tx
    .insert(people)
    .values({ tenant, sub, ...set })
    .onConflictDoUpdate({ target: [people.tenant, people.sub], set: { ...set, updatedAt: sql`now()` } })
  if (!stays) await forgetSome(tx, tenant)
}

/**
 * Take what somebody's sign-in tells: only what nothing as new is known of,
 * which is the test an event goes through as well, since either can be the
 * older. Undefined, and nothing is taken, where the session it would begin is
 * over already. Else whether this is for them: of somebody who is no member and
 * never was, nothing is kept.
 */
export const rememberSignIn = async (
  tenant: string,
  { sub, name, email, member, advisor = false, roles = [], ...session }: Pick<Session, 'sub' | 'sid' | 'at' | 'name' | 'email'> & { toldAt: number; member: boolean; advisor?: boolean; roles?: string[] }
): Promise<{ reads: boolean } | undefined> =>
  holding(tenant, sub, async (tx) => {
    const { rows } = await tx.execute<{ over: boolean }>(sql`select ${isOver(tenant, { sub, ...session })} as over`)
    if (rows[0].over) return undefined
    const person = await personIn(tx, tenant, sub)
    if (!person && !member && !advisor) return { reads: false }
    const at = new Date(session.toldAt)
    // Always told of, and as nothing where the id service says nothing: what lets somebody in is never what was known before.
    const told: Told = { name, email, membership: { member, advisor: advisor && !member, roles: member ? roles : [] } }
    const newer = newerClaims({ name: name ?? null, email: email ?? null, membership: null }, at, lastTold(person))
    await keep(tx, tenant, sub, person, Object.fromEntries(Object.entries(told).filter(([claim]) => claim in newer)), at)
    const now = 'membership' in newer ? { member, advisor } : person
    return { reads: now?.member === true || now?.advisor === true }
  })

/** What the id service says that somebody lets this service know now, as an event has it. */
export const changeClaims = async (tenant: string, { sub, at, newerThan }: ClaimsChange): Promise<void> =>
  holding(tenant, sub, async (tx) => {
    const person = await personIn(tx, tenant, sub)
    const { name, email, email_verified: verified, membership } = newerThan(lastTold(person))
    const text = (value: ClaimValue | undefined) => (typeof value === 'string' && value ? value : null)
    await keep(
      tx,
      tenant,
      sub,
      person,
      {
        ...(name === undefined ? {} : { name: text(name) }),
        // Only one it says is proven, as at a sign-in. That one is, and not which, is nothing to go by.
        ...(email === undefined && verified !== false ? {} : { email: verified === true ? text(email) : null }),
        // An event has no more of it than that they share it no more: what they are now, they are told as they sign in.
        ...(membership === null ? { membership } : {}),
      },
      at
    )
  })

/**
 * A session as things are now: whether it is over; whether this is for whoever
 * has it, as it is for a member and an advisor; and what to call them, which is
 * what the session has only where nobody was told of that since. In one read,
 * since every page asks.
 */
export const asOfNow = async (session: Session): Promise<{ over: boolean; reads: boolean } & Pick<Session, 'name' | 'email'>> => {
  const { tenant, sub, toldAt = 0 } = session
  const [{ over, person }] = await (await db())
    .select({ over: isOver(tenant, session), person: people })
    .from(sql`(select 1) as one`)
    .leftJoin(people, and(eq(people.tenant, tenant), eq(people.sub, sub)))
  const latest = (claim: 'name' | 'email') => (person && (session[claim] === undefined || (person.told[claim] ?? -1) >= toldAt) ? person[claim] : session[claim])
  return { over, reads: person?.member === true || person?.advisor === true, name: latest('name'), email: latest('email') }
}

/**
 * What they are to the organization has changed: they are nothing here until
 * they sign in again, and are told anew, be it in the second of the last time.
 */
export const endSessionsOf = async (tenant: string, sub: string): Promise<void> =>
  holding(tenant, sub, async (tx) => {
    await tx
      .update(people)
      .set({
        ...NOTHING,
        told: sql`${people.told} - 'membership'`,
        // They were let in, so they stay: see `forgetSome` for how one of them can have this.
        forgetAt: sql`case when ${people.member} or ${people.advisor} then null else ${people.forgetAt} end`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
    // The moment is from once nobody else has them: whoever came in while this waited is out as well.
    await revoke(tx, tenant, 'begun', sub, sql`clock_timestamp()`)
  })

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

export const everyoneAssigned = async (tenant: string, executor?: Executor): Promise<Person[]> => (executor ?? (await db())).select().from(people).where(assigned(tenant))

/** Whether somebody signs for the organization: they hold a position that does, or are an officer, where none does. With the position. */
export const signsFor = (handbook: Pick<Handbook, 'positions'>, { officer, positions }: Pick<Standing, 'officer' | 'positions'>): { position?: Position } | undefined => {
  const signatories = signatoriesOf(handbook)
  const position = signatories.find(({ id }) => positions.some((held) => held.id === id))
  return position ? { position } : signatories.length === 0 && officer ? {} : undefined
}

const isOfficer = (handbook: Handbook, person: Person) => bodiesOf(handbook, [], person).includes(OFFICERS)

/** Everybody who does, of those who have signed in here. */
export const whoSigns = async (tenant: string, handbook: Handbook, executor?: Executor): Promise<Person[]> =>
  (await everyoneAssigned(tenant, executor)).filter((person) => signsFor(handbook, { officer: isOfficer(handbook, person), positions: positionsHeld(handbook, person.roles) }) !== undefined)

/** Every officer there is, by what is in force, of those who have signed in here. */
export const officersOf = async (tenant: string, handbook: Handbook, executor?: Executor): Promise<Person[]> => (await everyoneAssigned(tenant, executor)).filter((person) => isOfficer(handbook, person))

/** Whether somebody may read what is here, for something to be sent to them. Not whoever left, or never was: something can be by the repository, or by an affiliate. */
export const isReader = async (tenant: string, sub: string): Promise<boolean> => {
  const [person] = await (await db()).select().from(people).where(and(eq(people.tenant, tenant), eq(people.sub, sub)))
  return person?.member === true || person?.advisor === true
}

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
  // Neither is anybody's account: a service goes by what it is called.
  for (const by of wanted) {
    const name = serviceBehind(by)
    if (name) names.set(by, name[0].toUpperCase() + name.slice(1))
  }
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
