import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { DraftState as State } from '@fairgarden/procedure/lib/schema'

/** Where a draft has got to. */
export function DraftState({ state }: { state: State }) {
  if (state === 'review') {
    return (
      <Badge status="info">
        <Locale.StateReview />
      </Badge>
    )
  }
  if (state === 'approved') {
    return (
      <Badge status="info">
        <Locale.StateApproved />
      </Badge>
    )
  }
  if (state === 'adopted') {
    return (
      <Badge status="success">
        <Locale.StateAdopted />
      </Badge>
    )
  }
  return <Badge variant="static">{state === 'closed' ? <Locale.StateClosed /> : <Locale.StateOpen />}</Badge>
}
