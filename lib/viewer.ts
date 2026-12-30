import { cache } from 'react'
import { redirect } from 'next/navigation'
import { href, signInHref, withQuery, type Place, type Query } from '@fairgarden/procedure/lib/href'
import { standingOf, type Standing } from '@fairgarden/procedure/lib/people'
import { keepForAgain, knownSession, type Session } from '@fairgarden/procedure/lib/session'
import type { Site } from '@fairgarden/procedure/lib/site'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

export interface PageProps<More = unknown> {
  params: Promise<{ tenant: string; locale: string; prefs: string; flags: string } & More>
  searchParams: Promise<Query>
}

/** What a page, or a file, is asked for with: `More` being what its address has besides where it is. */
export interface Asked<More = unknown> {
  params: Promise<{ tenant: string; locale: string } & More>
  searchParams: Promise<Query>
}

/** The same of a file, whose query is in its address. */
export const askedFor = <Params>(request: Request, params: Promise<Params>) => ({ params, searchParams: Promise.resolve<Query>(Object.fromEntries(new URL(request.url).searchParams)) })

export interface Viewer {
  site: Site
  session: Session | undefined
  /** What they may do here. Undefined for someone not signed in. */
  standing: Standing | undefined
  /** Somebody who signed in and is no member, to be told so: nothing else here is for them. */
  outsider: Session | undefined
}

/** Who is looking, by a route's tenant segment: worked out once for the frame and the page in it. */
export const viewerOf = cache(async (segment: string): Promise<Viewer> => {
  const site = await siteOf(segment)
  const { session, outsider } = await knownSession(site)
  if (!session) return { site, session, standing: undefined, outsider }
  return { site, session, standing: await standingOf(site.tenant, session.sub), outsider: undefined }
})

/**
 * Who a page is for. Somebody not signed in is sent to sign in, and comes back
 * to it, with what they asked it for; and somebody who is no member is told so
 * on the front page, and is taken here once they are one.
 */
export const readerOf = async ({ params, searchParams }: Asked, path: string): Promise<{ site: Site; place: Place; session: Session; standing: Standing }> => {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const page = withQuery(path, await searchParams)
  const { site, session, standing, outsider } = await viewerOf(tenant)
  if (outsider) redirect(page === '/' ? href('/', place) : href(`/auth/outside?${new URLSearchParams({ returnTo: page })}`, place))
  if (!session || !standing) redirect(signInHref(place, page))
  return { site, place, session, standing }
}

/**
 * Where a form leads that was sent by nobody it is for. It never begins a
 * sign-in, which only opening a page does: whoever is not signed in any more
 * is told that nothing came of it, and can go back to the page it was on.
 */
export const turnedAway = async (site: Site, place: Place, page: string): Promise<never> => {
  const { session, outsider } = await knownSession(site)
  if (session ?? outsider) redirect(href('/', place))
  await keepForAgain(site, page)
  redirect(href('/?error=signed_out', place))
}
