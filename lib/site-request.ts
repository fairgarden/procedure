import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { afterwards } from './afterwards.ts'
import { capped } from './capped.ts'
import { askOurselves, deliver, needsCompiling } from './deliveries.ts'
import { askParents } from './parents.ts'
import { tendPulls } from './pulls.ts'
import { bringRepository } from './repository.ts'
import { resolveSite, type Site } from './site.ts'

/** How often a process looks whether every service has what is in force. */
const LOOK_AGAIN_MS = 60_000
const looked = new Map<string, number>()

/**
 * The site a page or server action is for, from its tenant segment and the
 * request; not found for a segment the rewrites did not write. The first to
 * open it after a deployment has the documents that came with that in force,
 * and sees to it, once they have their page, that every other service has
 * them too: see `deliveries.ts`. So is the repository told of what is drafted
 * here: see `pulls.ts`. And what is to be sent by email is: see
 * `afterwards.ts`.
 * Apart from `site.ts` so the CLI, which loads that natively, never loads Next.
 */
export const siteOf = async (segment: unknown): Promise<Site> => {
  const site = resolveSite(segment, await headers()) ?? notFound()
  const { tenant } = site
  const brought = await bringRepository(tenant)
  if (Date.now() - (looked.get(tenant) ?? 0) >= LOOK_AGAIN_MS) {
    looked.set(tenant, Date.now())
    capped(looked, 1000)
    after(async () => {
      try {
        await Promise.all([(await needsCompiling(site, brought)) ? askOurselves(site) : deliver(site), askParents(site)])
      } catch (error) {
        console.error(`[procedure] the policy of ${tenant} could not be delivered`, error)
      }
    })
    after(() => tendPulls(site))
  }
  afterwards(site)
  return site
}
