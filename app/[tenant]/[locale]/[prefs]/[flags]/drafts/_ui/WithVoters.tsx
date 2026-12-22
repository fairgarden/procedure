import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { linesGiven } from '@fairgarden/procedure/lib/handbook/budget-changes'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { Note } from '@fairgarden/procedure/lib/ui/Page'

/** That whoever votes at its meetings adopts a policy outside the bylaws, as they do the budget, and so has to again when it changes. Nothing over any other. */
export function WithVoters({ handbook, id }: { handbook: Handbook; id: Id }) {
  const home = homesOf(handbook).get(id)
  if (home?.place !== 'pnp' || handbook.pnp.chapters.find((chapter) => chapter.id === home.part)?.adoptedBy !== 'membership') return null
  // A parent's is for its own members to change, and not for these.
  if (holderOf(handbook, { kind: 'chapters', id: home.part })) return null
  return (
    <Note>
      <LocaleDrafts.PlacedWithVoters voters={votersOf(handbook.organization).many} /> {linesGiven(handbook, handbook.policies[id]) ? <LocaleDrafts.PlacedWithLines /> : null}
    </Note>
  )
}
