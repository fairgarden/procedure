import type { Files } from 'files-sdk'
import { ConfigError, getConfig, isLocalHost, type S3Settings } from './config.ts'

/**
 * Where uploaded files are kept, by key: Vercel Blob when the deployment has
 * a store, else any S3 — AWS, R2, MinIO — else, in development, an S3 of our
 * own on a local port (`s3-embedded.ts`), so the same code runs everywhere.
 *
 * Everything is kept private, and reaches a browser through this service: no
 * bucket has to be made public, and a file's URL is the same whichever store
 * it is in.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 * The SDK is imported when a file is wanted, not before: few requests want
 * one, and every page would otherwise wait for it on a cold start.
 */
export const storage = async (): Promise<Files> => {
  const { blob, s3 } = getConfig().storage
  if (blob) {
    const [{ Files }, { vercelBlob }] = await Promise.all([import('files-sdk'), import('files-sdk/vercel-blob')])
    return new Files({ adapter: vercelBlob({ access: 'private' }) })
  }
  if (s3) return bucket(s3)
  if (process.env.VERCEL || !databaseIsLocal()) {
    throw new ConfigError(
      'Nowhere to keep files. Connect a Vercel Blob store to the project, or set FG_PROCEDURE_S3_BUCKET. ' +
        'The embedded S3 is only for a database on this machine: nobody else could read what it kept.'
    )
  }
  return bucket(await (await import('./s3-embedded.ts')).embeddedS3())
}

/** Whether what the database says is for this machine alone: the embedded one, or one served here. */
const databaseIsLocal = (): boolean => {
  const { databaseUrl } = getConfig()
  if (!databaseUrl) return true
  try {
    const { hostname, searchParams } = new URL(databaseUrl)
    // A socket is named by its path, in place of a host.
    return isLocalHost(hostname) || (searchParams.get('host') ?? hostname).startsWith('/')
  } catch {
    return false
  }
}

/** Signed by `fetch`, without the AWS SDK, which takes three times as long to load. */
const bucket = async ({ endpoint, ...settings }: S3Settings): Promise<Files> => {
  const [{ Files }, { s3Fetch }] = await Promise.all([import('files-sdk'), import('files-sdk/s3-fetch')])
  return new Files({
    adapter: s3Fetch({
      ...settings,
      endpoint: endpoint ?? `https://s3.${settings.region}.amazonaws.com`,
      // AWS gives each bucket a host of its own; elsewhere it is in the path.
      forcePathStyle: endpoint !== undefined,
    }),
  })
}

/** Which store it is, for messages. */
export const describeStorage = (): string => {
  const { blob, s3 } = getConfig().storage
  if (blob) return 'Vercel Blob'
  return s3 ? `the S3 bucket ${s3.bucket}${s3.endpoint ? ` at ${s3.endpoint}` : ''}` : 'the embedded S3, in .data/procedure/s3'
}
