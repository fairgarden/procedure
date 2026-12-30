import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import pg from 'pg'
import { afterAll, describe, expect, it } from 'vitest'
import { getConfig } from '@fairgarden/procedure/lib/config'
import { openConnection } from '@fairgarden/procedure/lib/db'

describe('the embedded database', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-embedded-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('gives each of several who ask at once their own answer', async () => {
    getConfig().dataDir = path.join(dir, 'several')
    const connection = await openConnection({ autoMigrate: false })
    const clients = Array.from({ length: 8 }, () => new pg.Client({ connectionString: `postgres://postgres:postgres@127.0.0.1:${getConfig().embeddedDatabasePort}/postgres?sslmode=disable` }))
    const times = Array.from({ length: 30 }, (_, time) => time)
    try {
      for (const client of clients) await client.connect()
      const asked = clients.map(async (client, nth) => {
        for (const time of times) {
          // With one value more than the one before it asks with.
          const values = Array.from({ length: nth + 1 }, (_, at) => `${nth} ${time} ${at}`)
          const { rows } = await client.query(`select ${values.map((_, at) => `$${at + 1}::text as v${at}`).join(', ')}`, values)
          expect(Object.values(rows[0])).toEqual(values)
          // What one of them does wrong is nobody else's either.
          if (nth === 3) await expect(client.query('select $1::int', ['three'])).rejects.toThrow(/invalid input syntax/)
        }
      })
      // The app itself, in a transaction that the others wait for.
      const own = async () => {
        for (const time of times) {
          await connection.database.transaction(async (tx) => {
            await new Promise((done) => setTimeout(done, 5))
            expect((await tx.execute(sql`select ${time}::int + 1 as next`)).rows).toEqual([{ next: time + 1 }])
          })
        }
      }
      await Promise.all([...asked, own()])
    } finally {
      await Promise.all(clients.map((client) => client.end()))
      await connection.close()
    }
  }, 30_000)

  it('says why it was not migrated, however often it is asked', async () => {
    getConfig().dataDir = dir
    const connection = await openConnection({ autoMigrate: true })
    const { describe: where } = connection
    // As one that ran a draft of a migration, which was edited afterwards.
    await connection.pool.query("update procedure_migrations set hash = 'a draft' where tag = '0000_init'")
    await connection.close()
    expect(where).toContain(dir)

    const reason = /0000_init changed after it was applied/
    await expect(openConnection({ autoMigrate: true })).rejects.toThrow(reason)
    await expect(openConnection({ autoMigrate: true })).rejects.toThrow(reason)
    // And nothing is left holding its port.
    const client = new pg.Client({ host: '127.0.0.1', port: getConfig().embeddedDatabasePort, user: 'postgres' })
    await expect(client.connect()).rejects.toThrow(/ECONNREFUSED/)
  })
})
