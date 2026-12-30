import { describe, expect, it } from 'vitest'
import { declaredMigrations, migrate, rollback } from '@fairgarden/distribution/migrations'
import { ROOT, useDatabase } from './helpers/database'

/** Migration 0022: what was told before a meeting had an id has one afterwards, and nothing else about it changes. */
describe('which meeting it was, of what was told before anybody said so', () => {
  const database = useDatabase()
  const migrations = declaredMigrations(ROOT)!
  const all = async (query: string, values?: unknown[]) => (await database.pool.query(query, values)).rows
  const minutes = (id: string) => `https://meetings.elm.example/meetings/${id}/minutes`
  const spec = (heldOn: string, id: string, more: object = {}) => ({ body: 'membership', heldOn, minutes: minutes(id), ...more })

  it('is by the address of its minutes, or else by its day', async () => {
    await rollback(database.pool, migrations.directory, migrations, { to: '0021_votes_on_words' })
    // Nobody’s draft: only what is written of the votes is looked at here.
    await all("set session_replication_role = 'replica'")
    const before = { heldOn: '2026-11-03', minutes: minutes('k2'), recordedBy: 'service:meetings', revision: 1, inFavor: 9, was: null }
    const byHand = { heldOn: '2026-11-02', minutes: null, recordedBy: 'ana', revision: null, inFavor: 8, was: before }
    const vote = (commit: string, by: string, address: string | null, was: object | null) =>
      all('insert into procedure_votes (tenant, draft, commit, held_on, in_favor, against, abstained, entitled, minutes, recorded_by, revision, was) values ($1, $2, $3, $4, 9, 2, 1, 20, $5, $6, 1, $7)', ['elm.example', 'one', commit, '2026-12-01', address, by, was])
    await vote('told', 'service:meetings', minutes('k3'), byHand)
    await vote('elsewhere', 'service:meetings', 'https://elsewhere.example/december', null)
    await vote('by-hand', 'ana', minutes('k3'), null)
    const corrected = { corrected: { heldOn: '2026-12-08', minutes: minutes('k4'), vote: { adopted: true } } }
    await all('insert into procedure_decisions (tenant, uid, revision, spec, was, approved) values ($1, $2, 2, $3, $4, $5)', [
      'elm.example',
      'd-1',
      spec('2026-12-01', 'k3', corrected),
      JSON.stringify([{ revision: 1, spec: spec('2026-12-01', 'k3'), draft: null, version: null, commit: null }]),
      { heldOn: '2026-12-08', minutes: minutes('k4'), revision: 1 },
    ])
    const votes = () => all('select commit, recorded_by, held_on::text, in_favor, was from procedure_votes order by commit')
    const had = await votes()

    await migrate(database.pool, migrations.directory, migrations)
    const of = (id: string, day: string) => ({ id, startedAt: `${day}T12:00:00.000Z` })
    expect(await all('select commit, meeting, came_after from procedure_votes order by commit')).toEqual([
      { commit: 'by-hand', meeting: null, came_after: [] },
      { commit: 'elsewhere', meeting: of('held-on-2026-12-01', '2026-12-01'), came_after: [] },
      { commit: 'told', meeting: of('k3', '2026-12-01'), came_after: [] },
    ])
    const [{ was }] = await all("select was from procedure_votes where commit = 'told'")
    expect(was).toEqual({ ...byHand, meeting: null, after: [], was: { ...before, meeting: of('k2', '2026-11-03'), after: [] } })
    const [decision] = await all('select spec, was, approved from procedure_decisions')
    const first = { ...spec('2026-12-01', 'k3'), meeting: of('k3', '2026-12-01') }
    expect(decision).toMatchObject({ spec: { ...first, corrected: { ...corrected.corrected, meeting: of('k4', '2026-12-08') } }, was: [{ revision: 1, spec: first }], approved: { revision: 1, meeting: of('k4', '2026-12-08') } })

    // The way back is there on a connection of its own as well, with nothing left over from the way here.
    await all('discard temp')
    await rollback(database.pool, migrations.directory, migrations, { to: '0021_votes_on_words' })
    expect((await votes()).map(({ was: _, ...one }) => one)).toEqual(had.map(({ was: _, ...one }) => one))
    expect(await all("select commit, told_on::text from procedure_votes order by commit")).toEqual([
      { commit: 'by-hand', told_on: null },
      { commit: 'elsewhere', told_on: '2026-12-01' },
      { commit: 'told', told_on: '2026-12-01' },
    ])
    await migrate(database.pool, migrations.directory, migrations)
  })
})
