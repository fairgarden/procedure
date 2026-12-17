'use client'

import type { ReactNode } from 'react'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { shareName } from '@fairgarden/procedure/lib/handbook/english'
import { SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'

/** Those that rules are usually written with. A third is kept as one: 33% of 9 is another number. */
const USUAL = [
  [1, 10],
  [1, 5],
  [1, 4],
  [1, 3],
  [2, 5],
  [1, 2],
  [3, 5],
  [2, 3],
  [3, 4],
  [4, 5],
  [9, 10],
  [1, 1],
] as const

const about = (numerator: number, denominator: number): string => {
  const name = shareName(numerator, denominator)
  return name.endsWith('%') ? name : `${name[0].toUpperCase()}${name.slice(1)} (${Math.round((numerator * 100) / denominator)}%)`
}

/** A share of something: one of the usual ones, or any percentage. Read back by `readShare`. */
export function ShareField({ name, label, value: { numerator, denominator } }: { name: string; label: ReactNode; value: { numerator: number; denominator: number } }) {
  const another = useText(LocaleDrafts.SharePercentOther)
  // One that was typed is written in hundredths, or thousandths, and stays typed.
  const typed = denominator === 100 || denominator === 1000
  const usual = USUAL.find(([n, d]) => n * denominator === d * numerator)
  const kept = typed ? 'percent' : usual ? usual.join('/') : `${numerator}/${denominator}`
  const items = [
    ...USUAL.map(([n, d]) => ({ value: `${n}/${d}`, label: about(n, d) })),
    ...(typed || usual ? [] : [{ value: kept, label: about(numerator, denominator) }]),
    { value: 'percent', label: another },
  ]
  return (
    <>
      <SelectField saves name={`${name}.share`} label={label} items={items} defaultValue={kept} />
      {typed ? <TextField name={`${name}.percent`} label={<LocaleDrafts.SharePercent />} numeric chars={5} suffix="%" defaultValue={(numerator * 100) / denominator} /> : null}
    </>
  )
}
