import { createHash } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { db } from './db.ts'
import type { Side } from './handbook/agreed.ts'
import type { Id } from './handbook/model.ts'
import { signedPapers } from './schema.ts'
import { storage } from './storage.ts'

/**
 * What came back on paper: the file of it, scanned or signed on a screen, for
 * an organization with no site to sign on. Whoever has it writes down who
 * signed and when, which is what counts here, and this is what they saw.
 */

export interface PaperOf {
  policy: Id
  /** What was signed, as `agreedDigest` has it. */
  digest: string
  side: Side
}

/** What a request to Vercel may weigh, less what goes around it. */
export const MOST_OF_A_PAPER = 4 * 1024 * 1024

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const keyOf = (tenant: string, file: string) => `procedure/${tenant}/papers/${file}.pdf`
const which = (tenant: string, { policy, digest, side }: PaperOf) =>
  and(eq(signedPapers.tenant, tenant), eq(signedPapers.policy, policy), eq(signedPapers.digest, digest), eq(signedPapers.side, side))

/** Whether it says that it is a PDF: nothing else is ever sent back as one. */
export const isPdf = (bytes: Uint8Array): boolean => Buffer.from(bytes.subarray(0, 5)).toString('latin1') === '%PDF-'

export const keepPaper = async (tenant: string, of: PaperOf, bytes: Uint8Array, by: string): Promise<void> => {
  const file = sha256(bytes)
  await (await storage()).upload(keyOf(tenant, file), Buffer.from(bytes), { contentType: 'application/pdf' })
  const kept = { file, keptBy: by, keptAt: new Date() }
  // Another in its place, as when the first was cut off. The first stays in the store.
  await (await db())
    .insert(signedPapers)
    .values({ tenant, ...of, ...kept })
    .onConflictDoUpdate({ target: [signedPapers.tenant, signedPapers.policy, signedPapers.digest, signedPapers.side], set: kept })
}

/** Which sides of it there is a file of. */
export const papersOf = async (tenant: string, policy: Id): Promise<Pick<PaperOf, 'digest' | 'side'>[]> =>
  (await db()).select({ digest: signedPapers.digest, side: signedPapers.side }).from(signedPapers).where(and(eq(signedPapers.tenant, tenant), eq(signedPapers.policy, policy)))

export const fetchPaper = async (tenant: string, of: PaperOf): Promise<Uint8Array | undefined> => {
  const [row] = await (await db()).select().from(signedPapers).where(which(tenant, of))
  if (!row) return undefined
  const bytes = new Uint8Array(await (await (await storage()).download(keyOf(tenant, row.file))).arrayBuffer())
  if (sha256(bytes) !== row.file) throw new Error('a signed paper is not the file that was kept')
  return bytes
}
