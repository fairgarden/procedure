import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { saveOutline } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OutlineEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/OutlineEditor'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Outline.text() }
}

/** How the P&P is laid out, and which committee looks after each part. */
export default async function OutlinePage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/outline')
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.Outline />} lede={<LocaleDrafts.OutlineLede />}>
      <OutlineEditor
        handbook={{ ...handbook, pnp: { ...handbook.pnp, chapters: handbook.pnp.chapters.filter(({ id }) => !holderOf(handbook, { kind: 'chapters', id })) } }}
        timeZones={Intl.supportedValuesOf('timeZone')}
        action={saveOutline.bind(null, place, draft.id)} seen={digestOf(handbook.pnp.chapters)} />
    </Page>
  )
}
