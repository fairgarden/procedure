import { env } from './config.ts'

/**
 * Whether a draft here can change what the organization keeps in its
 * repository, by proposing it there: the deployment is a GitHub App's (see
 * `github.ts`), and is the site itself. A preview shows a branch, and shares
 * its database with the site unless it is told that it has one of its own.
 */

/** Who made a change that came from the repository, which nobody did here. */
export const BY_REPOSITORY = 'repository'

/**
 * Whether this deployment says what is in force. A preview's migrations are
 * told the same way that it does: with `FG_MIGRATE=build`.
 */
export const speaksForSite = (): boolean => process.env.VERCEL_ENV !== 'preview' || process.env.FG_MIGRATE === 'build'

export const canPropose = (): boolean => speaksForSite() && Boolean(env('FG_PROCEDURE_GITHUB_APP_ID') && env('FG_PROCEDURE_GITHUB_APP_KEY'))
