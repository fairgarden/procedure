import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { BasicForm, TimeZoneHere } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BasicForm'
import { OneButton } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'
import { startFirst, startFirstWith } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { FIRST_QUESTIONS } from '@fairgarden/procedure/lib/handbook/first'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts } from '../_locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.First.text() }
}

/** A first draft, from one page of questions. There is nothing to start once something is in force: what is there is changed. */
export default async function FirstDraftPage({ params }: PageProps) {
  const { site, place, standing } = await readerOf(params, '/drafts/start')
  const { adoption, handbook } = await inForce(site.tenant)
  if (adoption) redirect(href('/drafts', place))
  const title = await LocaleDrafts.FirstDraftTitle.text()
  return (
    <Page title={<LocaleDrafts.First />} lede={<LocaleDrafts.FirstLede />}>
      {standing.drafts ? (
        <BasicForm questions={FIRST_QUESTIONS} currency={handbook.organization.currency} action={startFirst.bind(null, place, title)} submit={<LocaleDrafts.FirstWrite />}>
          <TimeZoneHere />
        </BasicForm>
      ) : (
        <Note>
          <Locale.StartReadingNote />
        </Note>
      )}
      {standing.drafts ? (
        <Section title={<LocaleDrafts.FirstAgent />}>
          <p>
            <LocaleDrafts.FirstAgentNote />
          </p>
          <OneButton
            action={startFirstWith.bind(null, place, title, 'agent')}
            intent="start"
            beside={
              <Button render={<Link href="/drafts/start/existing" />} nativeButton={false}>
                <Locale.FirstHave />
              </Button>
            }
          >
            <LocaleDrafts.UseAgent />
          </OneButton>
        </Section>
      ) : null}
    </Page>
  )
}
