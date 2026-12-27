import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Icon } from '@fairgarden/design/foundations/icon'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ListedStanding } from '@fairgarden/procedure/lib/checklist-page'
import { Link } from '@fairgarden/procedure/lib/link'
import styles from './items.module.css'

/** A short list inside a page: things to open, each with a line about it, or a checklist of them. */
export function Items({ children }: { children: ReactNode }) {
  return <ul className={styles.items}>{children}</ul>
}

/** Or `optional`, for what is on nobody's list until they take it up: with no box, since nobody lacks it, and what it is said under it, for everybody. */
type Checked = ListedStanding | 'optional'

const SAID: Partial<Record<Checked, ReactNode>> = {
  settled: <Locale.CheckSettled />,
  drafting: <Locale.CheckDrafting />,
  started: <Locale.CheckStarted />,
  unneeded: <Locale.CheckUnneeded />,
  open: <Locale.CheckOpen />,
}

/** The box beside an item of a checklist: ticked, half filled while it is being drafted, crossed through, or empty. What it says is written out for someone who hears it. */
function Box({ standing, said = SAID[standing] }: { standing: Checked; said?: ReactNode }) {
  return (
    <span className={styles.box} data-standing={standing}>
      {standing === 'settled' ? <Icon name="check" weight="emphasis" /> : standing === 'unneeded' ? <Icon name="remove" /> : null}
      {said ? <span className={styles.said}>{said}</span> : null}
    </span>
  )
}

export function Item({
  href,
  title,
  standing,
  said,
  meta,
  action,
  children,
}: {
  href?: string
  title: ReactNode
  /** On a checklist, whether it is checked off. */
  standing?: Checked
  /** What its box says to somebody who hears it, where the title is not of a thing to check off: “Not yet: Some checks do not pass” would say the opposite. */
  said?: ReactNode
  meta?: ReactNode
  /** A form of its own, under it: what it says when it is refused takes the whole width. Or the count of a vote, which is no sentence. */
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <li className={standing ? styles.checked : styles.item}>
      {standing ? <Box standing={standing} said={said} /> : null}
      <div className={styles.text}>
        <p className={styles.title}>{href ? <TextLink render={<Link href={href} />}>{title}</TextLink> : title}</p>
        {children ? <p className={styles.about}>{children}</p> : null}
        {meta ? <p className={styles.about}>{meta}</p> : null}
        {action}
      </div>
    </li>
  )
}
