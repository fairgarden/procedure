'use client'

import { Meter, MeterPanel } from '@fairgarden/design/feedback/meter'
import { useText } from '@fairgarden/localization/locale'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import styles from './checklist.module.css'

/**
 * How much of a list is checked off: a box for each thing on it, filled for
 * each that is adopted. What is being drafted, and what the group does
 * without, the words say under it: beside the count they would push the name
 * of the list off its line.
 */
export function Progress({ settled, drafting = 0, unneeded = 0, total }: { settled: number; drafting?: number; unneeded?: number; total: number }) {
  const said = useText(Locale.CheckedOff, { settled, total, drafting, unneeded })
  const counted = useText(Locale.CheckedOff, { settled, total, drafting: 0, unneeded: 0 })
  const besides = useText(Locale.MilestoneBesides, { drafting, unneeded })
  return (
    <div className={styles.progress}>
      <MeterPanel>
        <Meter kind="steps" label={<Locale.MilestoneCheckedOff />} value={settled} max={Math.max(total, 1)} formatValue={() => counted} getAriaValueText={() => said} />
      </MeterPanel>
      {drafting + unneeded > 0 ? <p className={`${type.typeSmall} ${styles.besides}`}>{besides}</p> : null}
    </div>
  )
}
