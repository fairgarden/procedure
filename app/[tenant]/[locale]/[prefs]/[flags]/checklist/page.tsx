import type { Metadata } from 'next'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** What is settled by what is in force, what is on its way, and what nobody has written yet. */
export default async function ChecklistPage({ params }: PageProps) {
  const { site, standing } = await readerOf(params, '/checklist')
  const { listed, writing } = await checklistNow(site.tenant, standing)
  return (
    <Page title={<Locale.Checklist />} lede={writing ? <Locale.ChecklistWriting title={writing.title} /> : <Locale.ChecklistLede />}>
      <Checklist listed={listed} full />
    </Page>
  )
}
