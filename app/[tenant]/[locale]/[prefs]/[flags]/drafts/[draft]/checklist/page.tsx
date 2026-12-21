import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { listedIn, othersIn } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { aboutOf } from '@fairgarden/procedure/lib/handbook/about'
import { asTheyAre } from '@fairgarden/procedure/lib/kept'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { ChecklistAbout, ChecklistOthers } from '@fairgarden/procedure/lib/ui/ChecklistOthers'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** The checklist as a draft has it, with what each item asks. */
export default async function DraftChecklistPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook: written } = await editorOf(params, '/checklist')
  const handbook = await asTheyAre(draft.tenant, written)
  // What the draft settles and is not in force yet is still being drafted.
  const now = await inForce(draft.tenant)
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<Locale.Checklist />} lede={<Locale.ChecklistLede />}>
      <ChecklistAbout about={aboutOf(handbook)} place={place} />
      <Checklist listed={listedIn(handbook, draft.id, now.handbook)} full />
      <ChecklistOthers others={othersIn(handbook, `/drafts/${draft.id}/checklist`)} />
    </Page>
  )
}
