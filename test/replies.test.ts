import { beforeAll, describe, expect, it, vi } from 'vitest'
import { EXAMPLE } from '@fairgarden/procedure/lib/agent/format'
import type { Reply } from '@fairgarden/procedure/lib/agent/reply'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What an agent gave back, from being pasted to being in a draft, for whoever pasted it and for everybody else. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'maple.example'

let on: {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  people: typeof import('@fairgarden/procedure/lib/people')
  replies: typeof import('@fairgarden/procedure/lib/replies')
}
const refused = (code: string) => expect.objectContaining({ name: 'DraftError', code })

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
    replies: await import('@fairgarden/procedure/lib/replies'),
  }
  // Ana and Sam are the first officers, as the members service says.
  for (const sub of ['ana', 'sam', 'lee']) await on.people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles: sub === 'lee' ? [] : ['officers'] })
})

/** A draft of ana's, as an agent is about to see it. */
const started = async () => {
  const { id } = await on.drafts.createDraft(TENANT, 'ana', { title: 'The tool shed' })
  await on.drafts.editDraft(TENANT, id, 'ana', (handbook) => {
    handbook.organization = { name: 'Maple Street Garden', currency: 'USD', timeZone: 'America/New_York' }
  })
  const draft = async () => (await on.drafts.findDraft(TENANT, id))!
  const handbook = async () => on.drafts.draftHandbook(await draft())
  const base = await on.replies.keepSeen(TENANT, await handbook())
  const look = async (person = 'ana') => on.replies.replyFor(await draft(), person)
  return { id, draft, handbook, look, reply: { ...EXAMPLE, base } as Reply }
}

describe('what an agent gave back', () => {
  it('is looked over by whoever pasted it, and then in the draft as any other change', async () => {
    const { id, draft, handbook, look, reply } = await started()
    await on.replies.keepReply(TENANT, id, 'ana', reply)
    // Nothing is in the draft yet, and nobody else sees it.
    expect((await handbook()).policies).toEqual({})
    expect(await look('sam')).toBeUndefined()
    const found = (await look())!
    expect(found).toMatchObject({ findings: [], over: [], report: { passed: true } })
    await on.replies.putIn(TENANT, id, 'ana', found.state)
    expect(Object.keys((await handbook()).policies)).toHaveLength(3)
    expect(await look()).toBeUndefined()
    expect(await on.replies.hasReply(await draft(), 'ana')).toBe(false)
    // The same again would change nothing.
    await expect(on.replies.keepReply(TENANT, id, 'ana', reply)).rejects.toEqual(refused('nothing_changed'))
    expect((await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'The tool shed' })).author).toBe('ana')
  })

  it('says what somebody has changed since, and leaves the rest of it alone', async () => {
    const { id, handbook, look, reply } = await started()
    await on.replies.keepReply(TENANT, id, 'ana', { ...reply, put: { ...reply.put, 'organization.json': { name: 'Maple Street', currency: 'USD', timeZone: 'America/New_York' } } })
    const before = (await look())!
    await on.drafts.editDraft(TENANT, id, 'sam', (documents) => {
      documents.organization.name = 'The Garden on Maple Street'
      documents.pnp.changes.approvals = 2
    })
    // What they looked at is not what is there any more.
    await expect(on.replies.putIn(TENANT, id, 'ana', before.state)).rejects.toEqual(refused('changed_meanwhile'))
    const after = (await look())!
    expect(after.over).toEqual([{ path: 'organization.json', title: 'The Garden on Maple Street' }])
    await on.replies.putIn(TENANT, id, 'ana', after.state)
    expect(await handbook()).toMatchObject({ organization: { name: 'Maple Street' }, pnp: { changes: { approvals: 2 } } })
  })

  it('cannot tell what has been changed, where it does not say what it was written from', async () => {
    const { id, look, reply } = await started()
    for (const base of [undefined, 'made-up']) {
      await on.replies.keepReply(TENANT, id, 'ana', { ...reply, base })
      expect((await look())!.over).toBeUndefined()
    }
    await on.replies.dropReply(TENANT, id, 'ana')
    expect(await look()).toBeUndefined()
  })

  it('is only for somebody who works on the draft, while there is one', async () => {
    const { id, reply } = await started()
    await expect(on.replies.keepReply(TENANT, id, 'lee', reply)).rejects.toEqual(refused('not_allowed'))
    await expect(on.replies.keepReply(TENANT, 'nowhere', 'ana', reply)).rejects.toEqual(refused('not_found'))
    await expect(on.replies.putIn(TENANT, id, 'ana', 'anything')).rejects.toEqual(refused('not_found'))
    await on.drafts.setState(TENANT, id, 'ana', 'closed')
    await expect(on.replies.keepReply(TENANT, id, 'ana', reply)).rejects.toEqual(refused('finished'))
  })
})
