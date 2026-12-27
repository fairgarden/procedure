import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Policy } from '@fairgarden/procedure/lib/handbook/model'
import { namesOfLines, type Part } from '@fairgarden/procedure/lib/lines'
import { reachesOf } from '@fairgarden/procedure/lib/reaches'
import type { Standing } from '@fairgarden/procedure/lib/people'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What people say about the lines of a draft, against a real Postgres. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'maple.example'

type Modules = {
  comments: typeof import('@fairgarden/procedure/lib/comments')
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  people: typeof import('@fairgarden/procedure/lib/people')
}
let on: Modules
let draft: string

const refused = (code: string) => expect.objectContaining({ name: 'DraftError', code })
const rule = (text: string): Policy => ({ id: 'keys', title: 'Keys', topic: 'spaces', kind: 'statement', text, examples: [] }) as unknown as Policy
const write = (text: string) =>
  on.drafts.editDraft(TENANT, draft, 'ana', (handbook) => {
    handbook.policies.keys = rule(text)
  })

const now = async () => (await on.drafts.findDraft(TENANT, draft))!
const partNow = async (): Promise<Part> => (await on.comments.partsOf(await now())).find(({ path }) => path === 'policies/keys.json')!
const threads = async () => on.comments.threadsOf({ tenant: TENANT, id: draft })
const placed = async () => on.comments.placesOf(await on.comments.partsOf(await now()), await threads())
/** On the lines from the `first`, through so many more. */
const comment = async (by: string, body: string, first = 0, more = 0) => {
  const part = await partNow()
  return on.comments.leaveComment(TENANT, draft, by, { path: part.path, first, reach: reachesOf(namesOfLines(part), first)[more].value, body })
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(27000 + (process.pid % 1000)))
  on = {
    comments: await import('@fairgarden/procedure/lib/comments'),
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
  }
  // Any member may say what they think, and Kim is not one yet.
  for (const [sub, roles] of [['ana', ['officers']], ['sam', []], ['kim', []]] as const) await on.people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: sub !== 'kim', roles: [...roles] })
  draft = (await on.drafts.createDraft(TENANT, 'ana', { title: 'Keys' })).id
  await write('Everybody has a key.\n\nThey bring it back.\n\nNobody lends theirs.')
})

describe('who may comment, and settle', () => {
  const standing = (more: Partial<Standing> = {}): Standing => ({ sub: 'kim', officer: false, leads: false, groups: [], positions: [], committees: [], drafts: false, advisor: false, ...more })
  const its = (state: 'open' | 'review' | 'approved' | 'adopted' | 'closed') => ({ state, author: 'ana', groups: [], referrals: [] })

  it('is whoever may review one, and whoever is writing it, until it is over', () => {
    for (const state of ['open', 'review'] as const) {
      expect(on.comments.mayComment(standing(), its(state))).toBe(false)
      expect(on.comments.mayComment(standing({ drafts: true }), its(state))).toBe(true)
      expect(on.comments.mayComment(standing({ sub: 'ana' }), its(state))).toBe(true)
      expect(on.comments.maySettle(standing({ drafts: true }), its(state), { person: 'lee' })).toBe(false)
      expect(on.comments.maySettle(standing({ sub: 'lee', drafts: true }), its(state), { person: 'lee' })).toBe(true)
      expect(on.comments.maySettle(standing({ sub: 'ana' }), its(state), { person: 'lee' })).toBe(true)
    }
    for (const state of ['approved', 'adopted', 'closed'] as const) {
      expect(on.comments.mayComment(standing({ officer: true, drafts: true }), its(state))).toBe(false)
      expect(on.comments.maySettle(standing({ sub: 'ana', officer: true }), its(state), { person: 'ana' })).toBe(false)
    }
  })

  it('is asked again where it is kept', async () => {
    await expect(comment('kim', 'May I?')).rejects.toEqual(refused('not_allowed'))
    const id = await comment('sam', 'Which key?')
    await expect(on.comments.replyTo(TENANT, draft, 'kim', id, 'The one to the shed.')).rejects.toEqual(refused('not_allowed'))
    await expect(on.comments.settleComment(TENANT, draft, 'kim', id, true)).rejects.toEqual(refused('not_allowed'))
    await expect(on.comments.replyTo(TENANT, draft, 'ana', 'no-such-comment', 'Hello?')).rejects.toEqual(refused('not_found'))
  })
})

it('where somebody’s paragraph is now, for a form that was refused, is said to nobody who may not comment on it', async () => {
  const part = await partNow()
  const sent = { path: part.path, first: 1, reach: reachesOf(namesOfLines(part), 1)[0].value }
  await write('It is a big garden.\n\nEverybody has a key.\n\nThey bring it back.\n\nNobody lends theirs.')
  expect(await on.comments.stillThere(TENANT, draft, 'sam', sent)).toMatchObject({ first: 2, lines: { on: [{ text: 'They bring it back.' }] }, reaches: [{ name: 'They bring it back.' }, { name: 'Nobody lends theirs.' }] })
  expect(await on.comments.stillThere(TENANT, draft, 'kim', sent)).toBeUndefined()
  await write('Everybody has a key.\n\nThey bring it back.\n\nNobody lends theirs.')
  expect(await on.comments.stillThere(TENANT, draft, 'sam', { ...sent, reach: '1:gone' })).toBeUndefined()
  expect(await on.comments.stillThere(TENANT, draft, 'sam', { ...sent, path: 'policies/none.json' })).toBeUndefined()
})

it('its settings are known of a draft before its page is, for whoever writes it and nobody else', async () => {
  const { underwayFor } = await import('@fairgarden/procedure/lib/draft-settings')
  const theirs = async (sub: string) => (await underwayFor(TENANT, await on.people.standingOf(TENANT, sub))).settles
  expect(await theirs('ana')).toEqual([draft])
  // A member may start a draft of their own, and has nothing to say of this one.
  expect((await on.people.standingOf(TENANT, 'sam')).drafts).toBe(true)
  expect(await theirs('sam')).toEqual([])
  expect(await theirs('kim')).toEqual([])
  // Nor is there anything in one that was just started: this one has been written in.
  const { id } = await on.drafts.createDraft(TENANT, 'sam', { title: 'The gate' })
  expect((await underwayFor(TENANT, await on.people.standingOf(TENANT, 'ana'))).blank).toEqual([id])
})

describe('a comment', () => {
  it('is on the lines it was left on, with those around them, before any version is saved', async () => {
    const id = await comment('sam', 'By when?', 1, 1)
    const thread = (await threads()).find(({ on: { id: its } }) => its === id)!
    expect(thread.on).toMatchObject({ person: 'sam', body: 'By when?', commit: null, path: 'policies/keys.json', first: 1, last: 2, settledAt: null })
    expect(thread.on.lines.on.map((line) => 'text' in line && line.text)).toEqual(['They bring it back.', 'Nobody lends theirs.'])
    expect(thread.on.lines.before.map((line) => 'text' in line && line.text)).toEqual(['Everybody has a key.'])
    expect((await placed()).get(id)).toMatchObject({ first: 1, last: 2 })
  })

  it('is answered, settled by whoever writes the draft, and opened again', async () => {
    const [{ on: first }] = await threads()
    await on.comments.replyTo(TENANT, draft, 'ana', first.id, 'The one to the gate.')
    await on.comments.settleComment(TENANT, draft, 'ana', first.id, true)
    const [thread] = await threads()
    expect(thread.replies.map(({ person, body }) => [person, body])).toEqual([['ana', 'The one to the gate.']])
    expect(thread.on.settledBy).toBe('ana')
    // An answer is no thread of its own, and has nothing to settle.
    expect(await threads()).toHaveLength(2)
    await expect(on.comments.settleComment(TENANT, draft, 'ana', thread.replies[0].id, true)).rejects.toEqual(refused('not_found'))
    const parts = await on.comments.partsOf(await now())
    expect(on.comments.waitingIn(parts, await threads(), await placed()).map(({ on: { body } }) => body)).toEqual(['By when?'])
    await on.comments.settleComment(TENANT, draft, 'sam', first.id, false)
    expect(on.comments.waitingIn(parts, await threads(), await placed()).map(({ on: { body } }) => body)).toEqual(['Which key?', 'By when?'])
  })

  it('is refused for lines that have been changed since they were shown', async () => {
    const part = await partNow()
    const [{ value }] = reachesOf(namesOfLines(part), 2)
    await write('Everybody has a key.\n\nThey bring it back.\n\nNobody lends theirs to anybody.')
    await expect(on.comments.leaveComment(TENANT, draft, 'sam', { path: part.path, first: 2, reach: value, body: 'Not even once?' })).rejects.toEqual(refused('changed_meanwhile'))
  })

  it('stays with the lines as they were, and is nowhere among those there are now', async () => {
    const all = await threads()
    const places = await placed()
    // The first is on a line that nobody touched.
    expect(all.map(({ on: { id } }) => places.has(id))).toEqual([true, false])
    expect(all[1].on.lines.on.map((line) => 'text' in line && line.text)).toEqual(['They bring it back.', 'Nobody lends theirs.'])
    // What has no place among the changes comes last.
    expect(on.comments.waitingIn(await on.comments.partsOf(await now()), all, places).map(({ on: { body } }) => body)).toEqual(['Which key?', 'By when?'])
  })

  it('stays when its day is moved, which starts the reviews over, and cannot be added to once the draft is given up', async () => {
    await on.drafts.describeDraft(TENANT, draft, 'ana', { title: 'Keys', summary: null, groups: [], effectiveOn: '2030-01-01' })
    expect(await threads()).toHaveLength(2)
    await on.drafts.setState(TENANT, draft, 'ana', 'closed')
    await expect(comment('sam', 'Too late?')).rejects.toEqual(refused('finished'))
    const [{ on: first }] = await threads()
    await expect(on.comments.settleComment(TENANT, draft, 'sam', first.id, true)).rejects.toEqual(refused('finished'))
  })
})
