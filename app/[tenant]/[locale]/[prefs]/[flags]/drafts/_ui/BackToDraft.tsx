import { Link } from '@fairgarden/procedure/lib/link'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'

/** The way back, and which draft it is back to. */
export function BackToDraft({ draft }: { draft: { id: string; title: string } }) {
  return (
    <Link href={`/drafts/${draft.id}`}>
      <LocaleDrafts.BackToDraft />: {draft.title}
    </Link>
  )
}
