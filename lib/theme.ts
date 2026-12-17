'use client'

import { useLayoutEffect } from 'react'
import { usePref } from '@fairgarden/procedure/lib/link'

/**
 * The theme this browser shows the site in, and the way to change it: none
 * is the device's own. Every page is made in each, and the cookie says which
 * the next is; but a theme is one attribute on `<html>`, so this page changes
 * where it is, and what someone has typed in it stays.
 */
export const useTheme = () => usePref('theme', { refresh: false })

/** Keeps the page in the theme chosen, a page from before it was chosen too. For the frame, which is on all of them. */
export function useThemeOnPage() {
  const [theme] = useTheme()
  useLayoutEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme
    else delete document.documentElement.dataset.theme
  }, [theme])
}
