import type { TagGround } from '@fairgarden/procedure/lib/handbook/tag-colors'
import styles from './swatch.module.css'

/** A color as a name tag is printed in it, which is the light one in dark mode too. It is beside what the color is called, so it says nothing to somebody who hears the page. */
export function Swatch({ color }: { color: TagGround }) {
  return <span className={styles.swatch} data-theme="light" data-color={color} aria-hidden="true" />
}
