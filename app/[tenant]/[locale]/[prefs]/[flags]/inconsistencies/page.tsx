import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { settleInconsistency, startReviewing } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { checklistNow, countFound } from '@fairgarden/procedure/lib/checklist-page'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { ComparedSection, FoundSection, InconsistencyDetails } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { RepositoryNote } from '@fairgarden/procedure/lib/ui/InRepository'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.InconsistenciesTitle.text() }
}

/**
 * Where what is in force disagrees with itself: each to settle in a draft,
 * since only a draft changes what is in force, or to see in the one settling
 * it. While nothing is in force, the draft somebody is writing has them.
 */
export default async function InconsistenciesPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/inconsistencies')
  const { handbook, inconsistencies, found, writing } = await checklistNow(site, standing)
  if (writing) redirect(href(`/drafts/${writing.id}/inconsistencies`, place))
  return (
    <Page trail={[{ label: <Locale.NavOverview />, href: '/' }]} title={<Locale.InconsistenciesTitle />} lede={<Locale.InconsistenciesLede />}>
      {inconsistencies.length + countFound(found) === 0 ? (
        <Note>
          <Locale.InconsistenciesNone />
        </Note>
      ) : !standing.drafts ? (
        <Note>
          <Locale.InconsistenciesReadingNote />
        </Note>
      ) : null}
      {inconsistencies.map(({ inconsistency, draft, href: there }) => (
        <InconsistencyDetails key={inconsistency.id} inconsistency={inconsistency} handbook={handbook} hrefOf={(id) => `/policies/${id}`}>
          {draft ? (
            <Note>
              <Locale.InconsistencyInDraft title={draft} />{' '}
              <Link href={there}>
                <Locale.InconsistencySeeDraft />
              </Link>
            </Note>
          ) : isFixed(handbook, { kind: 'inconsistencies', id: inconsistency.id }) ? (
            <RepositoryNote handbook={handbook} />
          ) : standing.drafts ? (
            <OneButton action={settleInconsistency.bind(null, place, null, inconsistency.id)} intent="start">
              <Locale.InconsistencyStart />
            </OneButton>
          ) : null}
        </InconsistencyDetails>
      ))}
      <FoundSection found={found} handbook={handbook} />
      <ComparedSection found={found} handbook={handbook} />
      {standing.drafts ? (
        <OneButton action={startReviewing.bind(null, place, await Locale.InconsistenciesDraftTitle.text())} intent="start" icon="search">
          <Locale.InconsistenciesFindStart />
        </OneButton>
      ) : null}
    </Page>
  )
}
