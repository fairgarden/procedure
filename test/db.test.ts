import { afterEach, describe, expect, it, vi } from 'vitest'
import { openConnection } from '@fairgarden/procedure/lib/db'
import { useDatabase } from './helpers/database'

describe('the database', () => {
  // Not migrated: as a preview's is, when its build does not migrate it.
  useDatabase({ migrated: false })
  afterEach(() => vi.restoreAllMocks())

  it('says once why a query fails on a table it does not have, and still fails it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const connection = await openConnection({ autoMigrate: false })
    try {
      await expect(connection.pool.query('select * from procedure_nowhere')).rejects.toMatchObject({ code: '42P01' })
      await expect(connection.pool.query('select nowhere from pg_class')).rejects.toMatchObject({ code: '42703' })
      const hints = logged.mock.calls.filter(([message]) => /has not been migrated/.test(String(message)))
      expect(hints).toHaveLength(1)
      expect(String(hints[0][0])).toMatch(/^\[procedure\] .*Postgres 42P01.*pnpm dist env preview-migrations on/)
    } finally {
      await connection.close()
    }
  })

  it('says nothing of any other error', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const connection = await openConnection({ autoMigrate: false })
    try {
      await expect(connection.pool.query('select 1/0')).rejects.toMatchObject({ code: '22012' })
      expect(logged).not.toHaveBeenCalled()
    } finally {
      await connection.close()
    }
  })
})
