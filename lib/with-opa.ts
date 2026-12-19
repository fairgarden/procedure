import { existsSync } from 'node:fs'
import path from 'node:path'
import type { NextConfig } from 'next'
import { buildFolder } from './built.ts'
import { bringOpa } from './handbook/opa.ts'

/**
 * Has a deployment bring the opa CLI along: this service compiles policies as
 * people save them, wherever it runs, and a serverless function has only the
 * files its build gave it. The build puts it in `.opa/`, and it is traced into
 * the functions that save a draft, and no others, since it is most of what a
 * function may weigh.
 *
 * The documents an organization keeps in its repository are compiled then
 * too, with that opa, into `.handbook/`: see `built.ts`. Every function can
 * read them, as any page or answer may run what is in force.
 *
 * Goes outermost, as it returns a function of the phase.
 */

/** The pages whose actions compile: a draft's, wherever this is mounted. */
const COMPILING = '/**/drafts/**'
const BINARY = './.opa/*'
const BUILT_BUNDLES = './.handbook/*'
/**
 * Where `@fairgarden/policy` keeps the one it fetched: this machine's, for
 * building with. Inside a distribution that can be its root's too, two folders
 * up; on its own, there is nothing there, and Next refuses a path outside the
 * project.
 */
const fetched = (cwd: string): string[] => [
  './node_modules/.cache/**',
  ...(existsSync(path.resolve(/* turbopackIgnore: true */ cwd, '../../pnpm-workspace.yaml')) ? ['../../node_modules/.cache/**'] : []),
]

/**
 * Where a config plugin lists itself, for a monolith to bring it along with the
 * app that uses it. `@fairgarden/monolith` defines the same symbol, and this
 * shape, in its `src/plugins.ts`, with no import between them: a change to the
 * contract must be made to both.
 */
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
  const kept = config.outputFileTracingExcludes ?? {}
  return {
    ...config,
    outputFileTracingIncludes: { ...traced, [COMPILING]: [...(traced[COMPILING] ?? []), BINARY], '/**': [...(traced['/**'] ?? []), BUILT_BUNDLES] },
    outputFileTracingExcludes: { ...kept, '/**': [...(kept['/**'] ?? []), ...fetched(process.cwd())] },
  }
}

export const withOpa =
  (nextConfig: Phased): Phased =>
  async (phase, context) => {
    const config = (await nextConfig(phase, context)) as NextConfig & { [MONOLITH_PLUGINS]?: MonolithPlugin[] }
    // Once, by the build itself: a worker it starts reads the config again, and the monolith's CLI only to learn which apps there are.
    if (phase === 'phase-production-build' && process.env.IS_NEXT_WORKER !== 'true' && process.env.FG_MONOLITH_SKIP_LINK !== '1') {
      await bringOpa(process.cwd())
      const built = await buildFolder(process.cwd())
      if (built) console.log(`Compiled the documents in ${path.relative(process.cwd(), built.folder)}, revision ${built.revision}`)
    }
    const plugin: MonolithPlugin = { name: '@fairgarden/procedure/with-opa', key: '', options: ['outputFileTracingIncludes', 'outputFileTracingExcludes'], apply: add }
    return {
      ...(context?.mount ? config : add(config)),
      [MONOLITH_PLUGINS]: [...(config[MONOLITH_PLUGINS] ?? []), plugin],
    } as NextConfig
  }
