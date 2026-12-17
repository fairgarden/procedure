import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests, run against a production build that signs in with a mock id
 * service (e2e/mock-id.ts) and compiles policies with the opa its build brought
 * along. Nothing outside this repository is needed: `pnpm test:e2e`.
 */

const PROCEDURE = 'http://localhost:3140'
const MOCK_ID = 'http://localhost:3141'

export default defineConfig({
  testDir: 'e2e',
  // One group's documents, written from nothing by one test after another.
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: PROCEDURE, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/mock-id.ts',
      url: `${MOCK_ID}/health`,
      env: { MOCK_ID_PORT: '3141', PROCEDURE_URL: PROCEDURE },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node e2e/serve.ts',
      url: PROCEDURE,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: {
        // One tenant, so nothing has a tenant in its path.
        FG_TENANT: 'localhost',
        // What it goes by, built in: the id service here would say something else.
        FG_BRAND_DIR: 'e2e/brand',
        FG_PROCEDURE_ID_URL: MOCK_ID,
        FG_PROCEDURE_URL: PROCEDURE,
        FG_PROCEDURE_SECRET: 'e2e-session-secret',
        FG_PROCEDURE_OFFICERS: 'ana-1@example.com,sam-1@example.com',
        FG_PROCEDURE_API_TOKEN: 'e2e-api-token',
        FG_PROCEDURE_DATA_DIR: 'e2e/.data',
        FG_PROCEDURE_EMBEDDED_DATABASE_PORT: '54430',
        FG_PROCEDURE_EMBEDDED_S3_PORT: '54431',
      },
    },
  ],
})
