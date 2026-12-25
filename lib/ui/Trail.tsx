'use client'

import type { CSSProperties, ReactNode } from 'react'
import { Breadcrumb } from '@fairgarden/design/navigation/breadcrumb'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Link } from '@fairgarden/procedure/lib/link'
import styles from './trail.module.css'

/** A page over this one: what it is called, and where it is. One with no page of its own has no `href`. */
export interface Crumb {
  label: ReactNode
  href?: string
}

/**
 * Where a page is: the pages over it, from the sidebar's own down to the one
 * it was opened from, and then itself. On a phone it is the way back alone.
 */
export function Trail({ items, current }: { /** The pages over it, the furthest first. */ items: readonly Crumb[]; /** The page's own title. */ current: ReactNode }) {
  const label = useText(Locale.Trail)
  const crumb = (words: ReactNode) => (
    <span className={styles.crumb} style={{ '--crumbs': items.length + 1 } as CSSProperties}>
      {words}
    </span>
  )
  return <Breadcrumb aria-label={label} items={items.map((item) => ({ ...item, label: crumb(item.label) }))} current={crumb(current)} overflowLabel={<Locale.TrailMore />} renderLink={(href) => <Link href={href} />} />
}
