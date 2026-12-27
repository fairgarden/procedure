import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll } from 'vitest'

/**
 * Run before every test file: should anything reach for the embedded
 * database without a test database set up — a config read too early, say —
 * it starts an empty one of its own in a temporary directory, never the
 * development database in .data/procedure.
 */
const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-test-'))
process.env.FG_PROCEDURE_DATA_DIR = dir
// Below 32768, from where the system gives them to whoever connects to something.
process.env.FG_PROCEDURE_EMBEDDED_DATABASE_PORT = String(26000 + (process.pid % 1000))
// Nor another file's S3, which goes when that file is done.
process.env.FG_PROCEDURE_EMBEDDED_S3_PORT = String(27000 + (process.pid % 1000))

afterAll(() => rmSync(dir, { recursive: true, force: true }))
