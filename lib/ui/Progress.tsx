'use client'

import { Meter, MeterPanel } from '@fairgarden/design/feedback/meter'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'

/**
 * How much of a list is checked off: a box for each thing on it, filled for
 * each that is adopted. What is being drafted, and what the group does
 * without, the words say beside it.
 */
export function Progress({ label, settled, drafting = 0, unneeded = 0, total }: { label: string; settled: number; drafting?: number; unneeded?: number; total: number }) {
  const said = useText(Locale.CheckedOff, { settled, total, drafting, unneeded })
  return (
    <MeterPanel>
      <Meter kind="steps" label={label} value={settled} max={total} formatValue={() => said} getAriaValueText={() => said} />
    </MeterPanel>
  )
}
