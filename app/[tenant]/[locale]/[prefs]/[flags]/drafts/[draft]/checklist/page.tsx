import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { listedIn } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** The checklist as a draft has it, with what each item asks. */
export default async function DraftChecklistPage({ params }: { params: Promise<DraftParams> }) {
  const { draft, handbook } = await editorOf(params, '/checklist')
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<Locale.Checklist />} lede={<Locale.ChecklistLede />}>
      <Checklist listed={listedIn(handbook, draft.id)} full />
    </Page>
  )
}
