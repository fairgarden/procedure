import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { chapterOf, homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { ProcedureSteps } from '@fairgarden/procedure/lib/ui/Documents'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import { TakenOut } from '@fairgarden/procedure/lib/ui/TakenOut'
import { UpkeepSection } from '@fairgarden/procedure/lib/ui/Upkeep'
import { readerOf } from '@fairgarden/procedure/lib/viewer'

type Props = { params: Promise<{ tenant: string; locale: string; procedure: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** One procedure in force: its steps, by itself for whoever is doing it, and how it is kept up to date. */
export default async function ProcedurePage({ params }: Props) {
  const { procedure: id } = await params
  const { site, place, standing } = await readerOf(params, `/procedures/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  if (!Object.hasOwn(handbook.procedures, id)) return <TakenOut tenant={site.tenant} kind="procedures" id={id} />
  const { title } = handbook.procedures[id]
  const [chapter, number] = chapterOf(handbook, id)?.number ?? []
  return (
    <Page eyebrow={chapter && number ? <Locale.ProcedureNumber chapter={chapter} number={number} /> : undefined} title={title}>
      <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} hrefOf={(kind, thing) => `/${kind}/${thing}`} />
      <UpkeepSection tenant={site.tenant} place={place} handbook={handbook} kind="procedures" id={id} title={title} writes={standing.drafts && !holderOf(handbook, { kind: 'procedures', id })} />
    </Page>
  )
}
