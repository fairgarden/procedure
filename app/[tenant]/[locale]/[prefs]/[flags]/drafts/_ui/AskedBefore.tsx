import { Link as TextLink } from '@fairgarden/design/actions/link'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { Link } from '@fairgarden/procedure/lib/link'

/** On something that a few questions wrote: the way back to them, which is easier than changing it by hand. */
export function AskedBefore({ draft, at }: { draft: string; at: string | undefined }) {
  if (!at) return null
  return (
    <p>
      <LocaleDrafts.AskedBefore /> <TextLink render={<Link href={`/drafts/${draft}/${at}`} />}><LocaleDrafts.AskedAgain /></TextLink>
    </p>
  )
}
