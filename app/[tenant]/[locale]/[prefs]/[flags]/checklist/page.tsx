import type { Metadata } from 'next'
import { apartFrom, checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { ChecklistAbout, ChecklistOthers } from '@fairgarden/procedure/lib/ui/ChecklistOthers'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** What is settled by what is in force, what is on its way, and what nobody has written yet. */
export default async function ChecklistPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/checklist')
  const { listed, others, about, writing } = await checklistNow(site, standing)
  const { beside, rest } = apartFrom(listed, others)
  return (
    <Page title={<Locale.Checklist />} lede={writing ? <Locale.ChecklistWriting title={writing.title} /> : <Locale.ChecklistLede />}>
      {standing.drafts ? <ChecklistAbout about={about} place={place} /> : null}
      <Checklist listed={listed} beside={beside} full />
      <ChecklistOthers others={rest} />
    </Page>
  )
}
