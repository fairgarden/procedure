import { Fragment } from 'react'
import type { Metadata } from 'next'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleVersions } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_locales'
import { AffiliatesOf, InUse } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_ui/InUse'
import { deliveredTo } from '@fairgarden/procedure/lib/deliveries'
import { adoptionsOf, inForce } from '@fairgarden/procedure/lib/drafts'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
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

/** Every version that has been in force, the latest first, and how much each one changed. */
export default async function VersionsPage({ params }: PageProps) {
  const { site } = await readerOf(params, '/versions')
  const [versions, { adoption, handbook }] = await Promise.all([adoptionsOf(site.tenant), inForce(site.tenant)])
  const services = await deliveredTo(site)
  const { organization } = handbook
  const names = await namesOf(site.tenant, versions.map(({ adoptedBy }) => adoptedBy).filter((by) => by !== BY_REPOSITORY), await Locale.Unnamed.text())
  return (
    <Page title={<Locale.Versions />} lede={<LocaleVersions.VersionsLede />}>
      {versions.length > 0 ? (
        <Rows>
          {versions.map(({ number, title, adoptedAt, adoptedBy, changed }, index) => (
            <Row
              key={number}
              level={2}
              href={`/versions/${number}`}
              title={
                <>
                  <LocaleVersions.Version number={number} />: {adoptedBy === BY_REPOSITORY ? <Locale.VersionFromRepositoryTitle /> : title}
                </>
              }
              meta={
                <>
                  {index === 0 ? (
                    <Badge status="success">
                      <LocaleVersions.InForceNow />
                    </Badge>
                  ) : null}{' '}
                  {adoptedBy === BY_REPOSITORY ? (
                    <LocaleVersions.VersionFromRepository date={localTo(organization, adoptedAt)} />
                  ) : (
                    <LocaleVersions.VersionAdopted date={localTo(organization, adoptedAt)} name={names.get(adoptedBy) ?? adoptedBy} />
                  )}
                </>
              }
            >
              {index === versions.length - 1 ? <LocaleVersions.VersionFirst /> : <Counts {...changed} />}
            </Row>
          ))}
        </Rows>
      ) : (
        <Note>
          <LocaleVersions.NoVersions />
        </Note>
      )}
      {adoption ? (
        <>
          <InUse services={services.filter(({ follows }) => !follows)} version={adoption.number} />
          <AffiliatesOf services={services.filter(({ follows }) => follows)} version={adoption.number} within={handbook.pnp.changes.affiliatesWithin} organization={organization} now={new Date()} />
        </>
      ) : null}
    </Page>
  )
}
