import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Committee } from '@fairgarden/procedure/lib/handbook/model'
import styles from './editor.module.css'

/** What a committee does, as a list. */
export function Handles({ committee: { handles = [] } }: { committee: Committee }) {
  if (handles.length === 0) return null
  return (
    <div className={styles.inner}>
      <span>
        <Locale.Handles />
      </span>
      <ul className={styles.list}>
        {handles.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}
