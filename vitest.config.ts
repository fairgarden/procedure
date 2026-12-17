import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Unit tests: test/**/*.test.ts. The browser tests are Playwright's, in e2e/.
export default defineConfig({
  resolve: {
    alias: { '@fairgarden/procedure': path.resolve(import.meta.dirname) },
  },
  test: {
    include: ['test/**/*.test.ts'],
    // Never the development database, whatever a test gets wrong.
    setupFiles: ['test/helpers/isolate.ts'],
    environment: 'node',
    // Transformed, as in a distribution, where it is the workspace's source:
    // its published build imports `next/link` without an extension, which
    // Node's own ESM resolution cannot find.
    server: { deps: { inline: ['@fairgarden/monolith'] } },
    // Each file gets its own process, so its own database and config.
    pool: 'forks',
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
