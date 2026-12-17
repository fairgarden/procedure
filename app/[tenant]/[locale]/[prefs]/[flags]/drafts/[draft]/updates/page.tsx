import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { UpdateList } from '@fairgarden/procedure/lib/ui/Updates'
import { settleUpdate } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { keptIn } from '@fairgarden/procedure/lib/kept'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.DraftUpdates.text() }
}

/** What has been improved in what a draft was written from, each to use in it or keep as it is. */
export default async function DraftUpdatesPage({ params }: { params: Promise<DraftParams> }) {
  const { site, place, draft, handbook } = await editorOf(params, '/updates')
  const updates = updatesIn(handbook, await keptIn(site.tenant))
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.DraftUpdates />} lede={<LocaleDrafts.DraftUpdatesLede />}>
      <UpdateList updates={updates} handbook={handbook} settle={settleUpdate.bind(null, place, draft.id)} draft={draft.id} />
    </Page>
  )
}
