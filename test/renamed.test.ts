import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** A committee, a position or a board that took another name, whose old one something else has since: who approves for it, from what each person is signed in as to what the draft waits for. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let people: typeof import('@fairgarden/procedure/lib/people')
let outline: typeof import('@fairgarden/procedure/lib/forms/outline')
let first: typeof import('@fairgarden/procedure/lib/handbook/first')

let sites = 0
let tenant: string

const signIn = (sub: string, ...roles: string[]) => people.rememberSignIn(tenant, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
const adopted = async (change: (handbook: Handbook) => void) => {
  const { id } = await drafts.createDraft(tenant, 'ana', { title: 'How we run things' })
  await drafts.editDraft(tenant, id, 'ana', change)
  await drafts.promote(tenant, id, 'ana')
}
/** A draft that somebody has written and sent, that a committee's chapter is changed by, or nobody's. */
const sent = async (by: string, change: (handbook: Handbook) => void) => {
  const { id } = await drafts.createDraft(tenant, by, { title: 'Something else' })
  await drafts.editDraft(tenant, id, by, change)
  await drafts.sendForReview(tenant, id, by, 'Something else')
  return id
}
const approval = async (id: string, ...by: string[]) => {
  for (const person of by) await drafts.review(tenant, id, person, { verdict: 'approve', body: null, seen: (await drafts.findDraft(tenant, id))!.head! })
  const { needs } = await drafts.progressOf((await drafts.findDraft(tenant, id))!)
  const [need] = needs.flatMap((each) => (each.kind === 'approvals' ? [each] : []))
  return need
}
const chapterOf = (handbook: Handbook, owner?: string) => {
  const chapter = outline.addChapter(handbook, owner ? `Kept by ${owner}` : 'Kept by nobody')
  if (owner) chapter.owner = owner
  chapter.intro = 'As we do it.'
}
const reworded = (owner?: string) => (handbook: Handbook) => void (handbook.pnp.chapters.find(({ title }) => title === (owner ? `Kept by ${owner}` : 'Kept by nobody'))!.intro = 'As we do it now.')

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  // Below those the system gives to whatever connects out, or one of them may have it.
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(30000 + (process.pid % 1000)))
  drafts = await import('@fairgarden/procedure/lib/drafts')
  people = await import('@fairgarden/procedure/lib/people')
  outline = await import('@fairgarden/procedure/lib/forms/outline')
  first = await import('@fairgarden/procedure/lib/handbook/first')
}, 120_000)

beforeEach(async () => {
  tenant = `renamed-${(sites += 1)}.example`
  await signIn('ana', 'officers')
}, 60_000)

describe('a committee that took another name', () => {
  const RECORDS = 'garden-committee'
  /** The Garden Committee is the Records Committee, and there is a new Garden Committee, which Kim is on. */
  const renamed = async (approvals: number) => {
    await adopted((handbook) => {
      first.writeFirst(handbook, answering(first.FIRST_QUESTIONS, { name: 'Birch Street', purpose: 'To look after a garden' }))
      handbook.organization.timeZone = 'America/New_York'
      handbook.pnp.changes.approvals = approvals
      for (const name of ['Garden Committee', 'Programs Committee']) outline.addCommittee(handbook, name)
      for (const owner of [RECORDS, 'programs-committee']) chapterOf(handbook, owner)
    })
    await adopted((handbook) => {
      handbook.committees[RECORDS].name = 'Records Committee'
      outline.addCommittee(handbook, 'Garden Committee')
    })
    await signIn('kim', 'Garden Committee')
  }

  it('is approved for by whoever is on it, alone as on any other', async () => {
    await renamed(1)
    const id = await (async () => {
      await signIn('lee', 'Records Committee')
      return sent('lee', reworded(RECORDS))
    })()
    expect(await approval(id, 'kim', 'ana')).toMatchObject({ from: RECORDS, by: ['lee'], needed: 1, given: [], met: false, alone: true, vacant: false })
    expect(await approval(id, 'lee')).toMatchObject({ given: ['lee'], met: true })
  }, 60_000)

  it('takes as many approvals as one that kept its name', async () => {
    await renamed(2)
    for (const person of ['lee', 'mo']) await signIn(person, 'Records Committee', 'Programs Committee')
    for (const owner of [RECORDS, 'programs-committee']) {
      const id = await sent('lee', reworded(owner))
      expect(await approval(id, 'kim', 'ana')).toMatchObject({ from: owner, by: ['mo'], needed: 1, given: [], met: false })
      expect(await approval(id, 'mo')).toMatchObject({ given: ['mo'], met: true })
    }
  }, 60_000)

  it('waits for somebody to be on it while nobody is, whoever approves, and is theirs once they are', async () => {
    await renamed(1)
    const id = await sent('ana', reworded(RECORDS))
    await signIn('sam', 'officers')
    expect(await approval(id, 'kim', 'sam', 'ana')).toMatchObject({ from: RECORDS, by: [], given: [], met: false, alone: false, vacant: true })
    await signIn('lee', 'Records Committee')
    expect(await approval(id)).toMatchObject({ by: ['lee'], met: false, vacant: false })
    expect(await approval(id, 'lee')).toMatchObject({ given: ['lee'], met: true })
  }, 60_000)
})

describe('a position that took another name', () => {
  const written = (handbook: Handbook) => {
    first.writeFirst(handbook, answering(first.FIRST_QUESTIONS, { name: 'Birch Street', purpose: 'To look after a garden' }))
    handbook.organization.timeZone = 'America/New_York'
    chapterOf(handbook)
  }

  it('is an officer’s still, and not that of whoever has the old name, nor waited for', async () => {
    await adopted((handbook) => {
      written(handbook)
      handbook.pnp.changes.approvals = 2
      handbook.positions = {
        chair: { id: 'chair', title: 'Chair', on: ['officers'] },
        scribe: { id: 'scribe', title: 'Recording Clerk', on: ['officers'] },
        'scribe-2': { id: 'scribe-2', title: 'Scribe', on: [] },
      }
    })
    await signIn('ana', 'Chair')
    await signIn('rex', 'Recording Clerk')
    await signIn('sue', 'Scribe')
    const id = await sent('ana', reworded())
    expect(await approval(id, 'sue')).toMatchObject({ from: '(lead)', by: ['rex'], needed: 1, given: [], met: false })
    expect(await approval(id, 'rex')).toMatchObject({ given: ['rex'], met: true })
  }, 60_000)

  it('leaves a board’s work to the board: the officers do not come to stand in for directors who are there by an old name', async () => {
    await adopted((handbook) => {
      written(handbook)
      handbook.organization.leads = 'board'
      handbook.positions = {
        chair: { id: 'chair', title: 'Chair', on: ['officers'] },
        director: { id: 'director', title: 'Trustee', on: ['board'] },
        'director-2': { id: 'director-2', title: 'Director', on: [] },
      }
    })
    await signIn('ana', 'Chair')
    await signIn('ben', 'Chair')
    await signIn('bo', 'Director')
    const id = await sent('ana', reworded())
    expect(await approval(id, 'bo', 'ben')).toMatchObject({ from: '(lead)', by: [], given: [], met: false, vacant: true })
    await signIn('bo', 'Trustee')
    expect(await approval(id, 'bo')).toMatchObject({ by: ['bo'], given: ['bo'], met: true })
  }, 60_000)
  it('is told from any other in letters that no id has: only whoever has the same title approves', async () => {
    const director = { id: 'position', title: '理事', on: ['board' as const] }
    await adopted((handbook) => {
      written(handbook)
      handbook.organization.leads = 'board'
      handbook.positions = {
        position: director,
        'position-2': { id: 'position-2', title: '会计', on: ['officers'] },
        chair: { id: 'chair', title: 'Chair', on: ['officers'] },
      }
    })
    await signIn('ana', 'Chair')
    await signIn('kim', '会计')
    // Nobody is a director: the officers stand in, as they do for any board.
    const first = await sent('ana', reworded())
    expect(await approval(first)).toMatchObject({ from: '(lead)', by: ['kim'], vacant: false })
    await signIn('bo', '理事')
    expect(await approval(first, 'kim')).toMatchObject({ by: ['bo'], given: [], met: false })
    expect(await approval(first, 'bo')).toMatchObject({ given: ['bo'], met: true })
    // Once it takes another name, its id does not say what it was: it waits for whoever has the new one, and is nobody else's.
    await adopted((handbook) => void (handbook.positions.position = { ...director, title: '董事' }))
    expect(await approval(first, 'kim', 'bo')).toMatchObject({ by: [], given: [], met: false, vacant: true })
    await signIn('bo', '董事')
    expect(await approval(first)).toMatchObject({ by: ['bo'], given: ['bo'], met: true })
  }, 60_000)
})
