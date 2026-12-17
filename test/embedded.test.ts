import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { afterAll, describe, expect, it } from 'vitest'
import { getConfig } from '@fairgarden/procedure/lib/config'
import { openConnection } from '@fairgarden/procedure/lib/db'

describe('the embedded database', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-embedded-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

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
