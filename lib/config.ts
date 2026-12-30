import { createHash } from 'node:crypto'
import path from 'node:path'
import { secretsOf } from '@fairgarden/distribution/secrets'
import type { SealingSecrets } from './sealing.ts'

/**
 * What the procedure service is told by its environment. Read on first use, so
 * a build does not need it. Loaded natively by the CLI too, so it keeps to
 * syntax Node can strip.
 */

const PACKAGE_NAME = '@fairgarden/procedure'

export interface Config {
  /** The monolith mount point, or `''` when running on its own. */
  mount: string
  /** Who it is to the id service, which it proves with a key of its own: see `client-keys.ts`. */
  clientId: string
  /**
   * `FG_PROCEDURE_SECRET`, the one in use and the ones either side of it: what
   * the keys in the database are encrypted with, see `sealing.ts`, and the
   * session cookie's keys are made from.
   */
  secrets: SealingSecrets
  /** `FG_OPERATOR_TOKEN`: what whoever runs the deployment has it do something with, once. See `operator.ts`. */
  operatorToken: string | undefined
  /**
   * Encrypt the session cookie: the first seals, and every one opens, so
   * rotating the secret signs nobody out.
   */
  sessionKeys: Uint8Array[]
  databaseUrl: string | undefined
  dataDir: string
  embeddedDatabasePort: number
  /**
   * Where each compiled policy is kept: Vercel Blob when the deployment has a
   * store, else a bucket on S3, else an embedded S3 in development.
   */
  storage: { blob: boolean; s3: S3Settings | undefined; embeddedPort: number }
  /** `FG_PROCEDURE_API_TOKEN`: what a service sends to ask a policy something. */
  apiToken: string | undefined
}

/** A bucket on S3, or on anything that speaks it. */
export interface S3Settings {
  bucket: string
  /** Absent for AWS itself. */
  endpoint: string | undefined
  region: string
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
}

/** The environment says something that cannot be, in words for whoever set it. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

export const env = (name: string): string | undefined => process.env[name]?.trim() || undefined
export const trimSlash = (value: string) => value.replace(/\/+$/, '')

/** One app a monolith mounts, as `MONOLITH_APPS` describes it. */
export interface MountedApp {
  mount: string
  /** Whether its routes sit under a tenant segment, so a preview has the tenant after its mount. */
  tenant?: boolean
  /** What its package.json says for the others: here, whether it runs the policy, and takes each version of it. */
  fairgarden?: { policyDeliveries?: boolean }
}

/**
 * Where a monolith mounted each app it serves, this one included, and
 * whether each serves many tenants; empty on its own. Written out in full:
 * a monolith passes these through its `env` config, which Next substitutes
 * only for a literal member access.
 */
export const mountedApps = (): Record<string, MountedApp> => {
  try {
    const apps = JSON.parse(process.env.MONOLITH_APPS ?? '{}') as Record<string, MountedApp>
    const mounts = JSON.parse(process.env.MONOLITH_MOUNTS ?? '{}') as Record<string, string>
    for (const [pkg, mount] of Object.entries(mounts)) apps[pkg] ??= { mount }
    return apps
  } catch {
    return {}
  }
}

export const ID_PACKAGE = '@fairgarden/id'
export const MEMBERS_PACKAGE = '@fairgarden/members'
export const DELIVERY_PACKAGE = '@fairgarden/delivery'

/**
 * The public URL before any mount, for a deployment serving one tenant:
 * `FG_PROCEDURE_URL`, else the Vercel deployment's domain, else localhost.
 * Serving many, each site's is the one its request came to.
 */
export const publicUrl = (): string => {
  const configured = env('FG_PROCEDURE_URL')
  if (configured) return trimSlash(configured)
  const production = env('VERCEL_PROJECT_PRODUCTION_URL')
  if (env('VERCEL_ENV') === 'production' && production) return `https://${production}`
  const deployment = env('VERCEL_URL')
  if (deployment) return `https://${deployment}`
  return `http://localhost:${env('PORT') ?? '3040'}`
}

/**
 * Whether this is a preview: a deployment of what is still being worked on,
 * beside the one that people use, and often on the same database as that.
 */
export const isPreview = (): boolean => env('VERCEL_ENV') === 'preview'

export const isLocal = (url: string): boolean => /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)

export const isLocalHost = (hostname: string): boolean =>
  hostname === 'localhost' ||
  hostname.endsWith('.localhost') ||
  hostname === '127.0.0.1' ||
  hostname === '[::1]'

/**
 * Whether a host is one of this deployment's own, for a request that has its
 * tenant in the path: what is under it is where that tenant's id service and the
 * other apps are taken to be, so it is not for whoever asks to say. Vercel lets
 * nothing through but what is the project's.
 */
export const isOwnHost = (host: string): boolean => {
  const { hostname } = new URL(`http://${host}`)
  return isLocalHost(hostname) || env('VERCEL_ENV') !== undefined || hostname === new URL(publicUrl()).hostname
}

/**
 * Scheme, host and port of the site a request came to. Which port, and whether
 * it was https, is only what whoever sent it says, and what a site is called is
 * signed and kept: so anywhere but on a computer it is being worked on, that is
 * https on the usual port, unless `FG_PROCEDURE_URL` is somewhere else.
 */
export const originAt = (host: string, scheme: string): string => {
  const { hostname } = new URL(`http://${host}`)
  if (isLocalHost(hostname) || process.env.NODE_ENV === 'development') return `${scheme}://${host}`
  const known = new URL(publicUrl())
  return isLocalHost(known.hostname) ? `https://${hostname}` : `${known.protocol}//${hostname}${known.port ? `:${known.port}` : ''}`
}

const s3Settings = (): S3Settings | undefined => {
  const bucket = env('FG_PROCEDURE_S3_BUCKET')
  if (!bucket) return undefined
  // One pair or the other whole: a token belongs to the keys it came with.
  const own = env('FG_PROCEDURE_S3_ACCESS_KEY_ID') ?? env('FG_PROCEDURE_S3_SECRET_ACCESS_KEY')
  const accessKeyId = own ? env('FG_PROCEDURE_S3_ACCESS_KEY_ID') : env('AWS_ACCESS_KEY_ID')
  const secretAccessKey = own ? env('FG_PROCEDURE_S3_SECRET_ACCESS_KEY') : env('AWS_SECRET_ACCESS_KEY')
  const sessionToken = own ? undefined : env('AWS_SESSION_TOKEN')
  if (!accessKeyId || !secretAccessKey) {
    throw new ConfigError(
      'FG_PROCEDURE_S3_BUCKET needs FG_PROCEDURE_S3_ACCESS_KEY_ID and FG_PROCEDURE_S3_SECRET_ACCESS_KEY'
    )
  }
  const endpoint = env('FG_PROCEDURE_S3_ENDPOINT')
  return {
    bucket,
    endpoint: endpoint ? trimSlash(endpoint) : undefined,
    region: env('FG_PROCEDURE_S3_REGION') ?? env('AWS_REGION') ?? 'us-east-1',
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
  }
}

let cached: Config | undefined

/**
 * What the whole deployment is told, whichever site a request is for. Where
 * a site is, and the id service it signs in with, are the request's: see
 * `site.ts`.
 */
export const getConfig = (): Config => {
  if (cached) return cached
  const mounted = mountedApps()
  const mount = mounted[PACKAGE_NAME]?.mount ?? ''

  // From its slots once rotated, or as set by hand.
  const { current, ...others } = secretsOf('FG_PROCEDURE_SECRET')
  if (current === undefined && !isLocal(publicUrl())) throw new Error('Set FG_PROCEDURE_SECRET to a long random value.')
  const secrets = { current: current ?? 'local development only', ...others }

  cached = {
    mount,
    clientId: env('FG_PROCEDURE_CLIENT_ID') ?? 'procedure',
    secrets,
    operatorToken: env('FG_OPERATOR_TOKEN'),
    sessionKeys: [secrets.current, ...secrets.retired, ...secrets.upcoming].map((secret) =>
      createHash('sha256').update(secret).digest()
    ),
    databaseUrl: env('FG_PROCEDURE_DATABASE_URL') ?? env('DATABASE_URL') ?? env('POSTGRES_URL'),
    // Only for the embedded development database; not traced into a build.
    dataDir: path.resolve(/* turbopackIgnore: true */ env('FG_PROCEDURE_DATA_DIR') ?? path.join('.data', 'procedure')),
    embeddedDatabasePort: Number(env('FG_PROCEDURE_EMBEDDED_DATABASE_PORT') ?? 54330),
    storage: {
      // What files-sdk looks for: a token, or a store read with the deployment's own identity.
      blob: Boolean(env('BLOB_READ_WRITE_TOKEN') ?? env('BLOB_STORE_ID')),
      s3: s3Settings(),
      embeddedPort: Number(env('FG_PROCEDURE_EMBEDDED_S3_PORT') ?? 54331),
    },
    apiToken: env('FG_PROCEDURE_API_TOKEN'),
  }
  return cached
}
