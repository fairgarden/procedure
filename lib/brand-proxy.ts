import { TENANT_MARKERS } from '@fairgarden/indicators'

/**
 * The id service's logos, at this service's own address: `/brand/<digest>.svg`
 * here is the same file there. A page then draws its logo over the connection
 * it came on, rather than opening one to another origin first, and a content
 * security policy has nothing to make an exception for.
 *
 * Only for an id service somewhere else (`FG_PROCEDURE_ID_URL`). Mounted beside
 * it in a monolith, both are at one origin already. Nor is it for logos this
 * was built with, which are files in `public/brand/`, and so found first.
 *
 * Imported by `next.config.ts`, so it keeps to syntax Node can strip, and to
 * what is known when building.
 */

/** A logo's file, as the id service names it: so nothing else of that service's can be reached through here. */
const FILE = '[0-9a-f]{32}\\.(?:svg|png)'
const PATH = new RegExp(`/brand/(${FILE})$`)

/** The file a logo's URL is for, or undefined for any other URL. */
export const brandFile = (url: string): string | undefined => PATH.exec(new URL(url).pathname)?.[1]

/**
 * The rewrites, for `afterFiles`: they see a path once the tenant is in front
 * of it, marked as the indicators leave it. `{tenant}` in the id service's URL
 * stands for the tenant's hostname, as it does in `site.ts`.
 */
export const brandRewrites = (idUrl = process.env.FG_PROCEDURE_ID_URL): { source: string; destination: string }[] => {
  const id = idUrl?.trim().replace(/\/+$/, '').replaceAll('{tenant}', ':tenant')
  if (!id) return []
  return Object.values(TENANT_MARKERS).map((marker) => ({
    source: `/${marker}:tenant/brand/:file(${FILE})`,
    destination: `${id}/brand/:file`,
  }))
}
