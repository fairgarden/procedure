import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { canPromote, draftCount, draftsOf, inForce, OVER } from '@fairgarden/procedure/lib/drafts'
import { blankCandidates, candidatesIn, oursIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { asTheyAre } from '@fairgarden/procedure/lib/kept'
import { Link } from '@fairgarden/procedure/lib/link'
import { pagesIn, pagingOf } from '@fairgarden/procedure/lib/paging'
import { DraftRows, saidOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftRows'
import { StartDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/StartDraft'
import { GroupName, groupsIn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Pages } from '@fairgarden/procedure/lib/ui/Pages'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts } from './_locales'
import { startDraft } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Drafts.text() }
}

const A_PAGE = 25
/** Of what is finished: the rest have a page of their own. */
const LATEST = 5

/** Every draft underway, and the way to start one. */
export default async function DraftsPage({ params, searchParams }: PageProps & { searchParams: Promise<{ page?: string }> }) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/drafts')
  const [underwayCount, { adoption, handbook: now }] = await Promise.all([draftCount(site.tenant), inForce(site.tenant)])
  const paging = pagingOf(await searchParams, A_PAGE, underwayCount)
  const [underway, finished, finishedCount] = await Promise.all([
    draftsOf(site.tenant, undefined, { ...paging, today: dayOf(now.organization, new Date()) }),
    draftsOf(site.tenant, OVER, { limit: LATEST }),
    draftCount(site.tenant, OVER),
  ])
  const handbook = await asTheyAre(site, now)
  const { names, known } = await saidOf(site.tenant, handbook, [...underway, ...finished])

  return (
    <Page title={<LocaleDrafts.Drafts />} lede={<Locale.DraftsLede />}>
      {underway.length > 0 ? (
        <DraftRows drafts={underway} names={names} known={known} organization={handbook.organization} level={2} />
      ) : (
        <Note>
          {finished.length > 0 ? <Locale.NoDrafts /> : <LocaleDrafts.NoDrafts />}
        </Note>
      )}
      <Pages path="/drafts" page={paging.page} count={pagesIn(underwayCount, paging)} />
      {canPromote() ? (
        <Stack row>
          <Button render={<Link href="/drafts/promote" />} nativeButton={false}>
            <LocaleDrafts.Promote />
          </Button>
        </Stack>
      ) : null}
      {/* Before there is anything, this is the quick way in: the form under it is for one thing at a time. */}
      {!adoption && underwayCount === 0 && standing.drafts ? (
        <Section title={<Locale.FirstTitle />}>
          <p>
            <Locale.FirstAbout />
          </p>
          <Stack row>
            <Button variant="solid" render={<Link href="/drafts/start" />} nativeButton={false}>
              <Locale.FirstStart />
            </Button>
            <Button render={<Link href="/drafts/start/existing" />} nativeButton={false}>
              <Locale.FirstHave />
            </Button>
          </Stack>
        </Section>
      ) : null}
      <Section title={<LocaleDrafts.NewDraft />}>
        {standing.drafts ? (
          <StartDraft
            action={startDraft.bind(null, place)}
            ours={oursIn(handbook)}
            candidates={candidatesIn(handbook)}
            blanks={blankCandidates()}
            groups={groupsIn(known).map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))}
          />
        ) : (
          <Note>
            <LocaleDrafts.CannotDraft />
          </Note>
        )}
      </Section>
      {finished.length > 0 ? (
        <Section title={<LocaleDrafts.DraftsFinished />}>
          <DraftRows drafts={finished} names={names} known={known} organization={handbook.organization} level={3} />
          {finishedCount > finished.length ? (
            <Stack row>
              <Button render={<Link href="/drafts/finished" />} nativeButton={false}>
                <LocaleDrafts.DraftsFinishedAll count={finishedCount} />
              </Button>
            </Stack>
          ) : null}
        </Section>
      ) : null}
    </Page>
  )
}
