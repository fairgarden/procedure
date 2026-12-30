import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { announcedHandbook, savedHandbook, seenHandbook } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { href } from '@fairgarden/procedure/lib/href'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

type Props = {
  params: Promise<DraftParams>
  /** `announced`, or the version that they had in front of them. */
  searchParams: Promise<{ since?: string | string[] }>
}

const ANNOUNCED = 'announced'

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: (await searchParams).since === ANNOUNCED ? await LocaleDrafts.WhatChangedSince.text() : await LocaleDrafts.ChangedSinceYouSaw.text() }
}

/**
 * What has changed in a draft since the members were told of it, for whoever
 * says whether it goes any further; or since somebody opened a page of it,
 * who pressed a button there that was about what it said then. All that it
 * changes is a part of its own page, which is where this goes for anything
 * else.
 */
export default async function ChangesPage({ params, searchParams }: Props) {
  const { draft, place } = await draftOf({ params, searchParams }, '/changes')
  const { since } = await searchParams
  const isAnnounced = since === ANNOUNCED
  const before = isAnnounced ? await announcedHandbook(draft) : typeof since === 'string' ? await seenHandbook(draft, since) : undefined
  if (!before) redirect(href(`/drafts/${draft.id}#changes`, place))
  return (
    <Page trail={trailOf(draft)} title={isAnnounced ? <LocaleDrafts.WhatChangedSince /> : <LocaleDrafts.ChangedSinceYouSaw />}>
      <Changes before={before} after={await savedHandbook(draft)} beforeLabel={isAnnounced ? <LocaleDrafts.AsAnnounced /> : <LocaleDrafts.AsYouSawIt />} afterLabel={<LocaleDrafts.After />} nothing={<LocaleDrafts.ChangesNothing />} />
    </Page>
  )
}
