import { Fragment } from 'react'
import type { Metadata } from 'next'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { adoptionsOf, inForce } from '@fairgarden/procedure/lib/drafts'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Versions.text() }
}

/** "2 new, 3 changed". */
function Counts({ added, changed, removed }: Record<ChangeKind, number>) {
  const said = [
    added > 0 ? <Locale.CountAdded key="added" count={added} /> : null,
    changed > 0 ? <Locale.CountChanged key="changed" count={changed} /> : null,
    removed > 0 ? <Locale.CountRemoved key="removed" count={removed} /> : null,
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
  const [versions, { handbook }] = await Promise.all([adoptionsOf(site.tenant), inForce(site.tenant)])
  const { organization } = handbook
  const names = await namesOf(site.tenant, versions.map(({ adoptedBy }) => adoptedBy), await Locale.Unnamed.text())
  return (
    <Page title={<Locale.Versions />} lede={<Locale.VersionsLede />}>
      {versions.length > 0 ? (
        <Rows>
          {versions.map(({ number, title, adoptedAt, adoptedBy, changed }, index) => (
            <Row
              key={number}
              level={2}
              href={`/versions/${number}`}
              title={
                <>
                  <Locale.Version number={number} />: {title}
                </>
              }
              meta={
                <>
                  {index === 0 ? (
                    <Badge status="success">
                      <Locale.InForceNow />
                    </Badge>
                  ) : null}{' '}
                  <Locale.VersionAdopted date={localTo(organization, adoptedAt)} name={names.get(adoptedBy) ?? adoptedBy} />
                </>
              }
            >
              {index === versions.length - 1 ? <Locale.VersionFirst /> : <Counts {...changed} />}
            </Row>
          ))}
        </Rows>
      ) : (
        <Note>
          <Locale.NoVersions />
        </Note>
      )}
    </Page>
  )
}
