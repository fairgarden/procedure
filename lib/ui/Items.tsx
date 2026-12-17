import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Icon } from '@fairgarden/design/foundations/icon'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Standing } from '@fairgarden/procedure/lib/handbook/basics'
import { Link } from '@fairgarden/procedure/lib/link'
import styles from './items.module.css'

/** A short list inside a page: things to open, each with a line about it, or a checklist of them. */
export function Items({ children }: { children: ReactNode }) {
  return <ul className={styles.items}>{children}</ul>
}

const SAID: Record<Standing, ReactNode> = {
  settled: <Locale.CheckSettled />,
  started: <Locale.CheckStarted />,
  unneeded: <Locale.CheckUnneeded />,
  open: <Locale.CheckOpen />,
}

/** The box beside an item of a checklist: ticked, crossed through, or empty. What it says is written out for someone who hears it. */
function Box({ standing }: { standing: Standing }) {
  return (
    <span className={styles.box} data-standing={standing}>
      {standing === 'settled' ? <Icon name="check" weight="emphasis" /> : standing === 'unneeded' ? <Icon name="remove" /> : null}
      <span className={styles.said}>{SAID[standing]}</span>
    </span>
  )
}

export function Item({
  href,
  title,
  standing,
  meta,
  action,
  children,
}: {
  href?: string
  title: ReactNode
  /** On a checklist, whether it is checked off. */
  standing?: Standing
  meta?: ReactNode
  /** A form of its own, under it: what it says when it is refused takes the whole width. */
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <li className={standing ? styles.checked : styles.item}>
      {standing ? <Box standing={standing} /> : null}
      <div className={styles.text}>
        <p className={styles.title}>{href ? <TextLink render={<Link href={href} />}>{title}</TextLink> : title}</p>
        {children ? <p className={styles.about}>{children}</p> : null}
        {meta ? <p className={styles.about}>{meta}</p> : null}
        {action}
      </div>
    </li>
  )
}
