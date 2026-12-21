import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { readable } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Link } from '@fairgarden/procedure/lib/link'
import { ProceduresDocument, Contents } from '@fairgarden/procedure/lib/ui/Documents'
import { FindPolicy } from '@fairgarden/procedure/lib/ui/FindPolicy'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** No more than this many are found by reading down the contents. */
const FEW = 12

/** The policies and procedures in force. */
export default async function PoliciesAndProceduresPage({ params }: PageProps) {
  const { site } = await readerOf(params, '/procedures')
  const { adoption, handbook } = await inForce(site.tenant)
  if (!adoption || handbook.pnp.chapters.length === 0) {
    return (
      <Page title={<Locale.PoliciesAndProcedures />}>
        <Note>
          <Locale.ProceduresEmpty />
        </Note>
      </Page>
    )
  }
  const findable = readable(handbook)
  return (
    <Page
      title={<Locale.PoliciesAndProcedures />}
      lede={<Locale.InForceSince number={adoption.number} date={localTo(handbook.organization, adoption.adoptedAt)} />}
    >
      <Stack row>
        <Button render={<Link href="/print/procedures" />} nativeButton={false}>
          <Locale.Print />
        </Button>
        <Button render={<Link href="/ask" />} nativeButton={false}>
          <Locale.AskAgentButton />
        </Button>
      </Stack>
      {findable.length > FEW ? <FindPolicy candidates={findable} /> : null}
      <Contents handbook={handbook} document="procedures" />
      <ProceduresDocument handbook={handbook} hrefOf={(kind, id) => `/${kind}/${id}`} />
    </Page>
  )
}
