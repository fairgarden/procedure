import { and, eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { beginningOf, dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import type { Handbook, StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { settingsIn } from '@fairgarden/procedure/lib/handbook/settings'
import { buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { meetingsOf } from './helpers/meetings'
import { justNow } from './helpers/signing-in'

/** Decisions about one thing, each from its own day: which waits, which is in force, and that none is lost on the way. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const { ask, minutes, there } = meetingsOf(TENANT)

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let people: typeof import('@fairgarden/procedure/lib/people')
let schema: typeof import('@fairgarden/procedure/lib/schema')
let database: Awaited<ReturnType<(typeof import('@fairgarden/procedure/lib/db'))['db']>>

const DAY = 86_400_000
const NOW = Date.now()
/** So many days from the one that the tests run on. */
const plus = (days: number) => dayOf({}, new Date(NOW + days * DAY))
const read = (day: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
/** On that day, whatever is done. */
const on = (day: string) => void vi.useFakeTimers({ now: new Date(`${day}T12:00:00Z`), toFake: ['Date'] })

const counted = { method: 'counted', adopted: true, present: 12, entitled: 20, inFavor: 9, against: 2, abstained: 1 }
let nth = 0
const decided = (value: number, more: object = {}) => ({
  uid: `turn-${(nth += 1)}`,
  revision: 1,
  body: 'membership',
  heldOn: plus(-5),
  noticedOn: plus(-20),
  motion: { title: `Quiet for ${value}`, text: `That it be quiet for ${value} hours each night.` },
  minutes,
  vote: counted,
  applies: { kind: 'setting', setting: 'quiet-hours/hours', value },
  ...more,
})
type Decided = ReturnType<typeof decided>
const tell = async (spec: object) => (await ask('decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })).body
const told = async (spec: object) => (await tell(spec)).status
const stands = async ({ uid }: Pick<Decided, 'uid'>) => (await ask(`decisions/${uid}`)).body.status
const adopt = async ({ uid }: Pick<Decided, 'uid'>) => drafts.adopt(TENANT, (await stands({ uid })).draft.name, 'ana')
const find = async (id: string) => (await drafts.findDraft(TENANT, id))!
const hours = async () => ((await drafts.inForce(TENANT)).handbook.policies['quiet-hours'] as StatementPolicy).terms![0].value
const underway = () => drafts.draftsOf(TENANT)
const quietFor = (value: number) => (handbook: Handbook) => {
  const policy = handbook.policies['quiet-hours'] as StatementPolicy
  policy.terms![0] = { id: 'hours', type: 'number', label: 'For how long', value, unit: 'hours' }
}
/** A draft that somebody wrote by hand. */
const written = async (title: string, change: (handbook: Handbook) => void) => {
  const { id } = await drafts.createDraft(TENANT, 'ana', { title })
  await drafts.editDraft(TENANT, id, 'ana', change)
  return id
}
const start = async (value: number) => {
  if ((await hours()) !== value) await drafts.promote(TENANT, await written('As it was', quietFor(value)), 'ana')
}
/** Bring a draft up to date, with its own words wherever something else came to the same, and send it. */
const goOnWith = async (id: string) => {
  const { conflicts } = await drafts.progressOf(await find(id))
  await drafts.catchUp(TENANT, id, 'ana', Object.fromEntries(conflicts.map(({ at }) => [at, 'mine' as const])))
  await drafts.sendForReview(TENANT, id, 'ana', 'As decided')
}

const ALREADY = 'The documents say this already.'
const until = (day: string) => `${ALREADY} It is looked at again on ${read(day)}.`
const after = (title: string) => `${ALREADY} “${title}” is on its way and changes the same thing, so this is looked at again once that is in force, or given up.`
const inForceFrom = (title: string, from: string, heldOn: string) => `In force about the same thing, from ${read(from)}, which is after this was to be: “${title}”, decided on ${read(heldOn)}. The chair can say which of the two counts.`
const since = (title: string, heldOn: string) => `Decided since about the same thing, on ${read(heldOn)}: “${title}”. The chair can say whether that took its place.`

beforeAll(async () => {
  there()
  drafts = await import('@fairgarden/procedure/lib/drafts')
  people = await import('@fairgarden/procedure/lib/people')
  schema = await import('@fairgarden/procedure/lib/schema')
  database = await (await import('@fairgarden/procedure/lib/db')).db()
  for (const [sub, roles] of Object.entries({ ana: ['officers'], tom: ['tool-committee'] })) {
    await people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
  }
  const first = await written('Our first documents', (handbook) => {
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Garden', purpose: 'To look after a garden' }))
    handbook.committees['tool-committee'] = { id: 'tool-committee', name: 'Tool Committee' }
    handbook.pnp.chapters.push({ id: 'tools', title: 'Tools', owner: 'tool-committee', procedures: [], policies: ['tool-hours'] })
    handbook.pnp.chapters.push({ id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: ['quiet-hours'] })
    handbook.policies['quiet-hours'] = { id: 'quiet-hours', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours} each night.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] }
    handbook.policies['tool-hours'] = { id: 'tool-hours', title: 'How long a tool is lent', topic: 'spaces', kind: 'statement', text: 'A tool is lent for {days}.', terms: [{ id: 'days', type: 'number', label: 'For how long', value: 7, unit: 'days' }] }
  })
  await drafts.promote(TENANT, first, 'ana')
}, 60_000)

beforeEach(async () => {
  await database.delete(schema.decisions).where(eq(schema.decisions.tenant, TENANT))
  for (const { id } of await underway()) await drafts.setState(TENANT, id, 'ana', 'closed')
  await start(8)
})
afterEach(() => void vi.useRealTimers())
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('what the documents say already, decided for a later day', () => {
  it('waits, and has its draft as soon as they say something else: a summer rule, and a winter rule', async () => {
    const [summer, winter] = [decided(12, { effectiveOn: plus(10) }), decided(8, { effectiveOn: plus(40) })]
    await told(summer)
    const waits = { state: 'waiting', missing: [until(plus(40))], effectiveOn: plus(40) }
    expect(await told(winter)).toMatchObject(waits)
    expect(await stands(winter)).not.toHaveProperty('draft')

    on(plus(10))
    await adopt(summer)
    expect(await hours()).toBe(12)
    const begun = await stands(winter)
    expect(begun).toMatchObject({ state: 'waiting', missing: [`It takes effect on ${read(plus(40))}.`], effectiveOn: plus(40), draft: { title: 'Quiet for 8', state: 'review' } })
    // As if it had been told then: with the vote, and held to what they decided.
    expect(await drafts.progressOf(await find(begun.draft.name))).toMatchObject({ vote: { heldOn: winter.heldOn, inFavor: 9 }, decisions: [{ uid: winter.uid, held: { is: true } }] })
    expect((await find(begun.draft.name)).author).toBe('service:meetings')

    on(plus(40))
    expect(await stands(winter)).toMatchObject({ state: 'ready', missing: [] })
    await adopt(winter)
    expect(await hours()).toBe(8)
    expect(await stands(summer)).toMatchObject({ state: 'in-force' })
    expect(await stands(winter)).toMatchObject({ state: 'in-force' })
    expect(await underway()).toEqual([])
  })

  it('is in force from its day where nothing else came, and stays that', async () => {
    const same = decided(8, { effectiveOn: plus(10) })
    expect(await told(same)).toMatchObject({ state: 'waiting', missing: [until(plus(10))] })
    on(plus(10))
    const inForce = { state: 'in-force', missing: [], since: beginningOf({}, plus(10)).toISOString() }
    expect(await stands(same)).toMatchObject(inForce)
    on(plus(20))
    // Whatever is decided and adopted after that is no reason to take it up again.
    const next = decided(12, { heldOn: plus(19) })
    await told(next)
    await adopt(next)
    expect(await stands(same)).toMatchObject(inForce)
    expect(await underway()).toEqual([])
    // Nor is telling it again, which is of what is in force.
    expect(await told({ ...same, revision: 2, minutes: `${minutes}/2` })).toMatchObject(inForce)
    expect(await tell({ ...same, revision: 3, applies: { ...same.applies, value: 9 } })).toMatchObject({ code: 422, reason: 'Finished' })
    // And with no day of its own, it is since it was told.
    vi.useRealTimers()
    const at = Date.now()
    expect(Date.parse((await told(decided(12))).since)).toBeGreaterThanOrEqual(at - 1000)
  })

  it('has its turn on its day, though something else is decided for a day after that', async () => {
    const [first, then] = [decided(8, { effectiveOn: plus(10) }), decided(12, { effectiveOn: plus(20) })]
    await told(first)
    await told(then)
    on(plus(10))
    expect(await stands(first)).toMatchObject({ state: 'in-force', missing: [] })
    on(plus(20))
    await adopt(then)
    expect(await hours()).toBe(12)
    expect(await stands(first)).toMatchObject({ state: 'in-force' })
    expect(await underway()).toEqual([])
  })

  it('waits for what comes before it, by name, though its day is here', async () => {
    const [first, then] = [decided(12), decided(8, { effectiveOn: plus(10) })]
    await told(first)
    await told(then)
    on(plus(10))
    expect(await stands(then)).toMatchObject({ state: 'waiting', missing: [after('Quiet for 12')] })
    // Given up, there is nothing left to wait for.
    await told({ ...first, revision: 2, vote: { ...counted, adopted: false } })
    expect(await stands(then)).toMatchObject({ state: 'in-force', missing: [] })
  })

  it('has its draft by whichever way they came to say something else', async () => {
    const winter = decided(8, { effectiveOn: plus(40) })
    await told(winter)
    // Put into force by hand, by somebody who wrote it.
    await drafts.promote(TENANT, await written('Longer', quietFor(12)), 'ana')
    expect(await stands(winter)).toMatchObject({ state: 'waiting', draft: { title: 'Quiet for 8', state: 'review' } })
    expect((await underway()).map(({ title }) => title)).toEqual(['Quiet for 8'])
    // Back to what it was by hand as well, there is nothing left in that draft until something else comes: it is kept for then.
    await drafts.promote(TENANT, await written('As it was', quietFor(8)), 'ana')
    const { draft, ...now } = await stands(winter)
    expect(now).toMatchObject({ state: 'waiting', missing: [until(plus(40))] })
    await drafts.catchUp(TENANT, draft.name, 'ana', {})
    expect((await find(draft.name)).state).toBe('review')
    await drafts.promote(TENANT, await written('Longer', quietFor(12)), 'ana')
    expect(await stands(winter)).toMatchObject({ state: 'waiting', draft: { name: draft.name } })
    expect(await underway()).toHaveLength(1)
  })

  it('is given up where somebody gives its draft up before its day', async () => {
    const [summer, again] = [decided(12), decided(12, { effectiveOn: plus(40) })]
    await told(summer)
    const { draft } = await told(again)
    await adopt(summer)
    expect(await stands(again)).toMatchObject({ state: 'waiting', missing: [until(plus(40))] })
    await drafts.setState(TENANT, draft.name, 'ana', 'closed')
    expect(await stands(again)).toMatchObject({ state: 'given-up', missing: ['The draft was given up.'] })
  })

  it('has one draft, whoever adopts and tells at the same moment', async () => {
    const [summer, winter] = [decided(12), decided(8, { effectiveOn: plus(40) })]
    const { draft } = await told(summer)
    await told(winter)
    const later = await written('Something besides', (handbook) => void ((handbook.policies['tool-hours'] as StatementPolicy).terms![0] = { id: 'days', type: 'number', label: 'For how long', value: 7 + nth, unit: 'days' }))
    await Promise.allSettled([drafts.adopt(TENANT, draft.name, 'ana'), tell({ ...winter, revision: 2 }), stands(winter), drafts.promote(TENANT, later, 'ana'), stands(winter)])
    expect(await told({ ...winter, revision: 3 })).toMatchObject({ state: 'waiting', draft: { title: 'Quiet for 8', state: 'review' } })
    expect((await underway()).map(({ title }) => title)).toEqual(['Quiet for 8'])
  })

  it('goes on as it is told again, put right, or approved, and never comes to less', async () => {
    const [summer, winter] = [decided(12), decided(8, { effectiveOn: plus(40) })]
    await told(summer)
    await told(winter)
    // What was adopted before anything waited for its turn began no draft: that is made up for, however it is asked about next.
    const LATER = { corrected: { heldOn: plus(0), minutes, vote: { method: 'consent', adopted: true, present: 12, entitled: 20 } } }
    const ways: (() => Promise<any>)[] = [
      () => told(winter),
      () => told({ ...winter, revision: 2 }),
      () => told({ ...winter, revision: 3, ...LATER }),
      async () => (await ask(`decisions/${winter.uid}/approval`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'DecisionApproval', spec: { revision: 1, heldOn: plus(0), minutes } })).body.status,
      () => stands(winter),
    ]
    await adopt(summer)
    const its = and(eq(schema.decisions.tenant, TENANT), eq(schema.decisions.uid, winter.uid))
    for (const way of ways) {
      for (const { id } of await underway()) await drafts.setState(TENANT, id, 'ana', 'closed')
      await database.update(schema.decisions).set({ draft: null, carried: 0 }).where(its)
      expect(await way()).toMatchObject({ state: 'waiting', effectiveOn: plus(40), draft: { title: 'Quiet for 8', state: 'review' } })
      expect(await underway()).toHaveLength(1)
    }
  })

  it('is for somebody to write, where the documents have nothing by that name any more', async () => {
    const winter = decided(8, { effectiveOn: plus(40) })
    await told(winter)
    await drafts.promote(TENANT, await written('In words', (handbook) => {
      const { terms: _terms, ...policy } = handbook.policies['quiet-hours'] as StatementPolicy
      handbook.policies['quiet-hours'] = { ...policy, text: 'It is quiet at night.' }
    }), 'ana')
    expect(await stands(winter)).toMatchObject({ state: 'to-write', effectiveOn: plus(40), draft: { title: 'Quiet for 8', state: 'open' } })
    await drafts.promote(TENANT, await written('As it was', (handbook) => {
      handbook.policies['quiet-hours'] = { ...(handbook.policies['quiet-hours'] as StatementPolicy), text: 'It is quiet for {hours} each night.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] }
    }), 'ana')
  })
})

describe('each in its turn', () => {
  /** What is in force on a day: the last of them whose own day that is, or was. */
  const byDays = (rules: readonly Decided[], today: string, before: number): number =>
    rules
      .filter(({ effectiveOn }: Decided & { effectiveOn?: string }) => effectiveOn! <= today)
      .toSorted((one: any, other: any) => (one.effectiveOn < other.effectiveOn ? -1 : 1))
      .at(-1)?.applies.value ?? before

  const days = [plus(10), plus(20), plus(30), plus(40)]
  const seasons = [[12, 8], [8, 12], [12, 8, 12], [12, 12, 8], [12, 10, 8], [8, 12, 8, 8]]

  /** Adopt all that can be, until nothing more can. */
  const adoptAll = async (rules: readonly Decided[]) => {
    for (let tries = 0; tries < 10; tries += 1) {
      const all = await Promise.all(rules.map(async (rule) => ({ rule, now: await stands(rule) })))
      const due = all.filter(({ rule, now }) => now.state !== 'in-force' && now.draft && ['review', 'open'].includes(now.draft.state) && !now.missing.some((what: string) => what.startsWith(ALREADY) || what.startsWith('It takes effect')) && (rule as any).effectiveOn <= dayOf({}, new Date()))
      if (due.length === 0) return
      const [{ rule, now }] = due
      if (now.state !== 'ready') await goOnWith(now.draft.name)
      await adopt(rule)
    }
    throw new Error('It never comes to an end.')
  }

  for (const values of seasons) {
    for (const [order, tellingOf] of [['as they come', (rules: Decided[]) => rules], ['the last first', (rules: Decided[]) => rules.toReversed()]] as const) {
      it(`is what the days say, whether each is adopted on its day or all on the last: ${values.join(', ')}, told ${order}`, async () => {
        for (const late of [false, true]) {
          vi.useRealTimers()
          await start(8)
          const rules = values.map((value, index) => decided(value, { effectiveOn: days[index] }))
          for (const rule of tellingOf([...rules])) await told(rule)
          for (const today of late ? [days[values.length - 1]] : days.slice(0, values.length)) {
            on(today)
            await adoptAll([...rules])
            expect(await hours()).toBe(byDays(rules, today, 8))
            // Those that had their day are in force, or were; and the others are still to come.
            for (const rule of rules) expect(await stands(rule)).toMatchObject({ state: (rule as any).effectiveOn <= today ? 'in-force' : 'waiting' })
          }
          // Nothing is left that anybody could put into force in place of the last.
          for (const draft of await underway()) expect(await drafts.nothingLeft(draft)).toMatchObject({ how: 'said' })
          await database.delete(schema.decisions).where(eq(schema.decisions.tenant, TENANT))
        }
      }, 60_000)
    }
  }

  it('is the same of a draft that somebody wrote', async () => {
    const id = await written('Summer', quietFor(12))
    await drafts.describeDraft(TENANT, id, 'ana', { title: 'Summer', summary: null, groups: [], effectiveOn: plus(10) })
    await drafts.sendForReview(TENANT, id, 'ana', 'Summer')
    const { amendingOf } = await import('@fairgarden/procedure/lib/amendments')
    const { version } = await amendingOf(await find(id))
    const [summer, winter, next] = [decided(12, { applies: { kind: 'draft', name: id, version } }), decided(8, { effectiveOn: plus(20) }), decided(12, { effectiveOn: plus(30) })]
    for (const rule of [next, winter, summer]) await told(rule)
    on(plus(10))
    await adopt(summer)
    expect(await stands(winter)).toMatchObject({ state: 'waiting', draft: { state: 'review' } })
    expect(await stands(next)).toMatchObject({ state: 'waiting', missing: [until(plus(30))] })
    on(plus(20))
    await adopt(winter)
    expect(await stands(next)).toMatchObject({ state: 'waiting', missing: expect.arrayContaining([`It takes effect on ${read(plus(30))}.`]) })
    on(plus(30))
    if ((await stands(next)).state !== 'ready') await drafts.runChecks(TENANT, (await stands(next)).draft.name)
    await adopt(next)
    expect(await hours()).toBe(12)
    expect(await underway()).toEqual([])
  })

  it('waits for what somebody is writing onto what is in force, though nobody has saved that yet', async () => {
    await start(10)
    const [last, before] = [decided(10, { effectiveOn: plus(5) }), decided(8, { heldOn: plus(-3) })]
    expect(await told(before)).toMatchObject({ state: 'ready' })
    expect(await told(last)).toMatchObject({ state: 'waiting', missing: [until(plus(5))] })
    // Something else is adopted, and then the one before it is told again, as another number.
    await drafts.promote(TENANT, await written('Tools for longer', (handbook) => {
      const policy = handbook.policies['tool-hours'] as StatementPolicy
      policy.terms![0] = { id: 'days', type: 'number', label: 'For how long', value: 9 + (nth % 5), unit: 'days' }
    }), 'ana')
    const again = { ...before, revision: 2, applies: { kind: 'setting', setting: 'quiet-hours/hours', value: 12 } }
    on(plus(5))
    await told(again)
    expect(await stands(last)).toMatchObject({ state: 'waiting', missing: [after('Quiet for 8')] })
    const { name } = (await stands(before)).draft
    await goOnWith(name)
    await drafts.adopt(TENANT, name, 'ana')
    expect(await hours()).toBe(12)
    const { draft } = await stands(last)
    expect(draft).toMatchObject({ title: 'Quiet for 10' })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect([await hours(), (await stands(last)).state]).toEqual([10, 'in-force'])
  })

  it('leaves somebody’s own draft open once it had its day, with nothing in it for anybody to put into force again', async () => {
    const id = await written('Summer', quietFor(12))
    await drafts.sendForReview(TENANT, id, 'ana', 'Summer')
    const { amendingOf } = await import('@fairgarden/procedure/lib/amendments')
    const own = decided(12, { applies: { kind: 'draft', name: id, version: (await amendingOf(await find(id))).version } })
    await told(own)
    await drafts.promote(TENANT, await written('The same', quietFor(12)), 'ana')
    expect(await stands(own)).toMatchObject({ state: 'in-force', since: expect.any(String) })
    const winter = decided(8, { heldOn: plus(-1) })
    await told(winter)
    await adopt(winter)
    expect(await stands(own)).toMatchObject({ state: 'in-force' })
    expect(await find(id)).toMatchObject({ state: 'open' })
    expect(await drafts.nothingLeft(await find(id))).toMatchObject({ how: 'said' })
  })
})

describe('what a later meeting decided about the same thing', () => {
  it('is said to whoever adopts the earlier, and ends nothing by itself', async () => {
    const [first, leave] = [decided(9, { effectiveOn: plus(20) }), decided(8, { heldOn: plus(-1), motion: { title: 'Leave quiet hours as they are', text: 'That it stay as it is.' } })]
    const { draft } = await told(first)
    expect(await told(leave)).toMatchObject({ state: 'waiting', missing: [after('Quiet for 9')] })
    const says = since('Leave quiet hours as they are', plus(-1))
    expect(await stands(first)).toMatchObject({ state: 'waiting', missing: [`It takes effect on ${read(plus(20))}.`, says] })
    on(plus(20))
    expect(await stands(first)).toMatchObject({ state: 'ready', missing: [says] })
    const { decidedSince } = await import('@fairgarden/procedure/lib/in-turn')
    expect(await decidedSince(await drafts.progressOf(await find(draft.name)))).toMatchObject([{ uid: leave.uid }])
    // Adopted all the same, the later one has its draft, for somebody to put into force or to give up: they are told of the first, which is from a later day.
    await adopt(first)
    expect(await stands(first)).toMatchObject({ state: 'in-force', missing: [] })
    expect(await stands(leave)).toMatchObject({ state: 'ready', missing: [inForceFrom('Quiet for 9', plus(20), first.heldOn)], draft: { title: 'Leave quiet hours as they are' } })
  })

  it('or an earlier one for a later day, where that is in force by the time that this is told', async () => {
    const first = decided(9, { effectiveOn: plus(20) })
    await told(first)
    on(plus(20))
    await adopt(first)
    const late = decided(12, { heldOn: plus(-1) })
    expect(await told(late)).toMatchObject({ state: 'ready', missing: [inForceFrom('Quiet for 9', plus(20), first.heldOn)], decidedSince: [{ uid: first.uid, heldOn: first.heldOn, effectiveOn: plus(20) }] })
    const { decidedSince } = await import('@fairgarden/procedure/lib/in-turn')
    expect(await decidedSince(await drafts.progressOf(await find((await stands(late)).draft.name)))).toMatchObject([{ uid: first.uid, by: 'day' }])
    // Not where it was in force before that was to be: then this one is simply the later.
    await told({ ...late, revision: 2, vote: { ...counted, adopted: false } })
    expect(await told(decided(12, { heldOn: plus(20) }))).toMatchObject({ state: 'ready', missing: [] })
  })

  it('is what is in force, while that is itself being put right', async () => {
    const [first, second] = [decided(9), decided(12, { heldOn: plus(-3) })]
    const { draft } = await told(first)
    await told(second)
    await adopt(second)
    const says = since('Quiet for 12', plus(-3))
    // Put right to something else, at a meeting where that did not get enough votes: until it does, it is as it was.
    await told({ ...second, revision: 2, applies: { kind: 'setting', setting: 'quiet-hours/hours', value: 11 }, corrected: { heldOn: plus(-1), minutes, vote: { method: 'consent', adopted: true, present: 2, entitled: 20 } } })
    await goOnWith(draft.name)
    expect(await hours()).toBe(12)
    expect(await stands(first)).toMatchObject({ state: 'ready', missing: [says] })
  })

  it('takes its place where the chair says so, and the first is told again as not adopted', async () => {
    const [first, leave] = [decided(9, { effectiveOn: plus(20) }), decided(8, { heldOn: plus(-1) })]
    await told(first)
    await told(leave)
    expect(await told({ ...first, revision: 2, vote: { ...counted, adopted: false } })).toMatchObject({ state: 'given-up' })
    expect(await stands(leave)).toMatchObject({ state: 'in-force', missing: [] })
    expect(await underway()).toEqual([])
  })

  it('is of the same thing, and of a later day than what the draft was decided on, voted on or sent', async () => {
    const { decidedSince } = await import('@fairgarden/procedure/lib/in-turn')
    const sinceOf = async (id: string) => (await decidedSince(await drafts.progressOf(await find(id)))).map(({ uid }) => uid)
    const first = decided(9, { effectiveOn: plus(20) })
    const { draft } = await told(first)
    const other = decided(14, { heldOn: plus(-1), applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 } })
    await told(other)
    await told(decided(8, { heldOn: plus(-9) }))
    expect(await sinceOf(draft.name)).toEqual([])
    // What another draft does to it, in somebody's own words.
    const id = await written('Ten', quietFor(10))
    await drafts.sendForReview(TENANT, id, 'ana', 'Ten')
    const { amendingOf } = await import('@fairgarden/procedure/lib/amendments')
    const own = decided(10, { heldOn: plus(-1), applies: { kind: 'draft', name: id, version: (await amendingOf(await find(id))).version } })
    await told(own)
    expect(await sinceOf(draft.name)).toEqual([own.uid])
    expect(await sinceOf(id)).toEqual([])
    // Nobody's decision, but in front of everybody before the other was made.
    const alone = await written('Eleven', quietFor(11))
    await drafts.sendForReview(TENANT, alone, 'ana', 'Eleven')
    expect(await sinceOf(alone)).toEqual([])
    on(plus(3))
    const last = decided(8, { heldOn: plus(2) })
    await told(last)
    expect(await sinceOf(alone)).toEqual([last.uid])
    // Given up, it is no reason to look twice.
    await told({ ...last, revision: 2, vote: { ...counted, adopted: false } })
    expect(await sinceOf(alone)).toEqual([])
  })
})

describe('what is put right before it is in force', () => {
  const quiet = (value: number) => ({ applies: { kind: 'setting', setting: 'quiet-hours/hours', value } })

  it('is written onto what is in force, and not onto what was when its draft was begun', async () => {
    const [earlier, later] = [decided(12, { heldOn: plus(-9), noticedOn: plus(-30) }), decided(10, { heldOn: plus(-6), noticedOn: plus(-30) })]
    await told(earlier)
    const { draft } = await told(later)
    await adopt(earlier)
    expect(await hours()).toBe(12)
    // To what the documents said as its draft was begun: they say something else by now, so there is something to do.
    expect(await told({ ...later, revision: 2, ...quiet(8) })).toMatchObject({ state: 'ready', missing: [], draft: { name: draft.name } })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect([await hours(), (await stands(later)).state, (await stands(earlier)).replaced.title]).toEqual([8, 'in-force', 'Quiet for 10'])
  })

  it('says of each telling what the documents say by then, and what took its place', async () => {
    const [first, second] = [decided(9), decided(12, { heldOn: plus(-2) })]
    await told(first)
    await adopt(first)
    expect(await stands(first)).toMatchObject({ state: 'in-force', missing: [] })
    expect(await stands(first)).not.toHaveProperty('replaced')
    await told(second)
    await adopt(second)
    expect(await stands(first)).toMatchObject({ state: 'in-force', replaced: { since: expect.any(String), title: 'Quiet for 12' } })
    expect(await stands(second)).not.toHaveProperty('replaced')
  })

  it('is put right as in force where the documents came to say it by another way, as it is said to be', async () => {
    const first = decided(12, { effectiveOn: plus(10) })
    await told(first)
    await told(decided(12))
    await adopt({ uid: `turn-${nth}` })
    on(plus(10))
    expect(await stands(first)).toMatchObject({ state: 'in-force', draft: { state: 'review' } })
    const putRight = (value: number, more: object = {}) => ({ ...first, revision: 2, applies: { ...first.applies, value }, corrected: { heldOn: plus(9), minutes, vote: { ...counted, ...more } } })

    // They did not agree to put it right, so it stays: that it is not in force would be news to whoever asked.
    expect(await told(putRight(14, { adopted: false, inFavor: 2, against: 9 }))).toMatchObject({ state: 'in-force', corrections: [{ revision: 2, state: 'given-up' }] })
    expect(await hours()).toBe(12)
    // And where they do, it is in force as it was until that is adopted.
    expect(await told({ ...putRight(14), revision: 3 })).toMatchObject({ state: 'in-force', corrections: [{ revision: 3, state: 'ready' }] })
    const { corrections } = await stands(first)
    await drafts.adopt(TENANT, corrections[0].draft.name, 'ana')
    expect(await hours()).toBe(14)
    expect(await stands(first)).toMatchObject({ state: 'in-force', corrections: [{ state: 'in-force' }] })
    expect(await underway()).toEqual([])
  })

  it('or in somebody’s own draft, which stays theirs', async () => {
    const id = await written('Summer', quietFor(12))
    await drafts.sendForReview(TENANT, id, 'ana', 'Summer')
    const { amendingOf } = await import('@fairgarden/procedure/lib/amendments')
    const own = decided(12, { applies: { kind: 'draft', name: id, version: (await amendingOf(await find(id))).version } })
    await told(own)
    await drafts.promote(TENANT, await written('The same', quietFor(12)), 'ana')
    expect(await stands(own)).toMatchObject({ state: 'in-force' })
    const corrected = { heldOn: plus(-1), minutes, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } }
    expect(await told({ ...own, revision: 2, corrected })).toMatchObject({ state: 'in-force', corrections: [{ revision: 2, state: 'given-up' }] })
    // Nor is it taken back by the meeting that decided it.
    expect(await tell({ ...own, revision: 3, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })).toMatchObject({ reason: 'Finished' })
    expect([await hours(), (await stands(own)).state, (await find(id)).state]).toEqual([12, 'in-force', 'open'])
  })

  it('never waits without a word of what for', async () => {
    const one = decided(9)
    const { draft } = await told(one)
    // Its draft is taken out of review, or somebody writes something else in it.
    await drafts.setState(TENANT, draft.name, 'ana', 'open')
    for (const value of [undefined, 11]) {
      if (value) await drafts.editDraft(TENANT, draft.name, 'ana', quietFor(value))
      const { state, missing } = await stands(one)
      expect({ state, says: missing.length > 0 }).toEqual({ state: 'waiting', says: true })
    }
  })
})

describe('the meeting that decided it', () => {
  const at = (id: string, startedAt: string) => ({ meeting: { id, startedAt } })
  const morning = at('morning', `${plus(-1)}T14:00:00.000Z`)
  const evening = at('evening', `${plus(-1)}T22:00:00.000Z`)

  it('is the later of two on one day by when it started, whatever their minutes are called', async () => {
    for (const [first, second] of [['b', 'a'], ['a', 'b']]) {
      await database.delete(schema.decisions).where(eq(schema.decisions.tenant, TENANT))
      for (const { id } of await underway()) await drafts.setState(TENANT, id, 'ana', 'closed')
      await start(8)
      const [early, late] = [decided(9, { heldOn: plus(-1), minutes: minutes.replace('kwfqzvrt', first), ...morning }), decided(12, { heldOn: plus(-1), minutes: minutes.replace('kwfqzvrt', second), ...evening })]
      // Told in either order, it is the evening's that came since.
      await told(late)
      await told(early)
      expect((await stands(early)).missing, `${first}${second}`).toEqual([since('Quiet for 12', plus(-1))])
      expect((await stands(late)).missing, `${first}${second}`).toEqual([])
    }
  })

  it('is the same one, moved to another day and with its minutes somewhere else', async () => {
    const one = decided(9, { heldOn: plus(-3), ...at('moved', `${plus(-3)}T22:00:00.000Z`) })
    const { draft } = await told(one)
    expect((await drafts.progressOf(await find(draft.name))).vote).toMatchObject({ heldOn: plus(-3), was: null })
    const moved = { ...one, revision: 2, heldOn: plus(-1), minutes: `${minutes}-again`, ...at('moved', `${plus(-1)}T22:00:00.000Z`) }
    await told(moved)
    // One vote of one meeting, and not a second beside it.
    expect((await drafts.progressOf(await find(draft.name))).vote).toMatchObject({ heldOn: plus(-1), minutes: moved.minutes, was: null })
  })

  it('has to be said', async () => {
    const { code, body } = await tell({ ...decided(9), meeting: undefined }).then((answer) => ({ code: answer.code, body: answer }))
    expect({ code, reason: body.reason }).toEqual({ code: 422, reason: 'Invalid' })
  })
})

describe('the members’ vote on what is from a later day', () => {
  const moved = async (day: string | null) => {
    const rule = decided(9, { effectiveOn: plus(10) })
    const { draft } = await told(rule)
    await drafts.setState(TENANT, draft.name, 'ana', 'open')
    await drafts.describeDraft(TENANT, draft.name, 'ana', { title: 'Quiet for 9', summary: null, groups: [], effectiveOn: day })
    await drafts.sendForReview(TENANT, draft.name, 'ana', 'Another day')
    await (await import('@fairgarden/procedure/lib/meeting-decisions')).tellVotesOn(TENANT, draft.name)
    expect((await drafts.progressOf(await find(draft.name))).vote).toBeUndefined()
    return { rule, id: draft.name as string }
  }

  it('is written down once that day has come, though somebody took it out of the draft: as it is asked about', async () => {
    const { rule } = await moved(null)
    on(plus(10))
    expect(await stands(rule)).toMatchObject({ state: 'ready', missing: [] })
  })

  it('or as somebody puts it into force, though they had moved it', async () => {
    const { rule, id } = await moved(plus(15))
    on(plus(15))
    await drafts.adopt(TENANT, id, 'ana')
    expect(await stands(rule)).toMatchObject({ state: 'in-force' })
    expect(await hours()).toBe(9)
  })
})

describe('minutes that put right only the day', () => {
  const by = (present: number, heldOn = plus(0)) => ({ corrected: { heldOn, minutes, vote: { method: 'consent', adopted: true, present, entitled: 20 } } })
  const behind = async (id: string) => (await (await import('@fairgarden/procedure/lib/minutes')).minutesBehind(TENANT, [id])).get(id)

  it('take as many there as any others do, and wait where there were fewer', async () => {
    const rule = decided(9)
    const { draft } = await told(rule)
    await adopt(rule)
    const FEW = 'Nobody objected, and 1 of 20 was there. That is not as much as the change itself took.'
    const right = { ...rule, revision: 2, effectiveOn: plus(30), ...by(1) }
    expect(await told(right)).toMatchObject({ state: 'in-force', missing: expect.arrayContaining([FEW]), corrections: [{ revision: 2, state: 'waiting', effectiveOn: plus(30) }] })
    expect(await stands(rule)).not.toHaveProperty('effectiveOn')
    // Until then nothing that is read of it says so.
    expect(await behind(draft.name)).not.toHaveProperty('day')
    // Put right again, with as many as were there after all.
    expect(await told({ ...right, revision: 3, ...by(12) })).toMatchObject({ state: 'in-force', missing: [], effectiveOn: plus(30), corrections: [{ revision: 3, state: 'in-force', effectiveOn: plus(30) }] })
    expect(await behind(draft.name)).toMatchObject({ day: { on: plus(30), heldOn: plus(0) } })
    expect(await told({ ...right, revision: 4, effectiveOn: plus(40), ...by(12) })).toMatchObject({ effectiveOn: plus(40) })
  })

  it('wait for the meeting that they were approved at, where that is still to come', async () => {
    const rule = decided(9)
    const { draft } = await told(rule)
    await adopt(rule)
    const right = { ...rule, revision: 2, effectiveOn: plus(30), ...by(12, plus(4)) }
    expect(await told(right)).toMatchObject({ state: 'in-force', missing: ['The day the correction was voted on is still to come.'], corrections: [{ state: 'waiting' }] })
    on(plus(4))
    expect(await behind(draft.name)).toMatchObject({ day: { on: plus(30) } })
    expect(await stands(rule)).toMatchObject({ state: 'in-force', missing: [], corrections: [{ state: 'in-force' }] })
  })
})

describe('a draft whose day has come', () => {
  const byToday = async () => (await drafts.draftsOf(TENANT, undefined, { today: dayOf({}, new Date()) })).map(({ title }) => title)

  it('is before all others in the list of drafts, the one that was to be first of all', async () => {
    await told(decided(9, { effectiveOn: plus(20) }))
    await told(decided(10, { effectiveOn: plus(10) }))
    await told(decided(11, { effectiveOn: plus(60) }))
    // Not in front of anybody: nobody can adopt it.
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Somebody’s own', effectiveOn: plus(5) })
    const last = [...(await byToday())]
    expect(last).toEqual((await underway()).map(({ title }) => title))

    on(plus(10))
    expect((await byToday()).slice(0, 1)).toEqual(['Quiet for 10'])
    on(plus(25))
    expect((await byToday()).slice(0, 2)).toEqual(['Quiet for 10', 'Quiet for 9'])
    // And the rest as they were, on whichever page.
    expect((await byToday()).slice(2)).toEqual(last.filter((title) => !['Quiet for 9', 'Quiet for 10'].includes(title)))
    const [first, second] = [await drafts.draftsOf(TENANT, undefined, { today: plus(25), limit: 1 }), await drafts.draftsOf(TENANT, undefined, { today: plus(25), limit: 1, offset: 1 })]
    expect([...first, ...second].map(({ title }) => title)).toEqual(['Quiet for 10', 'Quiet for 9'])
    expect(drafts.dayCame(await find(id), {})).toBeUndefined()
  })

  it('says whether that is today, by the organization’s own calendar, or was before', async () => {
    const { draft } = await told(decided(9, { effectiveOn: plus(10) }))
    const row = await find(draft.name)
    expect(drafts.dayCame(row, {}, new Date(`${plus(9)}T23:00:00Z`))).toBeUndefined()
    expect(drafts.dayCame(row, { timeZone: 'Pacific/Auckland' }, new Date(`${plus(9)}T23:00:00Z`))).toEqual({ on: plus(10), today: true })
    expect(drafts.dayCame(row, {}, new Date(`${plus(11)}T01:00:00Z`))).toEqual({ on: plus(10), today: false })
  })
})

describe('what is told of one that is in force', () => {
  const POLICY = 'who-approves-spending'
  const spending = (question: string, value: number, title: string, more: object = {}) => decided(value, { motion: { title, text: `That it be ${value}.` }, applies: { kind: 'setting', setting: `${POLICY}/${question}`, value }, ...more })
  const promoted = async (title: string, change: (handbook: Handbook) => void) => drafts.promote(TENANT, await written(title, change), 'ana')
  const settings = async () => settingsIn((await drafts.inForce(TENANT)).handbook).filter(({ policy }) => policy === POLICY)
  const setting = async (id: string) => (await settings()).find((one) => one.id === id)?.value
  const holds = async (one: Pick<Decided, 'uid'>) => {
    const status = await stands(one)
    expect(status).toMatchObject({ state: 'in-force', missing: [] })
    return status.replaced
  }
  /** A draft that somebody wrote, as a meeting adopted it, in force. */
  const adoptedAs = async (title: string, change: (handbook: Handbook) => void) => {
    const id = await written(title, change)
    await drafts.sendForReview(TENANT, id, 'ana', title)
    const { amendingOf } = await import('@fairgarden/procedure/lib/amendments')
    const own = decided(0, { motion: { title, text: `That it be so: ${title}.` }, applies: { kind: 'draft', name: id, version: (await amendingOf(await find(id))).version } })
    await told(own)
    await drafts.adopt(TENANT, id, 'ana')
    return own
  }
  const pump = (text: string, more: object = {}) => (handbook: Handbook) => {
    handbook.policies.pump = { id: 'pump', title: 'The pump', topic: 'spaces', kind: 'statement', text, ...more }
    const house = handbook.pnp.chapters.find(({ id }) => id === 'house')!
    if (!house.policies.includes('pump')) house.policies.push('pump')
  }

  beforeEach(async () => {
    await promoted('Money', (handbook) => {
      delete handbook.policies[POLICY]
      for (const { policies } of handbook.pnp.chapters) if (policies.includes(POLICY)) policies.splice(policies.indexOf(POLICY), 1)
      const { questions, ...starter } = STARTERS.find(({ id }) => id === 'spending-money')!
      buildStarter(handbook, { questions, ...starter }, answering(questions!))
      pump('It runs from 8.\n\nThe key hangs in the shed.')(handbook)
    }).catch((error: { code?: string }) => {
      // As it was already.
      if (error.code !== 'nothing_changed') throw error
    })
  })

  it('is so of two values of one policy that were decided at one meeting', async () => {
    const [treasurer, committee] = [spending('small', 300, 'The treasurer up to 300'), spending('planned', 1500, 'The committee up to 1500')]
    await told(treasurer)
    await told(committee)
    await adopt(treasurer)
    await drafts.runChecks(TENANT, (await stands(committee)).draft.name)
    await adopt(committee)
    expect([await holds(treasurer), await holds(committee)]).toEqual([undefined, undefined])
    // Its questions are open still, with the answers of both.
    expect([await setting(`${POLICY}/small`), await setting(`${POLICY}/planned`)]).toEqual([300, 1500])
    // And told of what they say by now, there is nothing to do.
    expect(await told(spending('small', 300, 'Again'))).toMatchObject({ state: 'in-force' })
  })

  it('is so of a value beside another of the same policy that was decided twice, whichever of those somebody chooses', async () => {
    for (const side of ['mine', 'theirs'] as const) {
      const [treasurer, committee, more] = [spending('small', 300, 'The treasurer up to 300'), spending('planned', 1500, 'The committee up to 1500'), spending('small', 400, 'The treasurer up to 400', { heldOn: plus(-3) })]
      for (const one of [treasurer, committee, more]) await told(one)
      await adopt(treasurer)
      await drafts.runChecks(TENANT, (await stands(committee)).draft.name)
      await adopt(committee)
      const { draft } = await stands(more)
      const { conflicts } = await drafts.progressOf(await find(draft.name))
      expect(conflicts).not.toEqual([])
      await drafts.catchUp(TENANT, draft.name, 'ana', Object.fromEntries(conflicts.map(({ at }) => [at, side])))
      if (side === 'mine') {
        await drafts.sendForReview(TENANT, draft.name, 'ana', 'As decided')
        expect(await stands(more)).toMatchObject({ state: 'ready', missing: [] })
        await adopt(more)
        expect((await holds(treasurer)).title).toBe('The treasurer up to 400')
      }
      expect([await setting(`${POLICY}/small`), await setting(`${POLICY}/planned`)]).toEqual([side === 'mine' ? 400 : 300, 1500])
      expect(await holds(committee)).toBeUndefined()
      await database.delete(schema.decisions).where(eq(schema.decisions.tenant, TENANT))
      await promoted('As it was', (handbook) => {
        const { questions, ...starter } = STARTERS.find(({ id }) => id === 'spending-money')!
        buildStarter(handbook, { questions, ...starter }, answering(questions!))
      })
    }
  })

  it('is so of a value whatever else is written in its policy, by whatever name that goes then', async () => {
    const treasurer = spending('small', 300, 'The treasurer up to 300')
    await told(treasurer)
    await adopt(treasurer)
    await promoted('Another title', (handbook) => void (handbook.policies[POLICY].title = 'Who approves what we spend'))
    await promoted('A note', (handbook) => void (handbook.policies[POLICY].notes = 'Ask before you buy.'))
    expect(await setting(`${POLICY}/small`)).toBeUndefined()
    expect(await holds(treasurer)).toBeUndefined()
    const { condition } = (((await drafts.inForce(TENANT)).handbook.policies[POLICY] as any).cases as any[])[0]
    expect(condition.tests[0].to).toEqual({ number: 300 })
    const { id: name } = (await settings()).find(({ value }) => value === 300)!
    const more = decided(400, { motion: { title: 'The treasurer up to 400', text: 'That it be 400.' }, applies: { kind: 'setting', setting: name, value: 400 } })
    await told(more)
    await adopt(more)
    expect(await holds(treasurer)).toEqual({ since: expect.any(String), title: 'The treasurer up to 400' })
    expect(await holds(more)).toBeUndefined()
  })

  it('is so of a value that the documents said already, and whose policy goes by another name once its day comes', async () => {
    const already = spending('small', (await setting(`${POLICY}/small`)) as number, 'The treasurer as it is', { effectiveOn: plus(10) })
    expect(await told(already)).toMatchObject({ state: 'waiting' })
    await promoted('Another title', (handbook) => void (handbook.policies[POLICY].title = 'Who approves what we spend'))
    expect(await setting(`${POLICY}/small`)).toBeUndefined()
    on(plus(11))
    expect(await holds(already)).toBeUndefined()
    // The minutes put it right by the name that it had then.
    const right = { ...already, revision: 2, applies: { kind: 'setting', setting: `${POLICY}/small`, value: 400 }, corrected: { heldOn: plus(5), minutes, vote: counted } }
    const { corrections } = await told(right)
    expect(corrections).toMatchObject([{ state: 'ready', missing: [] }])
    await drafts.adopt(TENANT, corrections[0].draft.name, 'ana')
    expect(await holds(already)).toBeUndefined()
    expect((await settings()).map(({ value }) => value)).toEqual([400, 1000])
  })

  it('is so of each thing that a draft changed, and not of the policy it is in', async () => {
    const own = await adoptedAs('From 9, and the key with Ana', pump('It runs from 9.\n\nThe key is with Ana.'))
    await promoted('A period, a note and a paragraph', pump('It runs from 9\n\nThe key is with Ana.\n\nWhoever comes last turns it off.', { notes: 'Ask in the shed.' }))
    expect(await holds(own)).toBeUndefined()
    // One of the two paragraphs says something else: that much of it was replaced, and the other is in force.
    await promoted('The key with Ben', pump('It runs from 9.\n\nThe key is with Ben.'))
    const { since, ...partly } = await holds(own)
    expect(partly).toEqual({ title: 'The key with Ben', partly: true })
    await promoted('Another note', pump('It runs from 9.\n\nThe key is with Ben.', { notes: 'See the board.' }))
    expect(await holds(own)).toEqual({ since, title: 'The key with Ben', partly: true })
    await promoted('From 10', pump('It runs from 10.\n\nThe key is with Ben.'))
    expect(await holds(own)).toEqual({ since: expect.any(String), title: 'From 10' })
    await promoted('As it was decided', pump('It runs from 9.\n\nThe key is with Ana.'))
    expect(await holds(own)).toBeUndefined()
  })

  it('is so of one whose draft says something else by now, and it says that', async () => {
    const one = decided(10)
    const { draft } = await told(one)
    await promoted('Ten by another way', quietFor(10))
    expect(await stands(one)).toMatchObject({ state: 'in-force' })
    // Its draft is changed by hand to something else, and has not caught up yet.
    await drafts.editDraft(TENANT, draft.name, 'ana', quietFor(21))
    await drafts.saveVersion(TENANT, draft.name, 'ana', { message: 'Longer' })
    const { missing, ...status } = await stands(one)
    expect(status).toMatchObject({ state: 'waiting', differs: [{ title: 'Quiet hours' }] })
    expect(missing[0]).toBe('The draft says something else than what was decided.')
  })

  it('is so where what was to put it right was given up, which whoever adopts an earlier one is told', async () => {
    const [first, second] = [decided(9), decided(12, { heldOn: plus(-3) })]
    const { draft } = await told(first)
    await told(second)
    await adopt(second)
    const { corrections } = await told({ ...second, revision: 2, applies: { kind: 'setting', setting: 'quiet-hours/hours', value: 11 }, corrected: { heldOn: plus(-1), minutes, vote: counted } })
    await drafts.setState(TENANT, corrections[0].draft.name, 'ana', 'closed')
    expect(await stands(second)).toMatchObject({ state: 'in-force', corrections: [{ state: 'given-up' }] })
    await goOnWith(draft.name)
    expect(await stands(first)).toMatchObject({ state: 'ready', missing: [since('Quiet for 12', plus(-3))], decidedSince: [{ uid: second.uid }] })
  })
})
