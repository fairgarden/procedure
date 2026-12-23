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

/** An organization that this one follows, as the sidebar lists it: which of its documents there are to read, and whether it changed any since. */
export interface ParentLinks {
  id: string
  /** In full, as the organization calls itself. */
  name: string
  documents: ('bylaws' | 'procedures')[]
  changes: boolean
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

/** The page in the sidebar that one further in belongs to. */
const listedFor = (segments: string[]): string => {
  const [first, second, third] = segments
  // What somebody picked off the checklist, before it is in any draft.
  if (first === 'drafts' && second === 'new') return '/checklist'
  if (first === 'policies') return '/procedures'
  // What is to settle is on the overview, and a page of its own from there.
  if (first === 'inconsistencies' || first === 'suggestions') return '/'
  if (first === 'parents') return `/parents/${second}/${third === 'policies' ? 'procedures' : third}`
  return first ? `/${first}` : '/'
}

/**
 * The bar over every page, the one at its foot that says something was done,
 * and the sidebar beside it for a member. Anybody else has one thing to do
 * here, and gets it in a column in the middle.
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
  children: ReactNode
}) {
  // From the route, not the address: a rewrite makes those two, and only the
  // browser knows the second.
  const segments = useSelectedLayoutSegments() ?? []
  const navigation = useNavigation(updates, parents, apps)
  useThemeOnPage()
  const procedures = useText(Locale.Procedures)
  const menu = useText(Locale.Menu)
  const notifications = useText(Locale.Notifications)
  const renderLink = (href: string) => <Link href={href} />
  const name = brand ? `${brand.name} ${procedures}` : procedures
  const home = useText(Locale.SiteHome, { name })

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
            drawer={member ? <DocsLayoutDrawer label={menu} closeLabel={<Locale.Close />} /> : undefined}
          />
        }
        sidebar={
          member ? (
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
        <div className={member ? styles.page : styles.step}>{children}</div>
      </DocsLayout>
    </ToastProvider>
  )
}
