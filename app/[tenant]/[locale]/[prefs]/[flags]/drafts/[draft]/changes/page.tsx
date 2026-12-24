import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { announcedHandbook, savedHandbook } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { href } from '@fairgarden/procedure/lib/href'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.WhatChangedSince.text() }
}

/** What has changed in a draft since the members were told of it, for whoever says whether it goes any further. All that it changes is a part of its own page, which is where this goes for anything else. */
export default async function ChangesPage({ params, searchParams }: { params: Promise<DraftParams>; searchParams: Promise<{ since?: string }> }) {
  const { draft, place } = await draftOf(params, '/changes')
  const announced = (await searchParams).since === 'announced' ? await announcedHandbook(draft) : undefined
  if (!announced) redirect(href(`/drafts/${draft.id}#changes`, place))
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.WhatChangedSince />}>
      <Changes before={announced} after={await savedHandbook(draft)} beforeLabel={<LocaleDrafts.AsAnnounced />} afterLabel={<LocaleDrafts.After />} nothing={<LocaleDrafts.ChangesNothing />} />
    </Page>
  )
}
