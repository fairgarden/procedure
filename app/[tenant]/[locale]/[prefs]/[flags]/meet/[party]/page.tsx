import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { partyIn } from '@fairgarden/procedure/lib/meeting'
import { MeetingCode } from '@fairgarden/procedure/lib/ui/Meeting'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ party: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.MeetThem.text() }
}

/** The code that an officer here shows one of another organization's, for them to see whose key it is. */
export default async function MeetPage({ params, searchParams }: Props) {
  const { party: part } = await params
  const { site, standing } = await readerOf({ params, searchParams }, `/meet/${encodeURIComponent(part)}`)
  const party = (await partyIn(site, part)) ?? notFound()
  return (
    <Page title={<Locale.MeetTitle organization={party.name} />} lede={<Locale.MeetLede organization={party.name} />}>
      {standing.officer ? (
        <MeetingCode site={site} party={party} />
      ) : (
        <Note>
          <Locale.MeetWhose />
        </Note>
      )}
    </Page>
  )
}
