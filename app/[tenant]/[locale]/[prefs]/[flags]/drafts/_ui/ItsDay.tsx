import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { dayCame, type Draft } from '@fairgarden/procedure/lib/drafts'
import type { Organization } from '@fairgarden/procedure/lib/handbook/model'

/** That the day a draft in review takes effect has come, before what else is said of it: an officer has to adopt it, and nobody else tells them. */
export function ItsDay({ draft, organization }: { draft: Draft; organization: Pick<Organization, 'timeZone'> }) {
  const came = dayCame(draft, organization)
  if (!came) return null
  return <>{came.today ? <Locale.TakesEffectToday /> : <Locale.TookNoEffect date={new Date(`${came.on}T12:00:00Z`)} />} · </>
}
