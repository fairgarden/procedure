import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Site } from '@fairgarden/procedure/lib/site'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What is kept for a site, beside its documents: what somebody looked over, and what the group says it does. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const SITE = { tenant: TENANT, url: `https://${TENANT}` } as Site

type Modules = {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  people: typeof import('@fairgarden/procedure/lib/people')
  upkeep: typeof import('@fairgarden/procedure/lib/upkeep')
  kept: typeof import('@fairgarden/procedure/lib/kept')
  files: typeof import('@fairgarden/procedure/lib/handbook/files')
  starters: typeof import('@fairgarden/procedure/lib/handbook/starters')
  checklist: typeof import('@fairgarden/procedure/lib/handbook/checklist')
}
let on: Modules

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
    upkeep: await import('@fairgarden/procedure/lib/upkeep'),
    kept: await import('@fairgarden/procedure/lib/kept'),
    files: await import('@fairgarden/procedure/lib/handbook/files'),
    starters: await import('@fairgarden/procedure/lib/handbook/starters'),
    checklist: await import('@fairgarden/procedure/lib/handbook/checklist'),
  }
  await on.people.rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
})

const answer = (handbook: Handbook, given: Parameters<typeof answering>[1]) => {
  const starter = on.starters.STARTERS.find(({ id }) => id === 'signing-a-contract')!
  on.starters.buildStarter(handbook, starter, answering(starter.questions!, given))
}
const adopt = async (title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, draft.id, 'ana', change)
  return (await on.drafts.promote(TENANT, draft.id, 'ana'))!
}
const RULE = 'who-signs-a-contract'
const read = async () => on.files.digestOf((await on.drafts.inForce(TENANT)).handbook.policies[RULE])
const inAYear = () => new Date(Date.now() + 370 * 24 * 60 * 60 * 1000)

describe('looking a policy over', () => {
  it('says so of what was read, and of nothing adopted since', async () => {
    const { number } = await adopt('Contracts', (handbook) => {
      handbook.organization.name = 'Elm Court'
      answer(handbook, { alone: '500' })
    })
    const seen = await read()
    expect(await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).toEqual({ changes: [expect.objectContaining({ number, title: 'Contracts' })], looked: undefined })
    expect(await on.upkeep.lookOver(TENANT, 'ana', 'policies', RULE, seen)).toBe(true)
    expect((await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).looked?.by).toBe('ana')

    // Somebody has it open while another version comes into force.
    await adopt('Larger contracts', (handbook) => answer(handbook, { alone: '900' }))
    expect(await on.upkeep.lookOver(TENANT, 'ana', 'policies', RULE, seen)).toBe(false)
    expect((await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).looked).toBeUndefined()
    expect((await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).changes.map(({ title }) => title)).toEqual(['Larger contracts', 'Contracts'])
  }, 60_000)

  it('is due after a year, and one taken out says where it went', async () => {
    const { handbook } = await on.drafts.inForce(TENANT)
    expect(await on.upkeep.worthLookingOver(TENANT, handbook)).toEqual([])
    expect((await on.upkeep.worthLookingOver(TENANT, handbook, inAYear())).map(({ id }) => id)).toContain(RULE)
    expect(await on.upkeep.goneFrom(TENANT, 'policies', RULE)).toBeUndefined()
    await adopt('No more contracts', (documents) => {
      documents.policies = {}
      documents.procedures = {}
      documents.pnp.chapters = []
    })
    expect(await on.upkeep.goneFrom(TENANT, 'policies', RULE)).toMatchObject({ last: { title: 'Larger contracts' }, out: { title: 'No more contracts' } })
    // Another site's is nobody else's to know of.
    expect(await on.upkeep.goneFrom('oak.example', 'policies', RULE)).toBeUndefined()
  }, 60_000)

  it('knows one that came back, and forgets versions that were wiped', async () => {
    const { number } = await adopt('Contracts once more', (handbook) => answer(handbook, { alone: '900' }))
    expect(await on.upkeep.goneFrom(TENANT, 'policies', RULE)).toBeUndefined()
    expect((await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).changes.map(({ title }) => title)).toEqual(['Contracts once more', 'Larger contracts', 'Contracts'])
    // Somebody starts the site over: the same numbers, and other versions.
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { adoptions } = await import('@fairgarden/procedure/lib/schema')
    await (await db()).delete(adoptions)
    expect(await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).toEqual({ changes: [], looked: undefined })
    for (let n = 1; n <= number; n += 1) await adopt(`Name ${n}`, (handbook) => (handbook.organization.name = `Elm Court ${n}`))
    expect(await on.upkeep.upkeepOf(TENANT, 'policies', RULE)).toEqual({ changes: [], looked: undefined })
    expect(await on.upkeep.goneFrom(TENANT, 'policies', RULE)).toBeUndefined()
  }, 60_000)
})

describe('what a group says it does', () => {
  it('goes for whatever is open, over what the documents say, and changes none of them', async () => {
    const { handbook } = await on.drafts.inForce(TENANT)
    const listed = (documents: Handbook) => on.checklist.checklistOf(documents).map(({ id }) => id)
    expect(listed(await on.kept.asTheyAre(SITE, handbook))).toEqual(listed(handbook))
    await on.kept.keepAbout(TENANT, 'ana', ['animals'])
    const theirs = await on.kept.asTheyAre(SITE, handbook)
    expect(listed(theirs)).toContain('animals-going-home')
    expect(listed(handbook)).not.toContain('animals-going-home')
    await on.kept.keepAbout(TENANT, 'ana', ['homes'])
    expect(await on.kept.aboutIn(TENANT)).toEqual(['homes'])
    expect(await on.kept.aboutIn('oak.example')).toBeUndefined()
  }, 60_000)
})
