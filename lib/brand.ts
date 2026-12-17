/**
 * What this service goes by on a site: the site's name, and the logo it shows
 * there. What the pages are given to draw it with, so kept free of anything
 * server-only: `site-brand.ts` is where it comes from.
 */

/** One picture of a logo, and its size. */
export interface LogoImage {
  url: string
  width: number
  height: number
}

export interface Brand {
  name: string
  logo: { light: LogoImage; dark: LogoImage | null } | null
}

/**
 * Whether a logo is a mark, which the name goes beside: up to twice as wide
 * as it is tall. A wider one has the name in it.
 */
export const isMark = ({ width, height }: LogoImage): boolean => width / height <= 2
