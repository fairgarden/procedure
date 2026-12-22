import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { Note } from '@fairgarden/procedure/lib/ui/Page'
import { WithVoters } from './WithVoters'

/** Where a policy is, and what it takes to change it there: said while it is written, before anybody finds out. */
export function Placed({ handbook, id }: { handbook: Handbook; id: Id }) {
  const home = homesOf(handbook).get(id)
  if (!home) return null
  if (home.place === 'bylaws') {
    return (
      <Note>
        <LocaleDrafts.PlacedInBylaws />
      </Note>
    )
  }
  return (
    WithVoters({ handbook, id }) ?? (
      <Note>
        <LocaleDrafts.PlacedInPnp />
      </Note>
    )
  )
}
