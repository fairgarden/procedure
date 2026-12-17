import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { announcedHandbook, draftHandbook, progressOf, savedHandbook } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.WhatChanges.text() }
}

/** Everything a draft changes, beside what is in force now: what it would be, if it were adopted as it is being written. Or what has changed in it since the members were told of it. */
export default async function ChangesPage({ params, searchParams }: { params: Promise<DraftParams>; searchParams: Promise<{ since?: string }> }) {
  const { draft } = await draftOf(params, '/changes')
  const announced = (await searchParams).since === 'announced' ? await announcedHandbook(draft) : undefined
  const { current, merged } = await progressOf(draft)
  // What is being typed counts too; until it has caught up, only what is saved can be put on top of what is in force.
  const after = announced ? await savedHandbook(draft) : draft.working ? await draftHandbook(draft) : merged
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={announced ? <LocaleDrafts.WhatChangedSince /> : <LocaleDrafts.WhatChanges />}>
      <Changes
        before={announced ?? current}
        after={after}
        beforeLabel={announced ? <LocaleDrafts.AsAnnounced /> : <LocaleDrafts.Before />}
        afterLabel={<LocaleDrafts.After />}
        nothing={<LocaleDrafts.ChangesNothing />}
      />
    </Page>
  )
}
