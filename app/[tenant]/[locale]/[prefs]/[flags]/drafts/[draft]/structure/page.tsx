import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { StructureEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/StructureEditor'
import { saveStructure } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Structure.text() }
}

/** The positions and committees there are, apart from anybody in them. */
export default async function StructurePage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/structure')
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.Structure />} lede={<LocaleDrafts.StructureLede />}>
      <StructureEditor handbook={handbook} action={saveStructure.bind(null, place, draft.id)} seen="" />
    </Page>
  )
}
