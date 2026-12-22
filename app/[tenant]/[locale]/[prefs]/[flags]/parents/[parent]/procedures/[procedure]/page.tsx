import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { ProcedureSteps, ProcedureReference } from '@fairgarden/procedure/lib/ui/Documents'
import { Page } from '@fairgarden/procedure/lib/ui/Page'

type Props = { params: Promise<{ tenant: string; locale: string; parent: string; procedure: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** One procedure of an organization that this one follows. */
export default async function ParentProcedurePage({ params }: Props) {
  const { procedure: id } = await params
  const { parent, from } = await followedOf(params, `/procedures/${encodeURIComponent(id)}`)
  const { handbook, name } = parent
  if (!Object.hasOwn(handbook.procedures, id)) notFound()
  return (
    <Page
      eyebrow={
        <>
          <ProcedureReference handbook={handbook} id={id} />{' '}
          <Badge variant="static">
            <Locale.FromParent name={name} />
          </Badge>
        </>
      }
      title={handbook.procedures[id].title}
    >
      <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} hrefOf={(kind, thing) => `${from}/${kind}/${thing}`} />
    </Page>
  )
}
