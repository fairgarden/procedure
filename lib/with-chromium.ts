import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type { NextConfig } from 'next'

/**
 * Has a deployment to Vercel bring a Chromium along, to print an agreement
 * with: a function there has none, and only the files its build gave it. The
 * build puts it in `.chromium/`, and it is traced into the routes that make a
 * PDF, and no others. Anywhere else it is installed: see `pdf.ts`.
 *
 * A function of the phase, like `with-opa.ts`, and listed for a monolith the
 * same way.
 */
const PRINTING = '/**/signed/*/pdf'
const BROUGHT = '.chromium'
const BROWSER = `./${BROUGHT}/*`

const MONOLITH_PLUGINS = Symbol.for('@fairgarden/monolith.plugins')

interface MonolithPlugin {
  name: string
  key: string
  options: string[]
  apply: (config: NextConfig) => NextConfig
}

type Phased = (phase: string, context?: { mount?: unknown }) => Promise<NextConfig>

const add = (config: NextConfig): NextConfig => {
  const traced = config.outputFileTracingIncludes ?? {}
  return { ...config, outputFileTracingIncludes: { ...traced, [PRINTING]: [...(traced[PRINTING] ?? []), BROWSER] } }
}

/** Beside whatever is being built, which a monolith is in place of this app. */
const bring = (cwd: string) => {
  const from = path.join(path.dirname(createRequire(import.meta.url).resolve('@sparticuz/chromium')), '../bin')
  const to = path.join(cwd, BROUGHT)
  if (existsSync(path.join(to, 'chromium.br'))) return
  mkdirSync(to, { recursive: true })
  cpSync(from, to, { recursive: true })
}

export const withChromium =
  (nextConfig: Phased): Phased =>
  async (phase, context) => {
    const config = (await nextConfig(phase, context)) as NextConfig & { [MONOLITH_PLUGINS]?: MonolithPlugin[] }
    if (phase === 'phase-production-build' && process.env.VERCEL && process.env.IS_NEXT_WORKER !== 'true' && process.env.FG_MONOLITH_SKIP_LINK !== '1') bring(process.cwd())
    const plugin: MonolithPlugin = { name: '@fairgarden/procedure/with-chromium', key: '', options: ['outputFileTracingIncludes'], apply: add }
    return { ...(context?.mount ? config : add(config)), [MONOLITH_PLUGINS]: [...(config[MONOLITH_PLUGINS] ?? []), plugin] } as NextConfig
  }
