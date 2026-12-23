import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { changeProgram } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { Link } from '@fairgarden/procedure/lib/link'
import { ChapterDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, viewerOf } from '@fairgarden/procedure/lib/viewer'

type Props = { params: Promise<{ tenant: string; locale: string; program: string }> }

/** By its own name only for whoever may read it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, program } = await params
  const { site, session } = await viewerOf(tenant)
  const title = session && (await inForce(site.tenant)).handbook.pnp.chapters.find(({ id }) => id === program)?.title
  return { title: title || (await Locale.Programs.text()) }
}

/** One program: what it is, the policies it goes by, and how one is held. It is a chapter of the policies and procedures, by itself. */
export default async function ProgramPage({ params }: Props) {
  const { program: id } = await params
  const { site, place, standing } = await readerOf(params, `/programs/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  const index = handbook.pnp.chapters.findIndex((chapter) => chapter.id === id && chapter.program)
  if (index < 0) notFound()
  const chapter = handbook.pnp.chapters[index]
  const print = (
    <Button icon="print" render={<Link href={`/print/chapters/${id}`} />} nativeButton={false}>
      <Locale.Print />
    </Button>
  )
  return (
    <Page
      eyebrow={
        <Link href="/programs">
          <Locale.Programs />
        </Link>
      }
      title={chapter.title}
    >
      {standing.drafts && !isFixed(handbook, { kind: 'chapters', id }) ? (
        <OneButton action={changeProgram.bind(null, place, id, await Locale.UpkeepDraftTitle.text({ title: chapter.title }))} intent="change" beside={print}>
          <Locale.UpkeepChange />
        </OneButton>
      ) : (
        <Stack row>{print}</Stack>
      )}
      <ChapterDocument handbook={handbook} chapter={chapter} number={index + 1} homes={homesOf(handbook)} hrefOf={(kind, thing) => `/${kind}/${thing}`} alone />
    </Page>
  )
}
