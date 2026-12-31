import type { JWK } from 'jose'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@fairgarden/procedure/lib/db'
import { useDatabase } from './helpers/database'

const DAY = 24 * 60 * 60 * 1000

describe('the keys procedure signs in with', () => {
  const database = useDatabase()
  const start = Date.now()
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  /** A deployment's own copy of everything, with the slots as they were when it was made. */
  const deployed = async (pointer = 'B', slots: Record<string, string> = { B: 'one', C: 'two' }) => {
    vi.resetModules()
    vi.stubEnv('FG_PROCEDURE_SECRET', '')
    vi.stubEnv('FG_PROCEDURE_ROTATION', pointer)
    for (const slot of ['A', 'B', 'C']) vi.stubEnv(`FG_PROCEDURE_SECRET_${slot}`, slots[slot] ?? '')
    const { getConfig } = await import('@fairgarden/procedure/lib/config')
    // Read now: the next one changes the environment.
    getConfig()
    const { secretId } = await import('@fairgarden/procedure/lib/sealing')
    return { ...(await import('@fairgarden/procedure/lib/client-keys')), secretId }
  }
  const kids = (keys: JWK[]) => keys.map(({ kid }) => kid)
  const rows = async () => (await database.pool.query('select * from procedure_client_keys order by tenant, kid')).rows

  it('are made when they are needed, never by asking for them', async () => {
    const { publishedKeys, signingKey } = await deployed()
    expect(await publishedKeys('one.test')).toEqual([])
    expect(await rows()).toEqual([])
    const [key, same] = await Promise.all([signingKey('one.test'), signingKey('one.test')])
    expect(same).toEqual(key)
    expect(key).toMatchObject({ kty: 'EC', alg: 'ES256' })
    const published = await publishedKeys('one.test')
    expect(kids(published)).toEqual([key.kid])
    expect(published[0]).toMatchObject({ x: key.x, y: key.y, use: 'sig' })
    expect(published[0]).not.toHaveProperty('d')
  })

  it('are others on every site, and unreadable where they are kept', async () => {
    const { publishedKeys, signingKey } = await deployed()
    const here = await signingKey('one.test')
    const there = await signingKey('two.test')
    expect(there.kid).not.toBe(here.kid)
    expect(kids(await publishedKeys('two.test'))).toEqual([there.kid])
    for (const key of [here, there]) expect(JSON.stringify(await rows())).not.toContain(key.d)
    // One site's put in another's place opens for nobody.
    await database.pool.query(`update procedure_client_keys set sealed = (select sealed from procedure_client_keys where tenant = 'one.test') where tenant = 'two.test'`)
    expect(await publishedKeys('two.test')).toEqual([])
  })

  it('outlive every rotation of the secret, at a site nobody signs in to as well', async () => {
    const start = await deployed()
    await database.pool.query('delete from procedure_client_keys')
    const { kid } = await start.signingKey('one.test')
    const idle = await start.signingKey('two.test')
    const months: Array<[string, Record<string, string>]> = [
      ['C', { A: 'three', B: 'one', C: 'two' }],
      ['A', { A: 'three', B: 'four', C: 'two' }],
    ]
    for (const [pointer, slots] of months) {
      const { signingKey, secretId } = await deployed(pointer, slots)
      expect((await signingKey('one.test')).kid).toBe(kid)
      // Sealed with the one in use, and that alone: the other site's too.
      expect(new Set((await rows()).map((row) => row.sealed_with))).toEqual(new Set([secretId(slots[pointer])]))
    }
    const last = await deployed(...months.at(-1)!)
    expect(kids(await last.publishedKeys('two.test'))).toEqual([idle.kid])
    // The first secret opens nothing by now.
    expect(await start.publishedKeys('one.test')).toEqual([])
  })

  it('are read by replicas on both sides of a rollout, and sealed back by neither', async () => {
    const behind = await deployed('A', { A: 'three', B: 'four', C: 'two' })
    const ahead = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    const { kid } = await ahead.signingKey('one.test')
    const moved = await rows()
    expect((await behind.signingKey('one.test')).kid).toBe(kid)
    expect(await rows()).toEqual(moved)
  })

  it('are replaced each month, the next published a day before it is used', async () => {
    const { publishedKeys, signingKey } = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    const first = (await signingKey('one.test')).kid
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(start + 31 * DAY)
    expect((await signingKey('one.test')).kid).toBe(first)
    const [next] = kids(await publishedKeys('one.test'))
    expect(next).not.toBe(first)
  })

  it('are replaced before their time when somebody asks, a day after the next is published', async () => {
    const { describeKeys, publishedKeys, replaceKeys, signingKey } = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    await database.pool.query('delete from procedure_client_keys')
    const first = await signingKey('one.test')
    const other = await signingKey('two.test')
    expect(await replaceKeys(await db(), { tenant: 'one.test' })).toEqual([{ tenant: 'one.test', kid: first.kid }])
    expect(await describeKeys(await db(), 'one.test')).toMatchObject([{ kid: first.kid, signing: true, due: true }])
    // Once: asking again before anybody signs in asks for no more.
    await replaceKeys(await db(), { tenant: 'one.test' })
    expect((await signingKey('one.test')).kid).toBe(first.kid)
    const [next, ...before] = kids(await publishedKeys('one.test'))
    expect(before).toEqual([first.kid])
    expect((await signingKey('one.test')).kid).toBe(first.kid)
    expect(kids(await publishedKeys('one.test'))).toEqual([next, first.kid])
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + DAY + 60_000)
    expect((await signingKey('one.test')).kid).toBe(next)
    expect(kids(await publishedKeys('two.test'))).toEqual([other.kid])
  })

  it('never lose the one in use, however often they are asked to be replaced within the day', async () => {
    const { publishedKeys, replaceKeys, signingKey } = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    await database.pool.query('delete from procedure_client_keys')
    const { kid } = await signingKey('one.test')
    for (let times = 0; times < 5; times += 1) {
      await replaceKeys(await db(), { tenant: 'one.test' })
      expect((await signingKey('one.test')).kid, `asked ${times + 1} times`).toBe(kid)
      const published = kids(await publishedKeys('one.test'))
      expect(published).toContain(kid)
      expect(published.length).toBeLessThanOrEqual(3)
    }
  })

  it('are published for as long as anything they signed can be shown, and no longer', async () => {
    const { publishedKeys, signingKey, SIGNED_LASTS_DAYS } = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    await database.pool.query('delete from procedure_client_keys')
    vi.useFakeTimers({ toFake: ['Date'] })
    const began = Date.now()
    /** By the day each last signed something. */
    const signed = new Map<string, number>()
    for (let day = 0; day < 200; day += 1) {
      vi.setSystemTime(began + day * DAY)
      signed.set((await signingKey('one.test')).kid, day)
      const published = kids(await publishedKeys('one.test'))
      for (const [kid, last] of signed) if (day <= last + SIGNED_LASTS_DAYS) expect(published, `day ${day}, last used on day ${last}`).toContain(kid)
      expect(published.length).toBeLessThanOrEqual(5)
    }
    expect(signed.size).toBeGreaterThan(5)
  })

  it('are gone at once when they may have leaked, by whoever has the database and no secret', async () => {
    const service = await deployed('B', { A: 'three', B: 'four', C: 'five' })
    const leaked = await service.signingKey('one.test')
    const elsewhere = await service.signingKey('two.test')
    const laptop = await deployed('B', { B: 'development' })
    expect((await laptop.replaceKeys(await db(), { retire: true })).map((key) => key.tenant)).toEqual(
      expect.arrayContaining(['one.test', 'two.test'])
    )
    expect(await service.publishedKeys('one.test')).toEqual([])
    const fresh = await service.signingKey('one.test')
    expect(fresh.kid).not.toBe(leaked.kid)
    expect(kids(await service.publishedKeys('one.test'))).toEqual([fresh.kid])
    expect((await service.signingKey('two.test')).kid).not.toBe(elsewhere.kid)
  })
})
