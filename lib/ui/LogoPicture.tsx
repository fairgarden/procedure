'use client'

import { isMark, type Brand } from '@fairgarden/procedure/lib/brand'
import { useTheme } from '@fairgarden/procedure/lib/theme'
import styles from './logo-picture.module.css'

/**
 * A logo, as tall as what holds it lets it be. Its proportions are known from
 * the first paint, so nothing moves when it loads. What it says is beside it
 * in words, so it has none of its own.
 *
 * On a dark page it is the logo's dark picture. A logo without one was drawn
 * for paper, so it is set on a plate of it rather than sink into the ground.
 */
export function LogoPicture({ logo: { light, dark } }: { logo: NonNullable<Brand['logo']> }) {
  const [theme] = useTheme()
  const shown = theme === 'dark' && dark ? dark : light
  const plate = dark ? undefined : isMark(light) ? styles.disc : styles.plate
  const image = (
    // Never optimized: it is small, its URL is kept for good, and an SVG stays one.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={plate ? `${styles.logo} ${plate}` : styles.logo}
      src={shown.url}
      width={shown.width}
      height={shown.height}
      alt=""
    />
  )
  // No theme chosen: the page follows the device, and so does this.
  if (!dark || theme !== undefined) return image
  return (
    <picture className={styles.picture}>
      <source media="(prefers-color-scheme: dark)" srcSet={dark.url} width={dark.width} height={dark.height} />
      {image}
    </picture>
  )
}
