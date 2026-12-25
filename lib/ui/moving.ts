'use client'

import { createContext } from 'react'

/**
 * How the frame is told that somebody followed a link: it goes there itself,
 * with something standing in for the page that is on its way, and says so. It
 * leaves alone whatever it has nothing to stand in for, which goes as links do.
 */
export const MovingContext = createContext<((href: string) => boolean) | undefined>(undefined)

/**
 * Whether the page is being left for one that is on its way. For what keeps
 * room beside it, which what stands in for the next is laid out in: the design
 * system's App Layout goes by the page being left as much as by that one, as
 * of 0.1.0-alpha.10 (fairgarden/design#44). Once it does not, there is no need
 * of this. See `PanelColumn`.
 */
export const LeavingContext = createContext(false)
