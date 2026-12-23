import { Link } from '@fairgarden/procedure/lib/link'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'

/** The way back, and which draft it is back to. */
export function BackToDraft({ draft }: { draft: { id: string; title: string } }) {
  return (
    <Link href={`/drafts/${draft.id}`}>
      <Locale.BackToDraft />: {draft.title}
    </Link>
  )
}
