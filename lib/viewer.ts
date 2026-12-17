import { cache } from 'react'
import { redirect } from 'next/navigation'
import { signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { standingOf, type Standing } from '@fairgarden/procedure/lib/people'
import { currentSession, type Session } from '@fairgarden/procedure/lib/session'
import type { Site } from '@fairgarden/procedure/lib/site'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

export interface PageProps {
  params: Promise<{ tenant: string; locale: string; prefs: string; flags: string }>
}

export interface Viewer {
  site: Site
  session: Session | undefined
  /** What they may do here. Undefined for someone not signed in. */
  standing: Standing | undefined
}

/** Who is looking, by a route's tenant segment: worked out once for the frame and the page in it. */
export const viewerOf = cache(async (segment: string): Promise<Viewer> => {
  const site = await siteOf(segment)
  const session = await currentSession(site)
  return { site, session, standing: session && (await standingOf(site.tenant, session.sub)) }
})

/** Who a page is for. Someone not signed in is sent to, and comes back here. */
export const readerOf = async (
  params: Promise<{ tenant: string; locale: string }>,
  page: string
): Promise<{ site: Site; place: Place; session: Session; standing: Standing }> => {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, session, standing } = await viewerOf(tenant)
  if (!session || !standing) redirect(signInHref(place, page))
  return { site, place, session, standing }
}
