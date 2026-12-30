import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { startFirstWith } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { DRAFTS } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { href } from '@fairgarden/procedure/lib/href'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Existing.text() }
}

/** A first draft for a group whose bylaws are somewhere else: with an AI agent, which makes rules of them, or as the words they are. */
export default async function ExistingPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/drafts/start/existing')
  if ((await inForce(site.tenant)).adoption) redirect(href('/drafts', place))
  const title = await LocaleDrafts.FirstDraftTitle.text()
  return (
    <Page trail={[DRAFTS, { label: <LocaleDrafts.First />, href: '/drafts/start' }]} title={<LocaleDrafts.Existing />} lede={<LocaleDrafts.ExistingLede />}>
      {standing.drafts ? (
        <>
          <Section title={<LocaleDrafts.ExistingAgent />}>
            <p>
              <LocaleDrafts.ExistingAgentNote />
            </p>
            <OneButton icon="smart_toy" action={startFirstWith.bind(null, place, title, 'agent/import')} intent="start" solid>
              <LocaleDrafts.UseAgent />
            </OneButton>
          </Section>
          <Section title={<LocaleDrafts.ExistingPaste />}>
            <p>
              <LocaleDrafts.ExistingPasteNote />
            </p>
            <OneButton action={startFirstWith.bind(null, place, title, 'inherit')} intent="start">
              <LocaleDrafts.ExistingPasteButton />
            </OneButton>
          </Section>
        </>
      ) : (
        <Note>
          <Locale.StartReadingNote />
        </Note>
      )}
    </Page>
  )
}
