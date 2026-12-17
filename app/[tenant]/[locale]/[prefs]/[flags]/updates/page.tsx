import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { UpdateList } from '@fairgarden/procedure/lib/ui/Updates'
import { settleUpdate, startUpdating } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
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
 * over there.
 */
export default async function UpdatesPage({ params }: PageProps) {
  const { site, place, standing } = await readerOf(params, '/updates')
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
            <Stack row>
              <OneButton action={startUpdating.bind(null, place, await Locale.UpdatesDraftTitle.text())} intent="start" solid>
                <Locale.UpdatesStart />
              </OneButton>
            </Stack>
          ) : null}
          <UpdateList updates={updates} handbook={handbook} settle={settleUpdate.bind(null, place, null)} />
        </>
      ) : (
        <Note>
          <Locale.UpdatesReadingNote />
        </Note>
      )}
    </Page>
  )
}
