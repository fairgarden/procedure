import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { DraftRows, saidOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftRows'
import { DRAFTS } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { draftCount, draftsOf, inForce, OVER } from '@fairgarden/procedure/lib/drafts'
import { pagesIn, pagingOf } from '@fairgarden/procedure/lib/paging'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { Pages } from '@fairgarden/procedure/lib/ui/Pages'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.DraftsFinishedTitle.text() }
}

const A_PAGE = 25

/** Every draft that is over, the latest first. */
export default async function FinishedPage({ params, searchParams }: PageProps & { searchParams: Promise<{ page?: string }> }) {
  const { site } = await readerOf({ params, searchParams }, '/drafts/finished')
  const count = await draftCount(site.tenant, OVER)
  const paging = pagingOf(await searchParams, A_PAGE, count)
  const [drafts, { handbook }] = await Promise.all([draftsOf(site.tenant, OVER, paging), inForce(site.tenant)])
  const { names, known } = await saidOf(site.tenant, handbook, drafts)
  return (
    <Page trail={[DRAFTS]} title={<Locale.DraftsFinishedTitle />} lede={<Locale.DraftsFinishedLede />}>
      {drafts.length > 0 ? (
        <DraftRows drafts={drafts} names={names} known={known} organization={handbook.organization} level={2} />
      ) : (
        <Note>
          <LocaleDrafts.DraftsFinishedNone />
        </Note>
      )}
      <Pages path="/drafts/finished" page={paging.page} count={pagesIn(count, paging)} />
    </Page>
  )
}
