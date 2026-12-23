import { Empty } from '@fairgarden/procedure/lib/ui/Empty'
import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { readable } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { Link } from '@fairgarden/procedure/lib/link'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { ProceduresDocument, Contents } from '@fairgarden/procedure/lib/ui/Documents'
import { FindPolicy } from '@fairgarden/procedure/lib/ui/FindPolicy'
import { FollowedDocuments } from '@fairgarden/procedure/lib/ui/Followed'
import { wholeBadge } from '@fairgarden/procedure/lib/ui/InRepository'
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
  const [{ adoption, handbook }, followed] = await Promise.all([inForce(site.tenant), followedBy(site)])
  const theirs = <FollowedDocuments followed={followed} document="procedures" />
  if (!adoption || handbook.pnp.chapters.length === 0) {
    return (
      <Page title={<Locale.PoliciesAndProcedures />}>
        <Empty
          title={<Locale.ProceduresEmpty />}
          action={
            <Button render={<Link href="/checklist" />} nativeButton={false}>
              <Locale.EmptySeeChecklist />
            </Button>
          }
        >
          <Locale.ProceduresEmptyAbout />
        </Empty>
        {theirs}
      </Page>
    )
  }
  // Those of an organization it follows too, each by whose it is.
  const findable = [
    ...readable(handbook),
    ...followed.organizations.flatMap(({ id, name, handbook: other }) => readable(other).map((found) => ({ ...found, start: `${id}:${found.start}`, title: `${found.title} (${name})`, to: `parents/${id}/${found.to}` }))),
  ]
  return (
    <Page
      eyebrow={wholeBadge(handbook)}
      title={<Locale.PoliciesAndProcedures />}
      lede={<Locale.InForceSince number={adoption.number} date={localTo(handbook.organization, adoption.adoptedAt)} />}
    >
      <Stack row>
        <Button icon="print" render={<Link href="/print/procedures" />} nativeButton={false}>
          <Locale.Print />
        </Button>
        <Button icon="smart_toy" render={<Link href="/ask" />} nativeButton={false}>
          <Locale.AskAgentButton />
        </Button>
      </Stack>
      {findable.length > FEW ? <FindPolicy candidates={findable} /> : null}
      {theirs}
      <Contents handbook={handbook} document="procedures" />
      <ProceduresDocument handbook={handbook} hrefOf={(kind, id) => `/${kind}/${id}`} printOf={(id) => `/print/chapters/${id}`} />
    </Page>
  )
}
