import { Fragment } from 'react'
import type { Metadata } from 'next'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { ActivityFeed, ActivityItem } from '@fairgarden/design/content/activity'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleVersions } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_locales'
import { AffiliatesOf, InUse } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_ui/InUse'
import { deliveredTo } from '@fairgarden/procedure/lib/deliveries'
import { adoptionCount, adoptionsOf, inForce } from '@fairgarden/procedure/lib/drafts'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Link } from '@fairgarden/procedure/lib/link'
import { minutesBehind } from '@fairgarden/procedure/lib/minutes'
import { pagesIn, pagingOf } from '@fairgarden/procedure/lib/paging'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import { OnMinutes } from '@fairgarden/procedure/lib/ui/OnMinutes'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Pages } from '@fairgarden/procedure/lib/ui/Pages'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Versions.text() }
}

/** "2 new, 3 changed". */
function Counts({ added, changed, removed }: Record<ChangeKind, number>) {
  const said = [
    added > 0 ? <LocaleVersions.CountAdded key="added" count={added} /> : null,
    changed > 0 ? <LocaleVersions.CountChanged key="changed" count={changed} /> : null,
    removed > 0 ? <LocaleVersions.CountRemoved key="removed" count={removed} /> : null,
  ].filter(Boolean)
  return said.map((each, index) => (
    <Fragment key={index}>
      {index > 0 ? ', ' : null}
      {each}
    </Fragment>
  ))
}

const A_PAGE = 25

/** Every version that has been in force, the latest first: who adopted it, when, and how much it changed. */
export default async function VersionsPage({ params, searchParams }: PageProps & { searchParams: Promise<{ page?: string }> }) {
  const { site } = await readerOf({ params, searchParams }, '/versions')
  const count = await adoptionCount(site.tenant)
  const paging = pagingOf(await searchParams, A_PAGE, count)
  const [versions, { adoption, handbook }] = await Promise.all([adoptionsOf(site.tenant, paging), inForce(site.tenant)])
  const [services, resting] = await Promise.all([deliveredTo(site), minutesBehind(site.tenant, versions.map(({ draft }) => draft))])
  const { organization } = handbook
  const names = await namesOf(site.tenant, versions.map(({ adoptedBy }) => adoptedBy).filter((by) => by !== BY_REPOSITORY), await Locale.Unnamed.text())
  return (
    <Page title={<Locale.Versions />} lede={<Locale.VersionsLede />}>
      {versions.length > 0 ? (
        <ActivityFeed aria-label={await LocaleVersions.VersionsHistory.text()}>
          {versions.map(({ number, title, adoptedAt, adoptedBy, changed, draft }) => {
            const rests = resting.get(draft)
            const byRepository = adoptedBy === BY_REPOSITORY
            const { value, timeZone } = localTo(organization, adoptedAt)
            return (
              <ActivityItem
                key={number}
                // One that an update of the site brought was adopted by nobody here: its title says so.
                actor={byRepository ? undefined : (names.get(adoptedBy) ?? adoptedBy)}
                time={
                  <time dateTime={value.toISOString()}>
                    <LocaleVersions.InForceFromDate date={{ value, timeZone }} />
                  </time>
                }
                detail={
                  <Stack tight>
                    {rests ? (
                      <Note>
                        <OnMinutes rests={rests} both={`/versions/${number}#decided`} />
                      </Note>
                    ) : null}
                    <Stack row>
                      {number === adoption?.number ? (
                        <Badge status="success">
                          <LocaleVersions.InForceNow />
                        </Badge>
                      ) : null}
                      {number === 1 ? (
                        <LocaleVersions.VersionFirst />
                      ) : (
                        <TextLink render={<Link href={`/versions/${number}#changed`} />}>
                          <Counts {...changed} />
                        </TextLink>
                      )}
                    </Stack>
                  </Stack>
                }
              >
                {byRepository ? null : (
                  <>
                    <LocaleVersions.DidAdopt />{' '}
                  </>
                )}
                <TextLink render={<Link href={`/versions/${number}`} />}>
                  <LocaleVersions.Version number={number} />: {byRepository ? <Locale.VersionFromRepositoryTitle /> : title}
                </TextLink>
              </ActivityItem>
            )
          })}
        </ActivityFeed>
      ) : (
        <Note>
          <LocaleVersions.NoVersions />
        </Note>
      )}
      <Pages path="/versions" page={paging.page} count={pagesIn(count, paging)} />
      {adoption ? (
        <>
          <InUse services={services.filter(({ follows }) => !follows)} version={adoption.number} />
          <AffiliatesOf services={services.filter(({ follows }) => follows)} version={adoption.number} within={handbook.pnp.changes.affiliatesWithin} organization={organization} now={new Date()} />
        </>
      ) : null}
    </Page>
  )
}
