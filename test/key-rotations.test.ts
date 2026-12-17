import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from './helpers/database'
import { useIssuer } from './helpers/issuer'

/** What whoever runs the deployment has it do once, with a token only its environment has. */
describe('replacing the keys procedure signs in with', () => {
  const database = useDatabase()
  useIssuer()
  afterEach(() => vi.unstubAllEnvs())

  const deploy = async (token = '') => {
    vi.resetModules()
    vi.stubEnv('FG_OPERATOR_TOKEN', token)
    vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const { POST } = await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/keyrotations/route')
    const { signingKey } = await import('@fairgarden/procedure/lib/client-keys')
    return {
      key: async (tenant: string) => (await signingKey(tenant)).kid,
      rotate: async (spec: unknown, { bearer = token, tenant = 'one.test' } = {}) => {
        const response = await POST(
          new Request(`https://${tenant}/api/v1alpha1/keyrotations`, {
            method: 'POST',
            headers: { host: tenant, 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
            body: JSON.stringify({ spec }),
          }),
          { params: Promise.resolve({ tenant: `host~${tenant}` }) }
        )
        return { status: response.status, body: await response.json() }
      },
    }
  }
  const random = () => randomBytes(32).toString('base64url')

  it('is done once, for whoever has the token the deployment was made with', async () => {
    const token = random()
    const { key, rotate } = await deploy(token)
    // Nothing to replace yet, nor anything understood: the token is as good as it was.
    expect((await rotate({ retire: true })).status).toBe(404)
    const here = await key('one.test')
    const there = await key('two.test')
    for (const spec of [{ retires: true }, { retire: 'yes' }, undefined]) expect((await rotate(spec)).status).toBe(422)

    expect(await rotate({ retire: true })).toMatchObject({
      status: 201,
      body: { kind: 'KeyRotation', status: { replaced: [{ tenant: 'one.test', name: here }] } },
    })
    expect(await key('one.test')).not.toBe(here)
    expect(await key('two.test')).toBe(there)

    const again = await rotate({ retire: true, allTenants: true })
    expect(again).toMatchObject({ status: 403, body: { kind: 'Status', reason: 'Forbidden' } })
    expect(again.body.message).toMatch(/to retire the keys of one\.test\. Each works once/)
    const { rows } = await database.pool.query('select * from procedure_operations')
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows)).not.toContain(token)
  })

  it('is refused to anyone else, and to everyone with no token set', async () => {
    const { key, rotate } = await deploy(random())
    const before = await key('two.test')
    for (const bearer of ['', random()]) {
      expect((await rotate({ retire: true, allTenants: true }, { bearer })).status).toBe(401)
    }
    expect((await (await deploy()).rotate({}, { bearer: random() })).status).toBe(401)
    expect((await (await deploy('hunter2')).rotate({})).status).toBe(401)
    expect(await key('two.test')).toBe(before)
    expect((await (await deploy(random())).rotate({ allTenants: true })).body.status.replaced).toHaveLength(2)
  })
})
