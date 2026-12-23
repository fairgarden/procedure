import { and, eq, like } from 'drizzle-orm'
import { db } from './db.ts'
import { sayAbout } from './handbook/about.ts'
import { withAsks } from './handbook/asks.ts'
import { About, type Handbook } from './handbook/model.ts'
import { askingOf } from './parents.ts'
import { keptUpdates } from './schema.ts'
import type { Site } from './site.ts'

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

const ABOUT = 'about:'

/** What the group last said it does, or has, from its checklist: it says what is on the list, and is no rule. Undefined where it never did. */
export const aboutIn = async (tenant: string): Promise<About[] | undefined> => {
  const [said] = await (await db())
    .select({ key: keptUpdates.key })
    .from(keptUpdates)
    .where(and(eq(keptUpdates.tenant, tenant), like(keptUpdates.key, `${ABOUT}%`)))
  return said && said.key.slice(ABOUT.length).split(',').flatMap((each) => About.safeParse(each).data ?? [])
}

export const keepAbout = async (tenant: string, by: string, about: readonly About[]): Promise<void> =>
  (await db()).transaction(async (transaction) => {
    await transaction.delete(keptUpdates).where(and(eq(keptUpdates.tenant, tenant), like(keptUpdates.key, `${ABOUT}%`)))
    await transaction.insert(keptUpdates).values({ tenant, key: `${ABOUT}${about.join(',')}`, keptBy: by })
  })

/** Some documents, with what the group last said it does over what they say, and what those it follows ask of it: it is one group, whichever draft is open. */
export const asTheyAre = async (site: Site, handbook: Handbook): Promise<Handbook> => {
  const [about, asking] = await Promise.all([aboutIn(site.tenant), askingOf(site)])
  const asked = withAsks(handbook, asking)
  if (!about) return asked
  const said = { ...asked }
  sayAbout(said, about)
  return said
}
