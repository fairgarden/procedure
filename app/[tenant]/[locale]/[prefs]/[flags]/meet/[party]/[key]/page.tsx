import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { confirmTheirKey } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/meet/actions'
import { confirmedOf, keyShown, partyIn } from '@fairgarden/procedure/lib/meeting'
import { MeetingCode } from '@fairgarden/procedure/lib/ui/Meeting'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ party: string; key: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.MeetThem.text() }
}

/** Where a phone goes from the code on another organization's screen: whose key it is, to confirm. */
export default async function ConfirmKeyPage({ params, searchParams }: Props) {
  const { party: part, key } = await params
  const { site, place, standing } = await readerOf({ params, searchParams }, `/meet/${encodeURIComponent(part)}/${encodeURIComponent(key)}`)
  const party = (await partyIn(site, part)) ?? notFound()
  const { host } = new URL(party.url)
  const [last] = await confirmedOf(site.tenant, party.url)
  const confirmed = last?.thumbprint === key ? last : undefined
  const theirs = confirmed || (await keyShown(site, party, key))
  return (
    <Page title={<Locale.ConfirmTitle organization={party.name} />}>
      {!theirs ? (
        <Alert status="danger" statusLabel={<Locale.StatusError />} title={<Locale.ConfirmNot host={host} />}>
          <Locale.ConfirmNotNote />
        </Alert>
      ) : confirmed ? (
        <>
          <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<Locale.Confirmed organization={party.name} date={confirmed.at} />} />
          {standing.officer ? (
            <Section title={<Locale.ConfirmBack />}>
              <p>
                <Locale.ConfirmBackNote organization={party.name} />
              </p>
              <MeetingCode site={site} party={party} />
            </Section>
          ) : null}
        </>
      ) : standing.officer ? (
        <>
          <p>
            <Locale.ConfirmLede organization={party.name} host={host} />
          </p>
          <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.ConfirmOnlyIf />}>
            <Locale.ConfirmOnlyIfNote />
          </Alert>
          <OneButton action={confirmTheirKey.bind(null, place, part, key)} intent="confirm" solid>
            <Locale.ConfirmButton />
          </OneButton>
        </>
      ) : (
        <Note>
          <Locale.MeetWhose />
        </Note>
      )}
    </Page>
  )
}
