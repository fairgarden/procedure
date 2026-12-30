import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook, StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { isTold, votesIn, type RecordedVote } from '@fairgarden/procedure/lib/votes'
import { useDatabase } from '@fairgarden/procedure/test/helpers/database'
import { justNow } from '@fairgarden/procedure/test/helpers/signing-in'
import { dice } from '@fairgarden/procedure/test/helpers/years'

/**
 * Votes on one draft, made up at random: at meetings that the app they were
 * held in tells of, in any order, twice and late, put right and taken back,
 * two of them on one day; and at others that an officer writes down by hand.
 * After every step it is held to what it should come to, and to who may adopt
 * it by then. `VOTES` says of how many drafts, and `SEED` which is the first.
 */

// What a policy compiles to is tried elsewhere, and takes a second each time.
vi.mock('@fairgarden/procedure/lib/handbook/checks', () => ({
  check: async () => ({ report: { problems: [], examples: [], compiler: null, conflicts: [], bundle: null, revision: null, holds: true, passed: true } }),
}))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const SERVICE = 'service:meetings'
const DRAFTS = Number(process.env.VOTES ?? 60)
const SEED = Number(process.env.SEED ?? 1)

let drafts: typeof import('@fairgarden/procedure/lib/drafts')

const DAYS = ['2026-03-02', '2026-03-09', '2026-03-16'] as const
/** Enough for it, or too few. */
const COUNTS = { passes: { inFavor: 9, against: 2, abstained: 1, entitled: 20 }, fails: { inFavor: 2, against: 9, abstained: 1, entitled: 20 } }
type Went = keyof typeof COUNTS

interface Told {
  meeting: { id: string; startedAt: string }
  heldOn: string
  revision: number
  /** Undefined where there was no vote after all. */
  went?: Went
}
interface ByHand {
  heldOn: string
  went: Went
  /** What was told by the time that somebody said that this one came after it. */
  after: Map<string, number>
}

/** What has been told and written down so far, as plainly as that can be kept. */
class Known {
  readonly told = new Map<string, Told>()
  /** The one that was written down last is the first. */
  hand: ByHand[] = []

  hears(told: Told): void {
    if ((this.told.get(told.meeting.id)?.revision ?? 0) < told.revision) this.told.set(told.meeting.id, told)
  }
  /** The votes that were told and that there were, the last one first: by when each meeting began. */
  held(): Told[] {
    return [...this.told.values()].filter(({ went }) => went).toSorted((one, other) => (one.meeting.startedAt < other.meeting.startedAt ? 1 : -1))
  }
  isAfter({ heldOn, after }: ByHand, told: Told): boolean {
    return heldOn > told.heldOn || (heldOn === told.heldOn && (after.get(told.meeting.id) ?? 0) >= told.revision)
  }
  /** What was written down of the day of the last that was told, with nobody having said which came after the other. */
  unsettled(): ByHand | undefined {
    const [last] = this.held()
    const isLast = last && !this.hand.some((one) => this.isAfter(one, last))
    return isLast ? this.hand.find(({ heldOn }) => heldOn === last.heldOn) : undefined
  }
  /** How the vote that counts went: undefined where there is none, or nobody can say which it is. */
  counts(): Went | undefined {
    if (this.unsettled()) return undefined
    return (this.lastByHand() ?? this.held()[0])?.went
  }
  /** The one written down by hand that comes after all that were told: of one day, the one that was written down last. */
  lastByHand(): ByHand | undefined {
    const [last] = this.held()
    return this.hand.filter((one) => !last || this.isAfter(one, last)).toSorted((one, other) => (one.heldOn < other.heldOn ? 1 : one.heldOn > other.heldOn ? -1 : 0))[0]
  }
  /** Of those of that day, that this one comes after all of them. */
  allOf(heldOn: string): Map<string, number> {
    return new Map(this.held().flatMap((one) => (one.heldOn === heldOn ? [[one.meeting.id, one.revision] as const] : [])))
  }
}

/** Some meetings, each told of a few times, in an order of its own. */
const tellingsBy = (roll: () => number): Told[] => {
  const pick = <One>(some: readonly One[]): One => some[Math.floor(roll() * some.length)]
  const all: Told[] = []
  for (let nth = 0; nth < 1 + Math.floor(roll() * 3); nth += 1) {
    const heldOn = pick(DAYS)
    const meeting = { id: `m${Math.floor(roll() * 1e6).toString(36)}${nth}`, startedAt: `${heldOn}T${String(9 + Math.floor(roll() * 12)).padStart(2, '0')}:0${nth}:00.000Z` }
    for (let revision = 1; revision <= 1 + Math.floor(roll() * 3); revision += 1) {
      const told: Told = { meeting, heldOn, revision, ...(roll() < 0.75 ? { went: roll() < 0.6 ? 'passes' : 'fails' } : {}) }
      all.push(told, ...(roll() < 0.3 ? [told] : []))
    }
  }
  return all.map((told) => ({ told, at: roll() })).toSorted((one, other) => one.at - other.at).map(({ told }) => told)
}

const find = async (id: string) => (await drafts.findDraft(TENANT, id))!
const quietFor = (value: number) => (handbook: Handbook) => void ((handbook.policies['quiet-hours'] as StatementPolicy).terms![0] = { id: 'hours', type: 'number', label: 'For how long', value, unit: 'hours' })
const wentOf = ({ inFavor }: RecordedVote): Went => (inFavor === COUNTS.passes.inFavor ? 'passes' : 'fails')

beforeAll(async () => {
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', 'https://meetings.{tenant}/meetings')
  drafts = await import('@fairgarden/procedure/lib/drafts')
  const people = await import('@fairgarden/procedure/lib/people')
  const { emptyHandbook } = await import('@fairgarden/procedure/lib/handbook/model')
  await people.rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'ana', member: true, roles: ['officers'] })
  const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Our first documents' })
  await drafts.editDraft(TENANT, id, 'ana', (handbook) => {
    Object.assign(handbook, emptyHandbook('Elm Street Garden'))
    handbook.pnp.chapters.push({ id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: ['quiet-hours'] })
    handbook.policies['quiet-hours'] = { id: 'quiet-hours', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours}.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] }
  })
  await drafts.promote(TENANT, id, 'ana')
}, 60_000)
afterAll(() => vi.unstubAllEnvs())

/** Play one draft, and say what went wrong with what had happened by then. */
const play = async (seed: number): Promise<void> => {
  const roll = dice(seed)
  const known = new Known()
  const happened: string[] = []
  const { id } = await drafts.createDraft(TENANT, 'ana', { title: `Quiet for longer ${seed}` })
  await drafts.editDraft(TENANT, id, 'ana', quietFor(9 + (seed % 9)))
  await drafts.sendForReview(TENANT, id, 'ana', 'Quiet for longer')
  const seen = (await find(id)).head!

  const looks = async () => {
    const { vote, needs, ready } = await drafts.progressOf(await find(id))
    const all = vote ? votesIn(vote) : []
    const [need] = needs
    const wrote = known.counts()
    const says = `seed ${seed}, after ${happened.join('; ')}`
    // What was told is there once for each meeting, as it was told last, in the order that they were held.
    expect(all.filter(isTold).map((one) => ({ id: one.meeting!.id, revision: one.revision, went: wentOf(one) })), says).toEqual(known.held().map(({ meeting, revision, went }) => ({ id: meeting.id, revision, went })))
    // Nothing that somebody wrote down is gone for something that was told.
    expect(all.filter((one) => !isTold(one)).map((one) => `${one.heldOn} ${wentOf(one)}`).toSorted(), says).toEqual(known.hand.map(({ heldOn, went }) => `${heldOn} ${went}`).toSorted())
    expect({ ready, unsettled: need.kind === 'members' && need.unsettled }, says).toEqual({ ready: wrote === 'passes', unsettled: known.unsettled() !== undefined })
    if (!ready) await expect(drafts.adopt(TENANT, id, 'ana'), says).rejects.toMatchObject({ code: expect.stringMatching(/^(needs_not_met|vote_taken_back)$/) })
  }

  /** What an officer does by hand. */
  const officer = async () => {
    const waits = known.unsettled()
    if (waits && roll() < 0.6) {
      const [last] = known.held()
      const counts = roll() < 0.5 ? 'told' : 'by-hand'
      happened.push(`said that the one ${counts} counts`)
      await drafts.settleVotes(TENANT, id, 'ana', { seen, beside: { meeting: last.meeting.id, revision: last.revision }, counts })
      if (counts === 'told') known.hand = known.hand.filter((one) => one !== waits)
      else waits.after = new Map([...waits.after, ...known.allOf(waits.heldOn)])
      return
    }
    const [heldOn, went, another] = [DAYS[Math.floor(roll() * DAYS.length)], roll() < 0.5 ? ('passes' as const) : ('fails' as const), roll() < 0.6]
    happened.push(`wrote down one of ${heldOn} that ${went}${another ? ', as another' : ''}`)
    const refused = await drafts.recordVote(TENANT, id, 'ana', { ...COUNTS[went], heldOn, minutes: null, seen, another }).then(() => undefined, (error: { code?: string }) => error.code ?? String(error))
    if (refused) {
      happened.push(`which was refused: ${refused}`)
      const isEarlier = known.held().some((one) => one.heldOn > heldOn)
      expect(refused, happened.join('; ')).toEqual(isEarlier ? 'vote_told' : expect.stringMatching(/^(vote_that_day|another_vote)$/))
      if (!isEarlier) expect(another, happened.join('; ')).toBe(false)
      return
    }
    // It puts right the one written down before, where that is the last there is, or of the same day.
    const before = known.lastByHand() ?? known.hand.find((one) => one.heldOn === heldOn)
    const after = before?.heldOn === heldOn ? before.after : new Map<string, number>()
    known.hand = [{ heldOn, went, after: another ? new Map([...after, ...known.allOf(heldOn)]) : after }, ...known.hand.filter((one) => one !== before)]
  }

  await looks()
  for (const told of tellingsBy(roll)) {
    const { meeting, heldOn, revision, went } = told
    happened.push(`told ${meeting.id} of ${meeting.startedAt} #${revision}: ${went ?? 'none'}`)
    const vote = { meeting, heldOn, minutes: `https://meetings.${TENANT}/meetings/${meeting.id}/minutes`, revision }
    if (went) await drafts.recordVoteTold(TENANT, id, SERVICE, { ...vote, ...COUNTS[went] }, () => true)
    else await drafts.takeBackVote(TENANT, id, SERVICE, vote)
    known.hears(told)
    await looks()
    if (roll() < 0.4) {
      await officer()
      await looks()
    }
  }
  await drafts.setState(TENANT, id, 'ana', 'closed')
}

describe('votes on a draft', () => {
  it('come to the same in whatever order they are told, and lose nothing that somebody wrote down', async () => {
    for (let seed = SEED; seed < SEED + DRAFTS; seed += 1) await play(seed)
  }, 60_000 + DRAFTS * 5_000)
})
