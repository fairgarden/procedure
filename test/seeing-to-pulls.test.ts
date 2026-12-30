import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** What the meetings service tells reaches the repository as well, and whoever has something to do for it, without anybody opening a page. */

const later: (() => Promise<void>)[] = []
vi.mock('next/server', () => ({ after: (work: () => Promise<void>) => void later.push(work) }))
const tendPulls = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@fairgarden/procedure/lib/pulls', () => ({ tendPulls }))
const afterwards = vi.hoisted(() => vi.fn())
vi.mock('@fairgarden/procedure/lib/afterwards', () => ({ afterwards }))
const told = vi.hoisted(() => ({ answer: () => Response.json({}, { status: 201 }) }))
vi.mock('@fairgarden/procedure/lib/amendments', () => ({ takeVote: async () => told.answer() }))
vi.mock('@fairgarden/procedure/lib/meeting-decisions', () => ({ takeDecision: async () => told.answer(), takeApproval: async () => told.answer() }))

const request = (path: string) => new Request(`https://elm.example/api/v1alpha1/${path}`, { method: 'POST', headers: { host: 'elm.example' } })
const tenant = 'host~elm.example'
const routes = {
  votes: async () => (await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/votes/route')).POST(request('amendments/one/votes'), { params: Promise.resolve({ tenant, name: 'one' }) }),
  decisions: async () => (await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/route')).POST(request('decisions'), { params: Promise.resolve({ tenant }) }),
  approval: async () => (await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/approval/route')).POST(request('decisions/one/approval'), { params: Promise.resolve({ tenant, uid: 'one' }) }),
}

beforeEach(() => {
  vi.stubEnv('FG_PROCEDURE_GITHUB_APP_ID', '1')
  vi.stubEnv('FG_PROCEDURE_GITHUB_APP_KEY', 'key')
  vi.stubEnv('VERCEL_ENV', '')
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
})
afterEach(() => {
  vi.unstubAllEnvs()
  later.length = 0
  tendPulls.mockClear()
  afterwards.mockClear()
  told.answer = () => Response.json({}, { status: 201 })
})

it.each(Object.entries(routes))('sees to the pull requests once it has answered: %s', async (_name, route) => {
  expect((await route()).status).toBe(201)
  expect(tendPulls).not.toHaveBeenCalled()
  expect(later).toHaveLength(1)
  await later[0]()
  expect(tendPulls).toHaveBeenCalledWith(expect.objectContaining({ tenant: 'elm.example' }))
  expect(afterwards).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tenant: 'elm.example' }))
})

it.each(Object.entries(routes))('does not where that is refused, nor where nothing is proposed from here: %s', async (_name, route) => {
  told.answer = () => Response.json({}, { status: 422 })
  await route()
  expect([later, afterwards.mock.calls]).toEqual([[], []])
  told.answer = () => Response.json({}, { status: 200 })
  vi.stubEnv('FG_PROCEDURE_GITHUB_APP_ID', '')
  await route()
  expect(later).toEqual([])
  // Emails go all the same.
  expect(afterwards).toHaveBeenCalledOnce()
})
