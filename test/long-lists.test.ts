import { beforeAll, describe, expect, it, vi } from 'vitest'
import { pagesIn, pagingOf } from '../lib/paging.ts'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** A group that has been here for years: thousands of people, and more versions and drafts than anybody reads at once. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'old-oak.example'

let on: { drafts: typeof import('@fairgarden/procedure/lib/drafts'); people: typeof import('@fairgarden/procedure/lib/people'); documents: typeof import('@fairgarden/procedure/lib/documents') }

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(28000 + (process.pid % 1000)))
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
    documents: await import('@fairgarden/procedure/lib/documents'),
  }
  const [{ db }, { people }] = await Promise.all([import('@fairgarden/procedure/lib/db'), import('@fairgarden/procedure/lib/schema')])
  await (await db()).insert(people).values(Array.from({ length: 3000 }, (_, n) => ({ tenant: TENANT, sub: `member-${n}`, member: true, roles: [] })))
  await on.people.rememberSignIn(TENANT, { sub: 'ana', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
})

describe('the pages of a long list', () => {
  it('are those an address asks for, and the first where it asks for something else', () => {
    expect(pagingOf({}, 25, 100)).toEqual({ page: 1, limit: 25, offset: 0 })
    expect(pagingOf({ page: '3' }, 25, 100)).toEqual({ page: 3, limit: 25, offset: 50 })
    for (const page of ['0', '-1', '1.5', 'x', '', '1e9', ['2', '3']]) expect(pagingOf({ page }, 25, 100).page).toBe(1)
    // One past the end is the last there is: what was on it may have moved up since.
    for (const page of ['5', '99999999999999', '9'.repeat(400)]) expect(pagingOf({ page }, 25, 100)).toEqual({ page: 4, limit: 25, offset: 75 })
    expect(pagingOf({ page: '2' }, 25, 0)).toEqual({ page: 1, limit: 25, offset: 0 })
    expect([0, 1, 25, 26, 51].map((count) => pagesIn(count, { limit: 25 }))).toEqual([1, 1, 1, 2, 3])
  })
})

describe('a long history', () => {
  it('reads a page of it, each version against the one before it', async () => {
    const { drafts, documents } = on
    for (let n = 1; n <= 5; n += 1) {
      const draft = await drafts.createDraft(TENANT, 'ana', { title: `Purpose ${n}` })
      await drafts.editDraft(TENANT, draft.id, 'ana', (handbook) => {
        handbook.organization.name = `Old Oak ${n}`
      })
      await drafts.saveVersion(TENANT, draft.id, 'ana', { message: `Purpose ${n}` })
      await drafts.promote(TENANT, draft.id, 'ana')
    }
    expect(await drafts.adoptionCount(TENANT)).toBe(5)
    const pages = [await drafts.adoptionsOf(TENANT, { limit: 2 }), await drafts.adoptionsOf(TENANT, { limit: 2, offset: 2 }), await drafts.adoptionsOf(TENANT, { limit: 2, offset: 4 })]
    expect(pages.map((page) => page.map(({ number }) => number))).toEqual([[5, 4], [3, 2], [1]])
    // The last on a page is told against the first on the next, and the first there was against nothing.
    expect(pages[0][1].changed).toEqual({ added: 0, changed: 1, removed: 0 })
    expect(pages[2][0].changed.added).toBeGreaterThan(1)
    expect(await documents.inForce(TENANT)).toMatchObject({ adoption: { number: 5 }, handbook: { organization: { name: 'Old Oak 5' } } })

    // Everything underway, and then everything over, a page at a time and none of it twice.
    for (let n = 0; n < 5; n += 1) await drafts.createDraft(TENANT, 'ana', { title: `Idea ${n}` })
    const [first, second] = [await drafts.draftsOf(TENANT, undefined, { limit: 3 }), await drafts.draftsOf(TENANT, undefined, { limit: 3, offset: 3 })]
    expect(new Set([...first, ...second].map(({ title }) => title)).size).toBe(5)
    expect([await drafts.draftCount(TENANT), await drafts.draftCount(TENANT, drafts.OVER)]).toEqual([5, 5])
  })

  it('gives each reader documents of their own, however often the same ones are read', async () => {
    const [one, other] = [await on.documents.inForce(TENANT), await on.documents.inForce(TENANT)]
    expect(one.handbook).toEqual(other.handbook)
    one.handbook.organization.name = 'Changed by whoever read it'
    expect((await on.documents.inForce(TENANT)).handbook.organization.name).toBe('Old Oak 5')
    // Another site with the same digest has to have the documents itself.
    const { db } = await import('@fairgarden/procedure/lib/db')
    const commit = await on.documents.findCommit(await db(), TENANT, one.adoption!.commit)
    await expect(on.documents.readTree(await db(), 'elsewhere.example', commit!.tree)).rejects.toThrow('missing')
  })
})

describe('who is on what, of thousands', () => {
  it('is read from those who hold something, and not from everybody', async () => {
    const { people } = on
    const group = await people.createAdHocGroup(TENANT, 'member-7', { kind: 'task_force', name: 'Fence', purpose: null })
    expect((await people.standingOf(TENANT, 'member-7')).groups).toContain(`group:${group.id}`)
    expect((await people.everyoneAssigned(TENANT)).map(({ sub }) => sub)).toEqual(['ana'])
    const roster = await people.rosterOf(TENANT)
    expect([...roster.lead]).toEqual(['ana'])
  })
})
