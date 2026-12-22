'use client'

import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Popover, PopoverArrow, PopoverDescription, PopoverPopup, PopoverTitle, PopoverTrigger } from '@fairgarden/design/overlays/popover'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Repository } from '@fairgarden/procedure/lib/handbook/model'
import styles from './public-badge.module.css'

/**
 * Who can read something where it is kept, which is the one thing about it that
 * is any different: anybody, in a repository that is public, or only some. What
 * that means is a press away. Whatever somebody has to know before they go on
 * is said on the page as well, for a browser that runs no scripts.
 */
export function PublicBadge({ isPublic, changeable, url }: { isPublic: boolean; changeable: boolean; url?: Repository['url'] }) {
  const name = isPublic ? <Locale.IsPublic /> : <Locale.IsProtected />
  return (
    <Popover>
      <PopoverTrigger variant="text" size="sm" icon="help" className={styles.trigger}>
        <Badge variant="static">{name}</Badge>
      </PopoverTrigger>
      <PopoverPopup>
        <PopoverArrow />
        <PopoverTitle>{name}</PopoverTitle>
        <PopoverDescription render={<div className={styles.said} />}>
          <p>{isPublic ? <Locale.IsPublicNote /> : <Locale.IsProtectedNote />}</p>
          <p>{changeable ? isPublic ? <Locale.IsPublicChange /> : <Locale.IsProtectedChange /> : isPublic ? <Locale.InRepositoryNote /> : <Locale.IsProtectedFixed />}</p>
          {url ? (
            <p>
              <TextLink href={url} rel="noreferrer">
                <Locale.InRepositorySee />
              </TextLink>
            </p>
          ) : null}
        </PopoverDescription>
      </PopoverPopup>
    </Popover>
  )
}
