import type { Metadata } from 'next'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { KeepAll, SuggestionList } from '@fairgarden/procedure/lib/ui/Suggestions'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.SuggestionsTitle.text() }
}

/**
 * Every section of the bylaws that would be easier to keep up to date in the
 * P&P, to move or keep where it is: in what is in force, or in the draft
 * somebody is writing while nothing is.
 */
export default async function SuggestionsPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/suggestions')
  const { suggestions, writing } = await checklistNow(site, standing)
  const draft = writing?.id ?? null
  return (
    <Page trail={[{ label: <Locale.NavOverview />, href: '/' }]} title={<Locale.SuggestionsTitle />} lede={<Locale.SuggestionsAbout />}>
      {suggestions.length === 0 ? (
        <Note>
          <Locale.SuggestionsNone />
        </Note>
      ) : !standing.drafts ? (
        <Note>
          <Locale.UpdatesReadingNote />
        </Note>
      ) : (
        <>
          <SuggestionList suggestions={suggestions} place={place} draft={draft} />
          <KeepAll place={place} draft={draft} />
        </>
      )}
    </Page>
  )
}
