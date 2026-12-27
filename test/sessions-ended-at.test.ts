import { describe, expect, it } from 'vitest'
import { declaredMigrations, migrate, rollback } from '@fairgarden/distribution/migrations'
import { ROOT, useDatabase } from './helpers/database'

/** Migration 0015: whoever had their sessions ended by the release before still has, and the other way round. */
describe('the list of what is over, where there was a column', () => {
  const database = useDatabase()
  const migrations = declaredMigrations(ROOT)!
  const all = async (query: string) => (await database.pool.query(query)).rows

  it('has whoever is still to be kept out, and gives them back', async () => {
    await rollback(database.pool, migrations.directory, migrations, { to: '0014_comments' })
    await database.pool.query(`insert into procedure_people (tenant, sub, name, member, sessions_ended_at) values
      ('elm.example', 'ana', 'Ana', false, now() - interval '1 hour'),
      ('elm.example', 'ben', 'Ben', true, now() - interval '2 days'),
      ('elm.example', 'cas', 'Cas', true, null)`)
    const [{ was }] = await all("select sessions_ended_at as was from procedure_people where sub = 'ana'")
    await migrate(database.pool, migrations.directory, migrations)
    // A session from two days ago is over by itself.
    expect(await all('select tenant, kind, id, before, until from procedure_revocations')).toEqual([
      { tenant: 'elm.example', kind: 'begun', id: 'ana', before: was, until: new Date(was.getTime() + 13 * 3_600_000) },
    ])
    expect(await all('select sub, name, told, forget_at from procedure_people order by sub')).toEqual(
      ['Ana', 'Ben', 'Cas'].map((name) => ({ sub: name.toLowerCase(), name, told: {}, forget_at: null }))
    )

    await database.pool.query("update procedure_people set sessions_ended_at = null")
    await database.pool.query(`insert into procedure_revocations (tenant, kind, id, before, until) values
      ('elm.example', 'told', 'cas', now() - interval '1 hour', now() + interval '1 hour'),
      ('elm.example', 'session', 'ben', null, now() + interval '1 hour'),
      ('oak.example', 'told', 'ben', now(), now() + interval '1 hour')`)
    await database.pool.query("insert into procedure_people (tenant, sub, name, forget_at) values ('elm.example', 'dee', 'Dee', now() + interval '1 hour')")
    // One the release before let in, having been put back without this: a member, whatever else the row says.
    await database.pool.query("insert into procedure_people (tenant, sub, name, member, forget_at) values ('elm.example', 'eli', 'Eli', true, now() - interval '1 hour')")
    await rollback(database.pool, migrations.directory, migrations, { to: '0014_comments' })
    const people = await all('select sub, sessions_ended_at as ended from procedure_people order by sub')
    expect(people).toEqual([{ sub: 'ana', ended: was }, { sub: 'ben', ended: null }, { sub: 'cas', ended: expect.any(Date) }, { sub: 'eli', ended: null }])
    // By the id service's clock it was an hour ago; the release before goes by this one, and knows only that it is over by now.
    expect(Date.now() - people[2].ended.getTime()).toBeLessThan(60_000)
  })
})
