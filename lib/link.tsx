'use client'

import { useContext, type ComponentProps } from 'react'
import { createNavigation } from '@fairgarden/indicators/link'
import { mountPrefix } from '@fairgarden/monolith/link'
import { indicators } from './indicators.ts'
import { MovingContext } from './ui/moving.ts'

// Use these instead of next/link, so hrefs carry the locale, the tenant on a
// preview, and, when this app is served inside a monolith, its mount point.
// On the server, `href` in href.ts builds the same paths.
const navigation = createNavigation(indicators, {
  mount: mountPrefix('@fairgarden/procedure'),
})
export const { useHref, useIndicators, useLocale, usePref, useSetLocale } = navigation

/** A link to a page of this app: the frame shows that the page is on its way. See `Frame.tsx`. */
export function Link({ onNavigate, ...props }: ComponentProps<typeof navigation.Link>) {
  const goTo = useContext(MovingContext)
  const { href, locale, replace, scroll } = props
  const plain = typeof href === 'string' && locale === undefined && !replace && scroll !== false
  return (
    <navigation.Link
      {...props}
      onNavigate={(event) => {
        onNavigate?.(event)
        if (plain && goTo?.(href)) event.preventDefault()
      }}
    />
  )
}
