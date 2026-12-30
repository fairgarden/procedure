import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { getConfig } from './config.ts'
import { declaredMigrations, migrate, type Migrations } from '@fairgarden/distribution/migrations'
import * as schema from './schema.ts'

/**
 * The database, through Drizzle over node-postgres.
 *
 * Any Postgres works — Neon on Vercel, a container, a managed instance — by
 * setting `FG_PROCEDURE_DATABASE_URL` (or `DATABASE_URL`, which Neon's Vercel
 * integration sets). Without one, development starts PGlite, which is
 * Postgres compiled to WebAssembly, behind a local Postgres socket, so the
 * app still talks to it through `pg` and `pnpm dev` needs nothing installed.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type Database = NodePgDatabase<typeof schema>
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
/** Either; take this in a helper that may run inside a transaction. */
export type Executor = Database | Transaction

export interface Connection {
  pool: pg.Pool
  database: Database
  /** Where it connected, with any password removed, for messages. */
  describe: string
  close(): Promise<void>
}

// Kept on globalThis: Next bundles API routes and pages separately and reloads
// modules in development, but they all share the process.
const KEY = Symbol.for('@fairgarden/procedure/db')
type Holder = { [KEY]?: Promise<Connection> }

/** The shared connection for request handlers. */
export const connection = (): Promise<Connection> => {
  const holder = globalThis as Holder
  holder[KEY] ??= openConnection({ autoMigrate: true }).catch((error: unknown) => {
    delete holder[KEY]
    throw error
  })
  return holder[KEY]
}

export const db = async (): Promise<Database> => (await connection()).database

/** Postgres's codes for a table, and a column, that is not there. */
const MISSING = new Set(['42P01', '42703'])

/**
 * Say once, beside the error, when a query fails because the database is
 * behind this release: a deployment whose build did not migrate it — a
 * preview, unless told to — otherwise fails with only Postgres's word for it.
 * Each client's queries are watched as the pool makes it; what they reject
 * with still reaches whoever asked.
 */
const explainMissing = (pool: pg.Pool): void => {
  let said = false
  const explain = (error: unknown) => {
    const code = (error as { code?: unknown } | undefined)?.code
    if (said || typeof code !== 'string' || !MISSING.has(code)) return
    said = true
    console.error(
      `[procedure] The database has no table or column this release uses (Postgres ${code}): it has not been migrated ` +
        'to this release. Run its migrations (`pnpm dist migrate`, or `pnpm db:migrate` in the app). A preview build ' +
        'runs them only with FG_MIGRATE=build, which `pnpm dist env preview-migrations on` sets once each preview has ' +
        'a database of its own.'
    )
  }
  pool.on('connect', (client) => {
    const query = client.query.bind(client) as (...args: unknown[]) => unknown
    client.query = ((...args: unknown[]) => {
      // The pool's own query passes a callback; drizzle's transactions await.
      const callback = args.at(-1)
      if (typeof callback === 'function') {
        args[args.length - 1] = (error: unknown, ...rest: unknown[]) => {
          if (error) explain(error)
          return callback(error, ...rest)
        }
      }
      const result = query(...args)
      if (typeof (result as Promise<unknown> | undefined)?.then === 'function') (result as Promise<unknown>).then(undefined, explain)
      return result
    }) as unknown as typeof client.query
  })
}

/**
 * Connect, starting the embedded database when there is no other.
 *
 * `autoMigrate` applies pending migrations to the embedded database only. A
 * real one is migrated by the build that deploys it (`fg-dist migrate`), or
 * by hand with `pnpm db:migrate` — never at start-up, so a deployment never
 * changes its schema by surprise and a rollback is not undone by the next
 * cold start.
 */
export const openConnection = async ({
  autoMigrate,
}: {
  autoMigrate: boolean
}): Promise<Connection> => {
  const config = getConfig()
  const embedded = config.databaseUrl ? undefined : await startEmbedded(config.dataDir, config.embeddedDatabasePort)
  const connectionString = config.databaseUrl ?? embedded!.url

  const pool = new pg.Pool({
    connectionString,
    // The embedded server runs every connection through one Postgres session,
    // so more than one from a process could interleave their statements.
    max: embedded ? 1 : Number(process.env.FG_PROCEDURE_DATABASE_POOL_SIZE ?? 5),
    // Serverless instances freeze between requests; do not sit on
    // connections a pooler like Neon's would rather hand to someone else.
    idleTimeoutMillis: 5_000,
    // Waiting longer than this for a connection is a bug, not load.
    connectionTimeoutMillis: 15_000,
  })
  pool.on('error', (error) => console.error('[procedure] idle database client failed', error))
  explainMissing(pool)

  if (embedded && autoMigrate) {
    const migrations = findMigrations()
    if (migrations) {
      const applied = await migrate(pool, migrations.directory, migrations).catch(async (error: unknown) => {
        // Closed again, so that whoever asks next is told this too, rather
        // than that the database it left open could not be started.
        await pool.end()
        await embedded.stop()
        throw error
      })
      if (applied.length > 0) console.info(`[procedure] applied ${applied.join(', ')}`)
    } else {
      console.warn('[procedure] could not find drizzle/ to migrate the embedded database; run pnpm db:migrate')
    }
  }

  const describe = embedded
    ? `embedded database in ${config.dataDir} (${embedded.url})`
    : connectionString.replace(/\/\/[^@/]*@/, '//***@')

  return {
    pool,
    database: drizzle({ client: pool, schema }),
    describe,
    async close() {
      await pool.end()
      await embedded?.stop()
    },
  }
}

/**
 * The migrations folder, for migrating the embedded database from a dev
 * server. Found from the working directory, which is this app's own or a
 * monolith's that depends on it; `FG_PROCEDURE_MIGRATIONS_DIR` overrides.
 */
const findMigrations = (): Migrations | undefined => {
  const cwd = process.cwd()
  // Development only: never traced into a build.
  const candidates = [
    process.env.FG_PROCEDURE_MIGRATIONS_DIR,
    path.join(/* turbopackIgnore: true */ cwd, 'node_modules', '@fairgarden', 'procedure', 'drizzle'),
    path.join(/* turbopackIgnore: true */ cwd, 'drizzle'),
  ]
  const found = candidates.find((candidate) => {
    if (!candidate || !existsSync(path.join(candidate, 'meta', '_journal.json'))) return false
    try {
      const pkg = JSON.parse(readFileSync(path.join(candidate, '..', 'package.json'), 'utf8'))
      return pkg.name === '@fairgarden/procedure'
    } catch {
      return false
    }
  })
  // Its journal table and lock are declared beside it, in package.json.
  const declared = found ? declaredMigrations(path.dirname(found)) : undefined
  return declared && { ...declared, directory: found! }
}

interface Embedded {
  url: string
  stop(): Promise<void>
}

const canConnect = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What the socket server asks of PGlite, that is seen to here. */
interface Served {
  isInTransaction(): boolean
  exec(statement: string): Promise<unknown>
  execProtocolRawStream(message: Uint8Array, options: unknown): Promise<void>
}

/** The messages of Postgres's protocol that a query is asked with, one after the other: parse, bind, describe, execute, close and flush. */
const ASKS = new Set([...'PBDECH'].map((type) => type.charCodeAt(0)))
/** That it is asked, and is over: sync, or a query that is one message. */
const IS_OVER = new Set([...'SQ'].map((type) => type.charCodeAt(0)))

/**
 * One whole query at a time. The socket server takes the next message from
 * whichever connection has waited longest, and stays with one only while that
 * is in a transaction. Two that waited for the same transaction would so be
 * served in turns, and each get what the other asked for: the app and the
 * CLI beside it, or the browser tests. So a query under way counts as a
 * transaction.
 */
const queryByQuery = <Lite extends Served>(pglite: Lite): Lite => {
  let isUnderWay = false
  const [isInTransaction, exec, run] = [pglite.isInTransaction.bind(pglite), pglite.exec.bind(pglite), pglite.execProtocolRawStream.bind(pglite)]
  pglite.isInTransaction = () => isUnderWay || isInTransaction()
  pglite.execProtocolRawStream = (message, options) => {
    isUnderWay = ASKS.has(message[0]) || (isUnderWay && !IS_OVER.has(message[0]))
    return run(message, options)
  }
  // The server rolls back what a connection left when it is gone.
  pglite.exec = (statement) => {
    isUnderWay = false
    return exec(statement)
  }
  return pglite
}

/**
 * Serve the embedded database on a local port, or find it already served.
 *
 * PGlite corrupts its files if two processes open them, so whoever holds the
 * lock file serves it and everyone else — the other half of a dev server, the
 * CLI, drizzle-kit studio — connects to that port.
 */
const startEmbedded = async (dataDir: string, port: number): Promise<Embedded> => {
  if (process.env.VERCEL) {
    throw new Error(
      'No database configured. Set FG_PROCEDURE_DATABASE_URL, or connect Neon, which sets DATABASE_URL.'
    )
  }
  const url = `postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`
  const idle: Embedded = { url, stop: async () => undefined }

  mkdirSync(dataDir, { recursive: true })
  const lock = path.join(dataDir, 'fg-embedded.lock')

  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx' })
    } catch {
      const owner = Number(readFileSync(lock, 'utf8'))
      if (owner !== process.pid && isAlive(owner)) {
        if (await canConnect(port)) return idle
        await sleep(100)
        continue
      }
      rmSync(lock, { force: true })
      continue
    }

    const release = () => {
      try {
        if (readFileSync(lock, 'utf8') === String(process.pid)) rmSync(lock, { force: true })
      } catch {
        // already gone
      }
    }
    process.once('exit', release)

    try {
      // Left out of the bundle and of a deployment's traced files: both are
      // for development only, and PGlite finds its WebAssembly relative to
      // itself. Joined at runtime so file tracing cannot follow them.
      const pgliteSpecifier = ['@electric-sql', 'pglite'].join('/')
      const socketSpecifier = ['@electric-sql', 'pglite-socket'].join('/')
      const { PGlite } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pgliteSpecifier)
      const { PGLiteSocketServer } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ socketSpecifier)
      const pglite = await PGlite.create(dataDir)
      const server = new PGLiteSocketServer({ db: queryByQuery(pglite), port, host: '127.0.0.1', maxConnections: 16 })
      await server.start()
      console.info(`[procedure] serving the embedded database in ${dataDir} on 127.0.0.1:${port}`)
      return {
        url,
        async stop() {
          await server.stop()
          await pglite.close()
          release()
          process.removeListener('exit', release)
        },
      }
    } catch (error) {
      release()
      throw new Error(
        'Could not start the embedded database. Set FG_PROCEDURE_DATABASE_URL to use your own Postgres.',
        { cause: error }
      )
    }
  }
  throw new Error(`The embedded database in ${dataDir} is locked but not being served on port ${port}`)
}
