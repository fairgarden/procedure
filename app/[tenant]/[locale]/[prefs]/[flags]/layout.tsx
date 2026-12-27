import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'
// Before any component: it says which of their cascade layers comes first.
import '@fairgarden/design/utils/global.css'
import '@fairgarden/design/utils/fonts'
// What a signature is written in: fetched where there is one.
import '@fontsource/great-vibes/400.css'
import { underwayFor } from '@fairgarden/procedure/lib/draft-settings'
import { Ground } from '@fairgarden/design/foundations/ground'
import { ClientProvider } from '@fairgarden/design/utils/ClientProvider'
import { DocumentHead } from '@fairgarden/design/utils/document'
import { appsOf } from '@fairgarden/procedure/lib/apps'
import { GROUND, SCALES } from '@fairgarden/procedure/lib/ground'
import { href, idHref, type Place } from '@fairgarden/procedure/lib/href'
import { indicators } from '@fairgarden/procedure/lib/indicators'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { countOf } from '@fairgarden/procedure/lib/handbook/updates'
import { followedHere, inForceHere } from '@fairgarden/procedure/lib/reading'
import { brandOf } from '@fairgarden/procedure/lib/site-brand'
import { updatesNow } from '@fairgarden/procedure/lib/updates-page'
import { Frame } from '@fairgarden/procedure/lib/ui/Frame'
import { Trouble } from '@fairgarden/procedure/lib/ui/Trouble'
import { viewerOf, type Viewer } from '@fairgarden/procedure/lib/viewer'

import { Locale, LocaleProvider } from './_locales'

/** Who is looking: undefined where that cannot be looked up, which is said in place of every page. */
const whoLooks = (tenant: string): Promise<Viewer | undefined> =>
  viewerOf(tenant).catch((error: unknown) => {
    // A site there is none of is no failure. Anything else is logged as the page fails, which goes by the same.
    unstable_rethrow(error)
    return undefined
  })

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenant: string; locale: string }>
}): Promise<Metadata> {
  const { tenant, locale } = await params
  const viewer = await whoLooks(tenant)
  const brand = viewer && (await brandOf(viewer.site, { tenant, locale }))
  const procedures = await Locale.Procedures.text()
  const title = brand ? `${brand.name} ${procedures}` : procedures
  return {
    // Each page under it says which it is.
    title: { default: title, template: `%s · ${title}` },
    description: await Locale.ProceduresDescription.text(),
  }
}

/**
 * The design system's viewport: as wide as the device, at `initial-scale=1`,
 * so a page that runs wider than the screen in large text scrolls sideways
 * rather than zooming out and undoing the reader's text size.
 */
export { viewport } from '@fairgarden/design/utils/document'

// Every locale, theme and flag combination, for the one tenant a deployment
// serves when it serves one. The pages read the session cookie, so each
// renders on request all the same; this names the variants there are.
export const generateStaticParams = indicators.generateStaticParams

// Who is signed in decides the frame and everything in it, so every request
// renders afresh: serving many tenants, no variant is built ahead for Next to
// learn that from.
export const dynamic = 'force-dynamic'

/** Which rules are in the bylaws: their pages say that is where they are, and so does the sidebar. */
const inBylaws = (handbook: Handbook): string[] => [...homesOf(handbook)].flatMap(([id, { place }]) => (place === 'bylaws' ? [id] : []))

/** Which of the documents there is anything in, as the sidebar lists them. */
const writtenIn = (handbook: Handbook) => [...(handbook.pnp.chapters.length > 0 ? ['procedures' as const] : []), ...(handbook.bylaws.articles.length > 0 ? ['bylaws' as const] : [])]

/**
 * The root layout sits below all four segments, as id's does, so the theme
 * can go on <html>, where the design system reads it: `data-theme` forces a
 * mode, and leaving it off follows the OS.
 */
const laidOut = (contents: ReactNode) => indicators.layout(async ({ children, params, locale, prefs }) => {
  const place: Place = { tenant: String(params.tenant), locale }
  // The ground is on <html> too, for what is outside the body: the gutter
  // the scrollbar has to itself, and past the end of the page.
  const whole = (frame: ReactNode) => (
    <LocaleProvider.Html locale={locale} data-theme={prefs.theme} data-ground={GROUND} data-scroll-behavior="smooth">
      <head>
        {/* Text is as large as the device is set to make it, Apple's included. */}
        <DocumentHead />
      </head>
      <Ground preset={GROUND} {...SCALES} render={<body />}>
        <ClientProvider locale={locale}>{frame}</ClientProvider>
      </Ground>
    </LocaleProvider.Html>
  )

  const viewer = await whoLooks(place.tenant)
  if (!viewer) {
    return whole(
      <Frame brand={undefined} account={null} member={false}>
        <Trouble />
      </Frame>
    )
  }
  const { site, session, standing, outsider } = viewer
  // Somebody who is no member has their account in the bar all the same: it says which they came with, and signs them out of it.
  const who = session ?? outsider
  // For whoever can change the documents: what is there to look over of what they were written from.
  const updates = standing?.drafts ? countOf((await updatesNow(site.tenant, standing)).updates) : undefined
  const parents = session
    ? (await followedHere(site)).organizations.map(({ id, name, handbook, waiting }) => ({
        id,
        name,
        documents: writtenIn(handbook),
        changes: waiting !== undefined,
        inBylaws: inBylaws(handbook),
      }))
    : []
  const own = session ? (await inForceHere(site.tenant)).handbook : undefined
  // For what stands in for the page of a draft.
  const underway = standing && (await underwayFor(site.tenant, standing))
  const apps = session ? await appsOf(site) : []
  const members = apps.find(({ name }) => name === 'members')
  return whole(
    <Frame
      updates={updates}
      brand={await brandOf(site, place)}
      parents={parents}
      apps={apps.length > 0}
      underway={underway}
      inBylaws={own && inBylaws(own)}
      written={own && writtenIn(own)}
      named={own?.organization.name}
      contents={contents}
      member={session !== undefined}
      account={
        who
          ? {
              name: who.name ?? null,
              email: who.email ?? null,
              home: members && idHref(members.url, '', locale),
              services: idHref(site.issuer, '', locale),
              account: idHref(site.issuer, '/account', locale),
              signOut: href('/auth/logout', place),
            }
          : null
      }
    >
      {children}
    </Frame>
  )
})

/** With what stands beside the page: `indicators.layout` hands on the page alone, and this app's own slot has to be handed on past it. */
export default function RootLayout({ children, contents, params }: { children: ReactNode; /** See `@contents`. */ contents: ReactNode; params: Promise<Record<string, string | string[] | undefined>> }) {
  return laidOut(contents)({ children, params })
}
