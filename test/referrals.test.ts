import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** One committee leaves a change to another, as an events committee does a new program to a programs committee: who can, who then writes it, and whose approval it takes. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'birch.example'

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let people: typeof import('@fairgarden/procedure/lib/people')
let referrals: typeof import('@fairgarden/procedure/lib/referrals')
let write: (handbook: Handbook, id: string) => void

const refused = expect.objectContaining({ name: 'DraftError', code: 'not_allowed' })
const signIn = (sub: string, roles: string[]) => people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
const found = async (id: string) => (await drafts.findDraft(TENANT, id))!
/** Whose approval it takes, and whether it has it. */
const approvals = async (id: string) =>
  (await drafts.progressOf(await found(id))).needs.flatMap((need) => (need.kind === 'approvals' ? [{ from: need.from, ...(need.insteadOf ? { insteadOf: need.insteadOf } : {}), given: need.given, met: need.met }] : []))
const approve = async (id: string, by: string) => drafts.review(TENANT, id, by, { verdict: 'approve', body: null, seen: (await found(id)).head! })

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(27000 + (process.pid % 1000)))
  drafts = await import('@fairgarden/procedure/lib/drafts')
  people = await import('@fairgarden/procedure/lib/people')
  referrals = await import('@fairgarden/procedure/lib/referrals')
  const { addCommittee } = await import('@fairgarden/procedure/lib/forms/outline')
  const { FIRST_QUESTIONS, writeFirst } = await import('@fairgarden/procedure/lib/handbook/first')
  const { addBlank, OWN_PROGRAM } = await import('@fairgarden/procedure/lib/handbook/blanks')
  write = (handbook, name) => void addBlank(handbook, OWN_PROGRAM, answering(OWN_PROGRAM.questions, { name, about: 'For anybody', keeper: 'the Events Committee' }))
  for (const sub of ['ana', 'ben']) await signIn(sub, ['officers'])
  const first = await drafts.createDraft(TENANT, 'ana', { title: 'How we run things' })
  await drafts.editDraft(TENANT, first.id, 'ana', (handbook) => {
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Birch Street', purpose: 'To look after a garden' }))
    handbook.organization.timeZone = 'America/New_York'
    for (const name of ['Events Committee', 'Programs Committee']) addCommittee(handbook, name)
  })
  await drafts.promote(TENANT, first.id, 'ana')
  await signIn('eve', ['events-committee-head'])
  await signIn('eli', ['events-committee'])
  await signIn('pru', ['programs-committee-head'])
  await signIn('per', ['programs-committee'])
}, 120_000)

describe('a change that one committee refers to another', () => {
  it('is that one’s to write, and comes back for the first one’s approval', async () => {
    const { id } = await drafts.createDraft(TENANT, 'eve', { title: 'Film nights', summary: 'People keep asking for films.', groups: ['committee:events-committee'] })
    await expect(drafts.editDraft(TENANT, id, 'pru', (handbook) => write(handbook, 'Film Night'))).rejects.toEqual(refused)
    // Only its head does, while there is one; and for no committee but their own.
    await expect(referrals.refer(TENANT, id, 'eli', { from: 'events-committee', to: 'programs-committee' })).rejects.toEqual(refused)
    await expect(referrals.refer(TENANT, id, 'ana', { from: 'events-committee', to: 'programs-committee' })).rejects.toEqual(refused)
    await expect(referrals.refer(TENANT, id, 'eve', { from: 'programs-committee', to: 'events-committee' })).rejects.toEqual(refused)
    await expect(referrals.refer(TENANT, id, 'eve', { from: 'events-committee', to: 'nobody' })).rejects.toEqual(refused)
    await referrals.refer(TENANT, id, 'eve', { from: 'events-committee', to: 'programs-committee' })
    expect((await found(id)).referrals).toMatchObject([{ from: 'events-committee', to: 'programs-committee', by: 'eve' }])

    await drafts.editDraft(TENANT, id, 'pru', (handbook) => write(handbook, 'Film Night'))
    await drafts.sendForReview(TENANT, id, 'pru', 'Film nights')
    expect(await approvals(id)).toEqual([{ from: 'events-committee', given: [], met: false }])
    // The other committee's approval is not one.
    await approve(id, 'per')
    expect(await approvals(id)).toEqual([{ from: 'events-committee', given: [], met: false }])
    await approve(id, 'eli')
    await drafts.adopt(TENANT, id, 'ana')
    expect((await drafts.inForce(TENANT)).handbook.pnp.chapters.find(({ title }) => title === 'Film Night')).toMatchObject({ program: true, owner: 'events-committee' })
  })

  it('is that one’s to approve as well, where the organization has it so, until it is taken back', async () => {
    const rule = await drafts.createDraft(TENANT, 'ana', { title: 'Who approves what is referred' })
    await drafts.editDraft(TENANT, rule.id, 'ana', (handbook) => void (handbook.pnp.changes.referredDecide = true))
    await drafts.sendForReview(TENANT, rule.id, 'ana', 'Who approves what is referred')
    // Which is no committee's to say.
    expect(await approvals(rule.id)).toEqual([{ from: '(lead)', given: [], met: false }])
    await approve(rule.id, 'ben')
    await drafts.adopt(TENANT, rule.id, 'ana')

    const { id } = await drafts.createDraft(TENANT, 'eve', { title: 'A repair café' })
    await referrals.refer(TENANT, id, 'eve', { from: 'events-committee', to: 'programs-committee' })
    await drafts.editDraft(TENANT, id, 'pru', (handbook) => write(handbook, 'Repair Café'))
    await drafts.sendForReview(TENANT, id, 'pru', 'A repair café')
    expect(await approvals(id)).toEqual([{ from: 'programs-committee', insteadOf: ['events-committee'], given: [], met: false }])
    await approve(id, 'per')
    expect(await approvals(id)).toEqual([{ from: 'programs-committee', insteadOf: ['events-committee'], given: ['per'], met: true }])
    // Whoever it was left to cannot take that back for the first; its own head can, who no longer needs to work on it.
    await expect(referrals.takeBack(TENANT, id, 'pru', 'events-committee')).rejects.toEqual(refused)
    await referrals.takeBack(TENANT, id, 'eve', 'events-committee')
    expect(await approvals(id)).toEqual([{ from: 'events-committee', given: [], met: false }])
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    await expect(drafts.editDraft(TENANT, id, 'per', () => undefined)).rejects.toEqual(refused)
  })

  it('can be referred by anybody on a committee that nobody heads', async () => {
    await signIn('eve', ['events-committee'])
    const { id } = await drafts.createDraft(TENANT, 'eli', { title: 'Concerts' })
    await referrals.refer(TENANT, id, 'eli', { from: 'events-committee', to: 'programs-committee' })
    expect((await found(id)).referrals).toHaveLength(1)
    // But nothing they do not work on: it would let others write in it.
    const other = await drafts.createDraft(TENANT, 'ana', { title: 'The budget' })
    await expect(referrals.refer(TENANT, other.id, 'eli', { from: 'events-committee', to: 'programs-committee' })).rejects.toEqual(refused)
  })

  it('is nobody else’s to refer or approve, once a committee took another name and a new one has its old one', async () => {
    const { addCommittee } = await import('@fairgarden/procedure/lib/forms/outline')
    await signIn('eve', ['Events Committee Head'])
    const renaming = await drafts.createDraft(TENANT, 'ana', { title: 'Another name for it' })
    await drafts.editDraft(TENANT, renaming.id, 'ana', (handbook) => {
      handbook.committees['events-committee'].name = 'Concerts Committee'
      handbook.positions['events-committee-head'].title = 'Concerts Committee Head'
      addCommittee(handbook, 'Events Committee')
    })
    await drafts.promote(TENANT, renaming.id, 'ana')
    await signIn('cy', ['Concerts Committee'])

    // Whoever is on the Events Committee is on the new one, and heads that.
    expect(await people.standingOf(TENANT, 'eli')).toMatchObject({ committees: ['events-committee-2'] })
    expect((await people.standingOf(TENANT, 'eve')).positions.map(({ id }) => id)).toEqual(['events-committee-head-2'])
    const roster = await people.rosterOf(TENANT)
    expect([...roster.seats.get('events-committee')!]).toEqual(['cy'])
    // The other has nobody who heads it now: that does not make it for anybody on it to refer.
    const { id } = await drafts.createDraft(TENANT, 'cy', { title: 'A choir' })
    await expect(referrals.refer(TENANT, id, 'cy', { from: 'events-committee', to: 'programs-committee' })).rejects.toEqual(refused)
    await signIn('cy', ['Concerts Committee Head'])
    await referrals.refer(TENANT, id, 'cy', { from: 'events-committee', to: 'programs-committee' })
    expect((await found(id)).referrals).toHaveLength(1)
  })
})
