'use client'

import type { ReactNode } from 'react'
import { useSelectedLayoutSegments } from 'next/navigation'
import { ToastProvider } from '@fairgarden/design/feedback/toast'
import { NavigationBar } from '@fairgarden/design/navigation/navigation-bar'
import { SidebarNav, type SidebarNavItem } from '@fairgarden/design/navigation/sidebar-nav'
import { DocsLayout, DocsLayoutDrawer } from '@fairgarden/design/page/docs-layout'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Brand } from '@fairgarden/procedure/lib/brand'
import { SCALES } from '@fairgarden/procedure/lib/ground'
import { Link } from '@fairgarden/procedure/lib/link'
import { useThemeOnPage } from '@fairgarden/procedure/lib/theme'
import { AccountMenu, type AccountLinks } from './AccountMenu'
import { BrandMark } from './BrandMark'
import styles from './frame.module.css'

/** The sidebar: what is in force, and what is changing it; and, for whoever can change it, what has been improved in what it was written from. */
const useNavigation = (updates: number | undefined): SidebarNavItem[] => {
  const improved = useText(Locale.NavUpdates)
  return [
  {
    title: useText(Locale.NavInForce),
    items: [
      { title: useText(Locale.NavOverview), href: '/' },
      { title: useText(Locale.Checklist), href: '/checklist' },
      { title: useText(Locale.NavPoliciesAndProcedures), href: '/procedures' },
      { title: useText(Locale.NavBylaws), href: '/bylaws' },
      { title: useText(Locale.NavVersions), href: '/versions' },
      { title: useText(Locale.AskAgent), href: '/ask' },
    ],
  },
  {
    title: useText(Locale.NavChanging),
    items: [
      { title: useText(Locale.NavDrafts), href: '/drafts' },
      { title: useText(Locale.NavStructure), href: '/structure' },
      ...(updates === undefined ? [] : [{ title: improved, href: '/updates', count: updates }]),
    ],
  },
  ]
}

/** The page in the sidebar that one further in belongs to. */
const listedFor = (segments: string[]): string => {
  const [first, second] = segments
  // What somebody picked off the checklist, before it is in any draft.
  if (first === 'drafts' && second === 'new') return '/checklist'
  if (first === 'policies') return '/procedures'
  return first ? `/${first}` : '/'
}

/**
 * The bar over every page, the one at its foot that says something was done,
 * and the sidebar beside it for someone signed in. Someone who is not has one
 * thing to do here, and gets it in a column in the middle.
 *
 * A page for printing has none of it on paper: see `print.module.css`.
 */
export function Frame({
  brand,
  account,
  updates,
  children,
}: {
  brand: Brand | undefined
  /** Null when nobody is signed in. */
  account: AccountLinks | null
  /** How many things there are to look over in `/updates`, for whoever can; none for anybody else. */
  updates?: number
  children: ReactNode
}) {
  // From the route, not the address: a rewrite makes those two, and only the
  // browser knows the second.
  const segments = useSelectedLayoutSegments() ?? []
  const navigation = useNavigation(updates)
  useThemeOnPage()
  const procedures = useText(Locale.Procedures)
  const menu = useText(Locale.Menu)
  const notifications = useText(Locale.Notifications)
  const renderLink = (href: string) => <Link href={href} />
  const name = brand ? `${brand.name} ${procedures}` : procedures
  const home = useText(Locale.SiteHome, { name })
  const signedIn = account !== null

  return (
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
      <DocsLayout
        {...SCALES}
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
            drawer={signedIn ? <DocsLayoutDrawer label={menu} closeLabel={<Locale.Close />} /> : undefined}
          />
        }
        sidebar={
          signedIn ? (
            <SidebarNav
              className={styles.sidebar}
              label={procedures}
              items={navigation}
              currentPath={listedFor(segments)}
              renderLink={renderLink}
              countLabel={(count: number) => <Locale.UpdatesCount count={count} />}
            />
          ) : undefined
        }
      >
        <div className={signedIn ? styles.page : styles.step}>{children}</div>
      </DocsLayout>
    </ToastProvider>
  )
}
