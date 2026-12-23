import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { whenInEnglish, type Clash } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { Item, Items } from './Items'

/**
 * Regular meetings on the same day as another that some of the same people go
 * to: each with when the two are, and where its own day is changed.
 */
export function ClashList({ clashes, href }: { clashes: readonly Clash[]; /** Where the policy that says when is read or changed. */ href?: (clash: Clash) => string }) {
  return (
    <Items>
      {clashes.map((clash) => {
        const { ours, theirs, of, title, other = '' } = clash
        return (
          <Item key={`${ours.policy} ${of?.id ?? ''} ${theirs.policy}`} href={href?.(clash)} title={title}>
            <Locale.ClashOurs when={whenInEnglish(ours)} />{' '}
            {of ? (
              <Locale.ClashTheirs name={of.name} who={theirs.who} when={whenInEnglish(theirs)} />
            ) : (
              <Locale.ClashOwn title={other} when={whenInEnglish(theirs)} />
            )}
          </Item>
        )
      })}
    </Items>
  )
}
