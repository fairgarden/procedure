import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { UpdateList } from '@fairgarden/procedure/lib/ui/Updates'
import { settleUpdate } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { foundInDraft } from '@fairgarden/procedure/lib/checklist-page'
import { updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { keptIn } from '@fairgarden/procedure/lib/kept'
import { FoundSection } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.DraftUpdates.text() }
}

/** What has been improved in what a draft was written from, each to use in it or keep as it is; and what does not go together in it. */
export default async function DraftUpdatesPage({ params, searchParams }: PageProps<DraftParams>) {
  const { site, place, draft, handbook } = await editorOf({ params, searchParams }, '/updates')
  const updates = updatesIn(handbook, await keptIn(site.tenant))
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.DraftUpdates />} lede={<LocaleDrafts.DraftUpdatesLede />}>
      <UpdateList updates={updates} handbook={handbook} settle={settleUpdate.bind(null, place, draft.id)} draft={draft.id} />
      <FoundSection found={await foundInDraft(site, handbook)} handbook={handbook} draft={draft.id} />
    </Page>
  )
}
