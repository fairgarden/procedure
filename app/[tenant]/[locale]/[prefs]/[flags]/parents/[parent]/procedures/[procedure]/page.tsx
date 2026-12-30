import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { titledAs } from '@fairgarden/procedure/lib/page-title'
import { procedureTrail } from '@fairgarden/procedure/lib/ui/crumbs'
import { ProcedureSteps, ProcedureReference } from '@fairgarden/procedure/lib/ui/Documents'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ parent: string; procedure: string }>

export const generateMetadata = async ({ params }: Pick<Props, 'params'>): Promise<Metadata> => titledAs(params, 'procedures', (await params).procedure)

/** One procedure of an organization that this one follows. */
export default async function ParentProcedurePage({ params, searchParams }: Props) {
  const { procedure: id } = await params
  const { parent, from } = await followedOf({ params, searchParams }, `/procedures/${encodeURIComponent(id)}`)
  const { handbook, name } = parent
  if (!Object.hasOwn(handbook.procedures, id)) notFound()
  return (
    <Page
      trail={procedureTrail(handbook, id, { name, from })}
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
      <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} hrefOf={(kind, thing) => `${from}/${kind}/${thing}`} theirs={name} />
    </Page>
  )
}
