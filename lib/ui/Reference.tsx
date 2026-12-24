import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { chapterOf, type Home } from '@fairgarden/procedure/lib/handbook/placement'

/** "Section 2.3" for a policy in the bylaws, and "Policy 2.1" for one in the P&P. */
export function Reference({ home }: { home: Home | undefined }) {
  if (!home) return null
  const [part, number] = home.number
  // In a document, its own heading, as it prints it.
  if (home.heading !== undefined) return home.item ? <Locale.HeadingItemNumber heading={home.heading} item={home.item} /> : home.heading
  if (home.place === 'bylaws' && home.item) return <Locale.SectionItemNumber article={part} number={number} item={home.item} />
  return home.place === 'bylaws' ? <Locale.SectionNumber article={part} number={number} /> : <Locale.PolicyNumber chapter={part} number={number} />
}

/** "Procedure 2.1". */
export function ProcedureReference({ handbook, id }: { handbook: Handbook; id: Id }) {
  const [chapter, number] = chapterOf(handbook, id)?.number ?? []
  return chapter && number ? <Locale.ProcedureNumber chapter={chapter} number={number} /> : null
}
