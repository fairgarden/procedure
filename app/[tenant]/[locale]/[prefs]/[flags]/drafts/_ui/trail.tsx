import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Crumb } from '@fairgarden/procedure/lib/ui/Trail'

/** The list of drafts, which every page of one is under. */
export const DRAFTS: Crumb = { label: <Locale.NavDrafts />, href: '/drafts' }

/** The pages over one of a draft's own: the list, the draft, and then whatever is `between` the draft and it. */
export const trailOf = ({ id, title }: { id: string; title: string }, ...between: readonly Crumb[]): Crumb[] => [DRAFTS, { label: title, href: `/drafts/${id}` }, ...between]
