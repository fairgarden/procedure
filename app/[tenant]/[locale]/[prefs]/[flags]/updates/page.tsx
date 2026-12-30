import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { UpdateList } from '@fairgarden/procedure/lib/ui/Updates'
import { settleUpdate, startUpdating } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { foundInDraft } from '@fairgarden/procedure/lib/checklist-page'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { FoundSection } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { updatesNow } from '@fairgarden/procedure/lib/updates-page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.UpdatesTitle.text() }
}

/**
 * What has been improved in the questions and examples that what is in force
 * was written from: each to keep as it is here, or to look over in a draft,
 * since only a draft changes what is in force. Where a draft is open for that,
 * or nothing is in force and somebody is writing the first, they are looked
 * over there. Under them, what does not go together in what is in force: an
 * answer that has been changed since can leave another policy behind.
 */
export default async function UpdatesPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/updates')
  const { updates, handbook, draft, underway } = await updatesNow(site.tenant, standing)
  if (draft) redirect(href(`/drafts/${draft.id}/updates`, place))
  return (
    <Page title={<Locale.UpdatesTitle />} lede={<Locale.UpdatesLede />}>
      {underway ? (
        <Note>
          <Locale.UpdatesUnderway title={underway.title} />{' '}
          <Link href={`/drafts/${underway.id}`}>
            <Locale.UpdatesUnderwaySee />
          </Link>
        </Note>
      ) : null}
      {standing.drafts ? (
        <>
          {updates.length > 0 && !underway ? (
            <OneButton action={startUpdating.bind(null, place, await Locale.UpdatesDraftTitle.text())} intent="start" solid icon="arrow_forward">
              <Locale.UpdatesStart />
            </OneButton>
          ) : null}
          <UpdateList updates={updates} handbook={handbook} settle={settleUpdate.bind(null, place, null)} />
        </>
      ) : (
        <Note>
          <Locale.UpdatesReadingNote />
        </Note>
      )}
      <FoundSection found={await foundInDraft(site, handbook)} handbook={handbook} />
    </Page>
  )
}
