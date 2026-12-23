import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Position } from '@fairgarden/procedure/lib/handbook/model'
import { Prose } from './PolicyText'
import styles from './positions.module.css'

const WAYS = { elected: <Locale.ChosenElected />, appointed: <Locale.ChosenAppointed />, volunteers: <Locale.ChosenVolunteers /> }

/** Positions, with what each does. */
export function Positions({ positions }: { positions: readonly Position[] }) {
  return (
    <ul className={styles.positions}>
      {positions.map(({ id, title, duties, chosen }) => (
        <li key={id}>
          <p>
            <strong>{title}</strong> {chosen ? <Badge variant="static">{WAYS[chosen]}</Badge> : null}
          </p>
          <Prose>{duties}</Prose>
        </li>
      ))}
    </ul>
  )
}
