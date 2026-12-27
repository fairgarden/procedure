import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What the API answers by is what is in force now: never a version before it, and everything it lists can be asked. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'oak.example'

type Modules = {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  people: typeof import('@fairgarden/procedure/lib/people')
  decisions: typeof import('@fairgarden/procedure/lib/decisions')
  outline: typeof import('@fairgarden/procedure/lib/forms/outline')
}
let on: Modules

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  // Below the ports the system hands out for connections (32768 and up), which another test's database can be given.
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(31000 + (process.pid % 1000)))
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
    decisions: await import('@fairgarden/procedure/lib/decisions'),
    outline: await import('@fairgarden/procedure/lib/forms/outline'),
  }
  // The first officer, as the members service says.
  await on.people.rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'Ana', member: true, roles: ['officers'] })
})

const borrowing: PermissionPolicy = {
  id: 'borrowing-tools',
  title: 'Borrowing tools',
  topic: 'spaces',
  kind: 'permission',
  subject: 'Someone',
  action: 'borrow a power tool',
  facts: [{ id: 'trained', type: 'yes-no', label: 'they have had the training', negative: 'they have not had the training' }],
  requirements: [{ id: 'training', condition: { match: 'all', tests: [{ fact: 'trained', is: true }] } }],
  examples: [
    { id: 'trained', title: 'Trained', facts: { trained: true }, expect: { allow: true } },
    { id: 'untrained', title: 'Untrained', facts: { trained: false }, expect: { allow: false, because: ['training'] } },
  ],
}

/** Put a version into force, written by `change`. */
const adopt = async (title: string, change: (handbook: Handbook) => void) => {
  const draft = await on.drafts.createDraft(TENANT, 'ana', { title })
  await on.drafts.editDraft(TENANT, draft.id, 'ana', change)
  return (await on.drafts.promote(TENANT, draft.id, 'ana'))!
}

describe('what is in force', () => {
  it('is what a policy is asked by', async () => {
    const { number } = await adopt('Tools', (handbook) => {
      handbook.organization.name = 'Oak Street Garden'
      const chapter = on.outline.addChapter(handbook, 'The tool shed')
      handbook.policies[borrowing.id] = structuredClone(borrowing)
      chapter.policies.push(borrowing.id)
    })
    const { answer, version } = await on.decisions.ask(TENANT, { policy: borrowing.id, facts: { trained: true } })
    expect(version).toBe(number)
    expect(answer).toMatchObject({ kind: 'permission', allow: true })
  })

  it('answers nothing once a version with nothing to run is, rather than the one before', async () => {
    const { number } = await adopt('No more rules', (handbook) => {
      on.outline.removePolicy(handbook, borrowing.id)
      handbook.pnp.chapters = []
    })
    expect((await on.drafts.inForce(TENANT)).adoption?.number).toBe(number)
    await expect(on.decisions.ask(TENANT, { policy: borrowing.id, facts: { trained: true } })).rejects.toMatchObject({ name: 'UnknownPolicyError', what: 'nothing' })
    await expect(on.decisions.bundleFor(TENANT)).rejects.toMatchObject({ what: 'nothing' })
    // What was in force before is still there to ask by its revision.
    const [first] = await (await import('@fairgarden/procedure/lib/bundles')).adoptedBundles(TENANT)
    expect((await on.decisions.ask(TENANT, { policy: borrowing.id, facts: { trained: false }, revision: first.revision })).answer).toMatchObject({ allow: false })
  })

  it('has what its group chose not to have of an improvement kept for the site, and for no other', async () => {
    const kept = await import('@fairgarden/procedure/lib/kept')
    await kept.keep(TENANT, 'ana', ['policies/x.json@1', 'basic:meetings?special', 'policies/x.json@1'])
    await kept.keep(TENANT, 'ana', ['policies/x.json@1'])
    expect(await kept.keptIn(TENANT)).toEqual(new Set(['policies/x.json@1', 'basic:meetings?special']))
    expect(await kept.keptIn('elm.example')).toEqual(new Set())
  })

  it('has its updates looked over in the one draft started for that, while it is open', async () => {
    const [{ updatesNow, updatingOf }, { draftsOf }] = await Promise.all([import('@fairgarden/procedure/lib/updates-page'), import('@fairgarden/procedure/lib/drafts')])
    await on.people.rememberSignIn(TENANT, { sub: 'lee', email: 'lee@example.com', ...justNow(), name: 'Lee', member: true })
    const other = await on.drafts.createDraft(TENANT, 'ana', { title: 'Something else' })
    const updating = await on.drafts.createDraft(TENANT, 'ana', { title: 'Improvements', kind: 'updates' })
    expect(updatingOf(await draftsOf(TENANT))?.id).toBe(updating.id)
    expect(other.kind).toBeNull()
    const [ana, lee] = await Promise.all([on.people.standingOf(TENANT, 'ana'), on.people.standingOf(TENANT, 'lee')])
    expect(await updatesNow(TENANT, ana)).toMatchObject({ draft: { id: updating.id } })
    // Somebody who does not work on it is told where it is.
    expect(await updatesNow(TENANT, lee)).toMatchObject({ underway: { id: updating.id } })
    await on.drafts.setState(TENANT, updating.id, 'ana', 'closed')
    expect(updatingOf(await draftsOf(TENANT))).toBeUndefined()
  })

  it('can be asked whose a task is where there are only positions, which the API lists as a policy', async () => {
    await adopt('A treasurer', (handbook) => {
      handbook.positions.treasurer = { id: 'treasurer', title: 'Treasurer', duties: 'Pays the bills', chosen: 'elected', on: ['officers'] }
    })
    const { answer } = await on.decisions.ask(TENANT, { policy: 'who-does-what', facts: { task: 'pays-the-bills' } })
    expect(answer).toMatchObject({ kind: 'choice', outcome: 'treasurer', authority: 'position:treasurer' })
  })
})
