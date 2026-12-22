import { createHash } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import { builtBundle } from './built.ts'
import { db } from './db.ts'
import { openBundle, type Evaluator } from './handbook/evaluate.ts'
import { adoptions, bundles } from './schema.ts'
import { storage } from './storage.ts'

/**
 * Compiled policies, kept in storage (Vercel Blob, or S3) and run from there:
 * one a revision of the organization's policy was adopted with is the very
 * file its examples were run against.
 *
 * Each is stored under its digest, which the database keeps apart from it, and
 * is checked against that before it is run. So whoever could write to the
 * store still could not change a decision.
 */

/** One that is not what was stored, or is not there. Nothing is decided by it. */
export class BundleUnavailableError extends Error {
  constructor(digest: string, cause?: unknown) {
    super(`The compiled policy ${digest.slice(0, 12)} is not available`, { cause })
    this.name = 'BundleUnavailableError'
  }
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

export const keepBundle = async (
  tenant: string,
  { archive, digest, revision }: { archive: Uint8Array; digest: string; revision: string }
): Promise<string> => {
  const database = await db()
  const [kept] = await database.select().from(bundles).where(and(eq(bundles.tenant, tenant), eq(bundles.digest, digest)))
  if (kept) return digest
  const key = `procedure/${tenant}/bundles/${digest}.tar.gz`
  // Stored first: a row for a file that is not there would be worse than a file nothing names.
  await (await storage()).upload(key, Buffer.from(archive), { contentType: 'application/gzip' })
  await database.insert(bundles).values({ tenant, digest, revision, key, size: archive.byteLength }).onConflictDoNothing()
  return digest
}

/** The file itself, checked. */
export const fetchBundle = async (tenant: string, digest: string): Promise<Uint8Array> => {
  const [kept] = await (await db())
    .select()
    .from(bundles)
    .where(and(eq(bundles.tenant, tenant), eq(bundles.digest, digest)))
  if (!kept) throw new BundleUnavailableError(digest)
  // The same bundle, compiled when the site was built, where it was: see `built.ts`.
  const built = builtBundle(digest)
  if (built && sha256(built) === digest) return built
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await (await (await storage()).download(kept.key)).arrayBuffer())
  } catch (error) {
    throw new BundleUnavailableError(digest, error)
  }
  if (sha256(bytes) !== digest) throw new BundleUnavailableError(digest, new Error('its digest is not the one it was stored under'))
  return bytes
}

/** Opened once each in a process: a digest always means the same policy. */
const opened = new Map<string, Promise<Evaluator>>()
const MOST_OPEN = 50

export const evaluatorFor = (tenant: string, digest: string): Promise<Evaluator> =>
  // By tenant too: whether a site has a bundle is asked of it, and not of what another left open.
  openOnce(`${tenant} ${digest}`, () => fetchBundle(tenant, digest))

/** One that a site was built with, and that it never adopted: an organization's that it follows. */
export const builtEvaluator = (digest: string): Promise<Evaluator> =>
  openOnce(`built ${digest}`, async () => {
    const built = builtBundle(digest)
    if (!built || sha256(built) !== digest) throw new BundleUnavailableError(digest)
    return built
  })

const openOnce = (key: string, fetched: () => Promise<Uint8Array>): Promise<Evaluator> => {
  const known = opened.get(key)
  if (known) return known
  if (opened.size >= MOST_OPEN) opened.delete(opened.keys().next().value!)
  const opening = fetched()
    .then(openBundle)
    .catch((error: unknown) => {
      // Asked for again next time: storage may be back.
      opened.delete(key)
      throw error
    })
  opened.set(key, opening)
  return opening
}

export interface AdoptedBundle {
  /** The version in force it came with: 1, 2, 3. */
  version: number
  digest: string
  revision: string
  adoptedAt: Date
}

/** Every compiled policy that has been in force, the latest first; or the latest there is of one revision, or of any. */
export const adoptedBundles = async (tenant: string, { revision, limit }: { revision?: string; limit?: number } = {}): Promise<AdoptedBundle[]> => {
  const found = (await db())
    .select({
      version: adoptions.number,
      digest: bundles.digest,
      revision: bundles.revision,
      adoptedAt: adoptions.adoptedAt,
    })
    .from(adoptions)
    .innerJoin(bundles, and(eq(bundles.tenant, adoptions.tenant), eq(bundles.digest, adoptions.bundle)))
    .where(and(eq(adoptions.tenant, tenant), revision === undefined ? undefined : eq(bundles.revision, revision)))
    .orderBy(desc(adoptions.number))
  return limit === undefined ? found : found.limit(limit)
}
