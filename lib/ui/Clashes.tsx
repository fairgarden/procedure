import type { ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Clash } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { beforePoint } from '@fairgarden/procedure/lib/handbook/english'
import { whenInEnglish } from '@fairgarden/procedure/lib/handbook/regular-days'
import { Item, Items } from './Items'
import { wholeTimes } from './whole-times'

/** When one is, at the end of a sentence. */
const when = (day: Parameters<typeof whenInEnglish>[0]) => wholeTimes(beforePoint(whenInEnglish(day)))

export const clashKey = ({ ours, theirs, of }: Clash): string => `${'policy' in ours ? ours.policy : `committees/${ours.committee}`} ${of?.id ?? ''} ${theirs.policy}`

/** One of them: when the two are, and with `href`, where its own day is read or changed. What is to be done goes under, as `children`, where the list doesn't say. */
export function ClashItem({ clash: { ours, theirs, of, title, other = '' }, href, children }: { clash: Clash; href?: string; children?: ReactNode }) {
  return (
    <Item href={href} title={title}>
      <Locale.ClashOurs when={when(ours)} />{' '}
      {of ? (
        <Locale.ClashTheirs name={of.name} who={theirs.who} when={when(theirs)} />
      ) : (
        <Locale.ClashOwn title={other} when={when(theirs)} />
      )}
      {children ? <> {children}</> : null}
    </Item>
  )
}

/** Regular meetings on the same day as another that some of the same people go to. */
export function ClashList({ clashes }: { clashes: readonly Clash[] }) {
  return (
    <Items>
      {clashes.map((clash) => (
        <ClashItem key={clashKey(clash)} clash={clash} />
      ))}
    </Items>
  )
}
