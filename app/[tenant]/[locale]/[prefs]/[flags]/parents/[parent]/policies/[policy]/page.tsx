import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { bindingsOnUs } from '@fairgarden/procedure/lib/handbook/bindings'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { newestOf } from '@fairgarden/procedure/lib/parents'
import { titledAs } from '@fairgarden/procedure/lib/page-title'
import { BindingOnUs } from '@fairgarden/procedure/lib/ui/BindingSections'
import { PolicyDetails } from '@fairgarden/procedure/lib/ui/PolicyDetails'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'
import { askParentPolicy } from '../../../../policies/actions'

type Props = PageProps<{ parent: string; policy: string }>

export const generateMetadata = async ({ params }: Pick<Props, 'params'>): Promise<Metadata> => titledAs(params, 'policies', (await params).policy)

/** One policy of an organization that this one follows: to read, and to try, as one of its own is. */
export default async function ParentPolicyPage({ params, searchParams }: Props) {
  const { policy: id } = await params
  const { site, place, session, standing, parent, from } = await followedOf({ params, searchParams }, `/policies/${encodeURIComponent(id)}`)
  // What binds this one is there to be signed as soon as they have adopted it, whatever else of theirs is yet to be looked over.
  const newest = newestOf(parent)
  const binding = bindingsOnUs(newest).find((one) => one.id === id)
  const handbook = binding ? newest : parent.handbook
  const simulation = simulationOf(handbook, id) ?? notFound()
  return (
    <PolicyDetails
      site={undefined}
      handbook={handbook}
      simulation={simulation}
      id={id}
      from={from}
      theirs={parent.name}
      marks={
        <Badge variant="static">
          <Locale.FromParent name={parent.name} />
        </Badge>
      }
      binding={binding ? <BindingOnUs parent={parent} binding={binding} own={(await inForce(site.tenant)).handbook} site={site} place={place} session={session} standing={standing} /> : undefined}
      action={askParentPolicy.bind(null, place, parent.id, id)}
    />
  )
}
