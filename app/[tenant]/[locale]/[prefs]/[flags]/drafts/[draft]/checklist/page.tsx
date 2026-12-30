import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { apartFrom, listedIn, othersIn } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { aboutOf } from '@fairgarden/procedure/lib/handbook/about'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { ChecklistAbout, ChecklistOthers } from '@fairgarden/procedure/lib/ui/ChecklistOthers'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** The checklist as a draft has it, with what each item asks. */
export default async function DraftChecklistPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/checklist')
  // What the draft settles and is not in force yet is still being drafted.
  const now = await inForce(draft.tenant)
  const listed = listedIn(handbook, draft.id, now.handbook)
  const { beside, rest } = apartFrom(listed, othersIn(handbook, `/drafts/${draft.id}/checklist`))
  return (
    <Page trail={trailOf(draft)} title={<Locale.Checklist />} lede={<Locale.ChecklistLede />}>
      <ChecklistAbout about={aboutOf(handbook)} place={place} />
      <Checklist listed={listed} beside={beside} full />
      <ChecklistOthers others={rest} />
    </Page>
  )
}
