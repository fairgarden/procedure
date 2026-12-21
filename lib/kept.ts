import { eq } from 'drizzle-orm'
import { db } from './db.ts'
import { keptUpdates } from './schema.ts'

/**
 * What a site's group chose not to have of the improvements to the basics and
 * the examples, by `keyOf` in `handbook/updates.ts`, and the suggestions it
 * put aside, by `moveKey` in `handbook/suggestions.ts`: no change to any rule,
 * and so kept here, for the site, rather than in a draft.
 */

export const keptIn = async (tenant: string): Promise<Set<string>> =>
  new Set((await (await db()).select({ key: keptUpdates.key }).from(keptUpdates).where(eq(keptUpdates.tenant, tenant))).map(({ key }) => key))

export const keep = async (tenant: string, by: string, keys: readonly string[]): Promise<void> => {
  if (keys.length === 0) return
  await (await db())
    .insert(keptUpdates)
    .values([...new Set(keys)].map((key) => ({ tenant, key, keptBy: by })))
    .onConflictDoNothing()
}
