import { existsSync } from 'node:fs'
import path from 'node:path'
import type { NextConfig } from 'next'
import { buildFolder, buildRules, organizationOf } from './built.ts'
import { bringOpa } from './handbook/opa.ts'

/**
 * Has a deployment bring the opa CLI along: this service compiles policies as
 * people save them, wherever it runs, and a serverless function has only the
 * files its build gave it. The build puts it in `.opa/`, and it is traced into
 * the functions that save a draft or build the policy for another service, and
 * no others, since it is most of what a function may weigh.
 *
 * The documents an organization keeps in its repository are read and compiled
 * then too, with that opa, into `.handbook/`: see `built.ts`. Every function
 * can read them, as any page may put them in force, and run what is. So are
 * procedure's own checks of whether policies agree with one another.
 *
 * Goes outermost, as it returns a function of the phase.
 */

/**
 * What compiles, wherever this is mounted: a draft's pages, in their actions;
 * what `deliveries.ts` and `countersigning.ts` answer; and the page of a policy,
 * where one that binds somebody is signed, an organization's own or another's.
 */
const COMPILING = ['/**/drafts/**', '/**/policybundles/**', '/**/policydeliveries/**', '/**/signatures/**', '/**/policies/[[]policy[]]']
const BINARY = './.opa/*'
const BUILT_WITH = './.handbook/*'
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
    outputFileTracingIncludes: {
      ...traced,
      ...Object.fromEntries(COMPILING.map((route) => [route, [...(traced[route] ?? []), BINARY]])),
      '/**': [...(traced['/**'] ?? []), BUILT_WITH],
    },
    outputFileTracingExcludes: { ...kept, '/**': [...(kept['/**'] ?? []), ...fetched(process.cwd())] },
  }
}

export const withOpa =
  (nextConfig: Phased): Phased =>
  async (phase, context) => {
    const config = (await nextConfig(phase, context)) as NextConfig & { [MONOLITH_PLUGINS]?: MonolithPlugin[] }
    // Once, by the build itself: a worker it starts reads the config again, and the monolith's CLI only to learn which apps there are.
    const isFirst = process.env.IS_NEXT_WORKER !== 'true' && process.env.FG_MONOLITH_SKIP_LINK !== '1'
    // While developing, only procedure's own checks: the documents are read as they are asked for.
    if (phase === 'phase-development-server' && isFirst) {
      // Nothing is stopped by what they find, so the app isn't by their not being there.
      await buildRules(process.cwd()).catch((error: unknown) => console.warn('Whether policies agree with one another is not checked: the checks could not be compiled.', error))
    }
    if (phase === 'phase-production-build' && isFirst) {
      await bringOpa(process.cwd())
      const built = await buildFolder(process.cwd())
      await buildRules(process.cwd())
      const names = built.organizations.map(({ handbook, follows }) => [handbook.organization.name, ...follows.map(({ name }) => `following ${name}`)].join(', '))
      if (built.folder) console.log(`Compiled the documents in ${path.relative(process.cwd(), built.folder)}: ${names.join('; ')}`)
      const tenant = process.env.FG_TENANT?.trim()
      if (tenant && built.organizations.length > 0 && !organizationOf(built, tenant)) {
        const named = built.organizations.flatMap(({ tenants }) => tenants ?? [])
        console.warn(`None of the documents in ${path.relative(process.cwd(), built.folder!)} are for FG_TENANT, ${tenant}: they are for ${named.join(', ')}. Name it among an organization's \`tenants\`, or its site shows none of them.`)
      }
    }
    const plugin: MonolithPlugin = { name: '@fairgarden/procedure/with-opa', key: '', options: ['outputFileTracingIncludes', 'outputFileTracingExcludes'], apply: add }
    return {
      ...(context?.mount ? config : add(config)),
      [MONOLITH_PLUGINS]: [...(config[MONOLITH_PLUGINS] ?? []), plugin],
    } as NextConfig
  }
