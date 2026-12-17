'use client'

import { createNavigation } from '@fairgarden/indicators/link'
import { mountPrefix } from '@fairgarden/monolith/link'
import { indicators } from './indicators.ts'

// Use these instead of next/link, so hrefs carry the locale, the tenant on a
// preview, and, when this app is served inside a monolith, its mount point.
// On the server, `href` in href.ts builds the same paths.
export const { Link, useHref, useIndicators, useLocale, usePref, useSetLocale } = createNavigation(indicators, {
  mount: mountPrefix('@fairgarden/procedure'),
})
