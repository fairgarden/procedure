'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter, useSelectedLayoutSegments } from 'next/navigation'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { NavigationBar } from '@fairgarden/design/navigation/navigation-bar'
import { SidebarNav, type SidebarNavItem } from '@fairgarden/design/navigation/sidebar-nav'
import { AppLayout, AppLayoutDrawer } from '@fairgarden/design/page/app-layout'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Brand } from '@fairgarden/procedure/lib/brand'
import type { Underway } from '@fairgarden/procedure/lib/draft-settings'
import { SCALES } from '@fairgarden/procedure/lib/ground'
import { Link, useHref } from '@fairgarden/procedure/lib/link'
import { useThemeOnPage } from '@fairgarden/procedure/lib/theme'
import { AccountMenu, type AccountLinks } from './AccountMenu'
import { BrandMark } from './BrandMark'
import { Citations } from './Citations'
import { useKeptPlaces } from './kept-places'
import { LeavingContext, MovingContext } from './moving'
import { ContentsSkeleton, PageSkeleton } from './PageSkeleton'
import { hasContents, listedFor, piecesOf, samePage, standingFor } from './places'

/** An organization that this one follows, as the sidebar lists it: which of its documents there are to read, and whether it changed any since. */
export interface ParentLinks {
  id: string
  /** In full, as the organization calls itself. */
  name: string
  documents: ('bylaws' | 'procedures')[]
  changes: boolean
  /** Which of its rules are in its bylaws, rather than its policies and procedures. */
  inBylaws: string[]
}

/** The sidebar: what is in force, and what is changing it; and, for whoever can change it, what has been improved in what it was written from. */
const useNavigation = (updates: number | undefined, parents: readonly ParentLinks[], apps: boolean): SidebarNavItem[] => {
  const [improved, others] = [useText(Locale.NavUpdates), useText(Locale.NavApps)]
  const [procedures, bylaws, changed] = [useText(Locale.NavPoliciesAndProcedures), useText(Locale.NavBylaws), useText(Locale.NavParentChanges)]
  return [
  {
    title: useText(Locale.NavInForce),
    items: [
      { title: useText(Locale.NavOverview), href: '/' },
      // The bylaws come first: every policy and procedure is made under them.
      { title: useText(Locale.NavBylaws), href: '/bylaws' },
      { title: useText(Locale.NavPoliciesAndProcedures), href: '/procedures' },
      { title: useText(Locale.NavPrograms), href: '/programs' },
      // Who there is to do what, as the documents in force have it.
      { title: useText(Locale.NavStructure), href: '/structure' },
      { title: useText(Locale.NavVersions), href: '/versions' },
    ],
  },
  {
    title: useText(Locale.NavChanging),
    items: [
      // What is left to write, and where it is being written.
      { title: useText(Locale.Checklist), href: '/checklist' },
      { title: useText(Locale.NavDrafts), href: '/drafts' },
      ...(updates === undefined ? [] : [{ title: improved, href: '/updates', count: updates }]),
    ],
  },
  {
    title: useText(Locale.NavMore),
    items: [{ title: useText(Locale.AskAgent), href: '/ask' }, ...(apps ? [{ title: others, href: '/apps' }] : [])],
  },
  // Each organization this one follows, by its name: what its members are held to as well, and is changed there.
  ...parents.map(({ id, name, documents, changes }) => ({
    title: name,
    items: [
      ...(documents.includes('bylaws') ? [{ title: bylaws, href: `/parents/${id}/bylaws` }] : []),
      ...(documents.includes('procedures') ? [{ title: procedures, href: `/parents/${id}/procedures` }] : []),
      ...(changes ? [{ title: changed, href: `/parents/${id}/changes` }] : []),
    ],
  })),
  ]
}

/**
 * The bar over every page, the one at its foot that says something was done,
 * and the sidebar beside it for a member. Anybody else has one thing to do
 * here, and gets it in a column in the middle.
 *
 * Each page is made for whoever asks, so there is a wait for the server
 * between them. It is spent on something like the page that was asked for, and
 * not on the last one. Not in a `loading.tsx`: with one, a page has answered
 * before it can send somebody to sign in.
 *
 * A page for printing has none of it on paper: see `print.module.css`.
 */
export function Frame({
  brand,
  account,
  member,
  updates,
  parents = [],
  apps = false,
  inBylaws = [],
  written = [],
  named = '',
  underway,
  contents,
  children,
}: {
  brand: Brand | undefined
  /** Null when nobody is signed in. */
  account: AccountLinks | null
  /** Whether whoever is signed in is a member, whom the pages are for. */
  member: boolean
  /** How many things there are to look over in `/updates`, for whoever can; none for anybody else. */
  updates?: number
  /** The organizations whose documents apply here too, for a member. */
  parents?: ParentLinks[]
  /** Whether there are other apps that go by these documents. */
  apps?: boolean
  /** Which rules are in the bylaws, rather than the policies and procedures. */
  inBylaws?: readonly string[]
  /** Which of the documents there is anything in yet. */
  written?: readonly ('bylaws' | 'procedures')[]
  /** What the organization calls itself, in its documents. */
  named?: string
  /** Of the drafts underway, what stands in for the page of one goes by. */
  underway?: Underway
  /** What the page has to list of its contents, where it is one of the documents. */
  contents?: ReactNode
  children: ReactNode
}) {
  // From the route, not the address: a rewrite makes those two, and only the
  // browser knows the second.
  const page = `/${(useSelectedLayoutSegments() ?? []).join('/')}`
  const navigation = useNavigation(updates, parents, apps)
  const router = useRouter()
  const toHref = useHref()
  const [moving, startMoving] = useTransition()
  const [next, setNext] = useState(page)
  const ruled = { own: inBylaws, theirs: Object.fromEntries(parents.map((parent) => [parent.id, parent.inBylaws])) }
  // A document nobody has written yet has no contents, and is only words about that.
  const kindOf = (path: string) => {
    const standing = standingFor(path, ruled)
    const [document, ...further] = piecesOf(path)
    return standing?.shape === 'document' && further.length === 0 && !(written as readonly string[]).includes(document) ? { ...standing, shape: 'words' as const } : standing
  }
  // Back to the page they are on needs none: it is there.
  const standing = moving && member && !samePage(next, page) ? kindOf(next) : undefined
  const shown = standing ? next : page
  // Read by every link on the page, and so the same from one drawing to the next.
  const at = useRef({ page, going: undefined as string | undefined })
  // Next leaves the window where it is when the new page is short enough to be seen from there: what stood in for it was at the top.
  useLayoutEffect(() => {
    if (at.current.going?.includes('#') === false) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [page])
  useEffect(() => {
    at.current = { page, going: moving ? next : undefined }
  }, [page, moving, next])
  const goTo = useCallback(
    (href: string) => {
      const { page: here, going } = at.current
      // On the way there already.
      if (going === href) return true
      // To somewhere on the page they are on, or another of its pages. Back to it from the way to another calls that one off.
      if (!standingFor(href) || (samePage(href, here) && going === undefined)) return false
      setNext(href)
      startMoving(() => router.push(toHref(href)))
      return true
    },
    [router, toHref]
  )
  useKeptPlaces(page)
  useThemeOnPage()
  const procedures = useText(Locale.Procedures)
  const menu = useText(Locale.Menu)
  const notifications = useText(Locale.Notifications)
  const renderLink = (href: string) => <Link href={href} />
  const beside = !member || !hasContents(shown) ? undefined : !standing ? contents : standing.shape === 'document' ? <ContentsSkeleton /> : undefined
  const name = brand ? `${brand.name} ${procedures}` : procedures
  const home = useText(Locale.SiteHome, { name })

  return (
    <MovingContext value={member ? goTo : undefined}>
      <ToastProvider
        label={notifications}
        closeLabel={<Locale.Close />}
        statusLabels={{
          info: <Locale.StatusInformation />,
          success: <Locale.StatusSuccess />,
          warning: <Locale.StatusWarning />,
          danger: <Locale.StatusError />,
        }}
      >
        <AppLayout
          {...SCALES}
          // Beside the sidebar, room for an editor and how it reads side by side: a page of text keeps to its own measure, in `Page`.
          width={member ? 'wide' : 'step'}
          skipLabel={<Locale.SkipToContent />}
          header={
            <NavigationBar
              {...SCALES}
              wide
              skipLabel={null}
              logo={<BrandMark logo={brand?.logo} name={name} />}
              logoLabel={home}
              renderLink={renderLink}
              search={account ? <AccountMenu {...account} /> : undefined}
              drawer={member ? <AppLayoutDrawer label={menu} closeLabel={<Locale.Close />} /> : undefined}
            />
          }
          sidebar={
            member ? (
              <SidebarNav
                label={procedures}
                items={navigation}
                currentPath={listedFor(shown, ruled)}
                renderLink={renderLink}
                countLabel={(count: number) => <Locale.UpdatesCount count={count} />}
              />
            ) : undefined
          }
          toc={beside}
          pending={standing ? <PageSkeleton standing={standing} parents={parents} named={named} written={written} settles={underway?.settles.includes(piecesOf(next)[1]) === true} blank={underway?.blank.includes(piecesOf(next)[1]) === true} /> : undefined}
        >
          <LeavingContext value={standing !== undefined}>
            <Citations leaving={standing !== undefined}>{children}</Citations>
          </LeavingContext>
        </AppLayout>
      </ToastProvider>
    </MovingContext>
  )
}
