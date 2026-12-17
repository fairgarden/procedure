import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { resolveSite, type Site } from './site.ts'

/**
 * The site a page or server action is for, from its tenant segment and the
 * request; not found for a segment the rewrites did not write. Apart from
 * `site.ts` so the CLI, which loads that natively, never loads Next.
 */
export const siteOf = async (segment: unknown): Promise<Site> =>
  resolveSite(segment, await headers()) ?? notFound()
