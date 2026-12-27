import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { SaidOtherwise } from '@fairgarden/procedure/lib/handbook/name-tags'

/** What color the words of a policy say a name tag is, and what color the apps go by. */
export function ColorOtherwise({ said = 'white', color, what }: Partial<Pick<SaidOtherwise, 'said' | 'color' | 'what'>>) {
  if (!color) return <Locale.ColorOtherwiseNobody said={said} />
  return what ? <Locale.ColorOtherwise said={said} color={color} what={what} /> : <Locale.ColorOtherwiseRest said={said} color={color} />
}
