'use client'

import { Meter, MeterPanel } from '@fairgarden/design/feedback/meter'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'

/** How much of a list is checked off: a box for each thing on it. */
export function Progress({ label, settled, total }: { label: string; settled: number; total: number }) {
  const said = useText(Locale.CheckedOff, { settled, total })
  return (
    <MeterPanel>
      <Meter kind="steps" label={label} value={settled} max={total} formatValue={() => said} getAriaValueText={() => said} />
    </MeterPanel>
  )
}
