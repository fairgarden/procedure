import { spawnSync } from 'node:child_process'
import config from '../playwright.config.ts'

/**
 * Makes the build that the browser tests are served, with what their first
 * server is told, and serves nothing. CI makes it once for all of its parts,
 * which have `E2E_SKIP_BUILD=1`.
 */

const servers = [config.webServer ?? []].flat()
const { env } = servers.find(({ command }) => command === 'node e2e/serve.ts')!
const { status } = spawnSync('node', ['e2e/serve.ts'], { stdio: 'inherit', env: { ...process.env, ...env, E2E_ONLY_BUILD: '1' } })
process.exit(status ?? 1)
