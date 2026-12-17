'use client'

import type from '@fairgarden/design/utils/type.module.css'
import { isMark, type Brand } from '@fairgarden/procedure/lib/brand'
import { LogoPicture } from './LogoPicture'
import styles from './brand-mark.module.css'

/** The logo in the bar, and what it stands for: the site, and this service on it. */
export function BrandMark({ logo, name }: { logo: Brand['logo'] | undefined; name: string }) {
  const words = <span className={`${type.typeKicker} ${styles.name}`}>{name}</span>
  if (!logo) return words
  const picture = <LogoPicture logo={logo} />
  if (!isMark(logo.light)) return picture
  return (
    <span className={styles.lockup}>
      {picture}
      {words}
    </span>
  )
}
