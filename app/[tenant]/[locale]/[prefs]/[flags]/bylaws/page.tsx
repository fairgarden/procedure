import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Link } from '@fairgarden/procedure/lib/link'
import { BylawsDocument, Contents } from '@fairgarden/procedure/lib/ui/Documents'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Bylaws.text() }
}

/** The bylaws in force. */
export default async function BylawsPage({ params }: PageProps) {
  const { site } = await readerOf(params, '/bylaws')
  const { adoption, handbook } = await inForce(site.tenant)
  if (!adoption || handbook.bylaws.articles.length === 0) {
    return (
      <Page title={<Locale.Bylaws />}>
        <Note>
          <Locale.BylawsEmpty />
        </Note>
      </Page>
    )
  }
  return (
    <Page
      title={<Locale.Bylaws />}
      lede={<Locale.InForceSince number={adoption.number} date={localTo(handbook.organization, adoption.adoptedAt)} />}
    >
      <Stack row>
        <Button render={<Link href="/print/bylaws" />} nativeButton={false}>
          <Locale.Print />
        </Button>
        <Button render={<Link href="/ask" />} nativeButton={false}>
          <Locale.AskAgentButton />
        </Button>
      </Stack>
      <Contents handbook={handbook} document="bylaws" />
      <BylawsDocument handbook={handbook} hrefOf={(kind, id) => `/${kind}/${id}`} />
    </Page>
  )
}
