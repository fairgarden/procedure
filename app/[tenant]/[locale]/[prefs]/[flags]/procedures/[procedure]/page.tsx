import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { inRepository, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { titledAs } from '@fairgarden/procedure/lib/page-title'
import { procedureTrail } from '@fairgarden/procedure/lib/ui/crumbs'
import { ProcedureReference, ProcedureSteps } from '@fairgarden/procedure/lib/ui/Documents'
import { RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import { TakenOut } from '@fairgarden/procedure/lib/ui/TakenOut'
import { UpkeepSection } from '@fairgarden/procedure/lib/ui/Upkeep'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ procedure: string }>

export const generateMetadata = async ({ params }: Pick<Props, 'params'>): Promise<Metadata> => titledAs(params, 'procedures', (await params).procedure)

/** One procedure in force: its steps, by itself for whoever is doing it, and how it is kept up to date. */
export default async function ProcedurePage({ params, searchParams }: Props) {
  const { procedure: id } = await params
  const { site, place, standing } = await readerOf({ params, searchParams }, `/procedures/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  if (!Object.hasOwn(handbook.procedures, id)) return <TakenOut tenant={site.tenant} kind="procedures" id={id} />
  const { title } = handbook.procedures[id]
  const thing = { kind: 'procedures', id } as const
  return (
    <Page
      trail={procedureTrail(handbook, id)}
      eyebrow={
        <>
          <ProcedureReference handbook={handbook} id={id} /> {inRepository(handbook, thing) ? <RepositoryBadge handbook={handbook} /> : null}
        </>
      }
      title={title}
    >
      <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} hrefOf={(kind, thing) => `/${kind}/${thing}`} />
      <UpkeepSection tenant={site.tenant} place={place} handbook={handbook} kind="procedures" id={id} title={title} writes={standing.drafts && !isFixed(handbook, thing)} confirms={!standing.advisor} />
    </Page>
  )
}
