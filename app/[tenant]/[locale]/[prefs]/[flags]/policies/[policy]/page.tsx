import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { isWorkedOut } from '@fairgarden/procedure/lib/handbook/authority'
import { isAgreeing, isBinding } from '@fairgarden/procedure/lib/handbook/bindings'
import { inRepository, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { AgreesTo, OurBinding } from '@fairgarden/procedure/lib/ui/BindingSections'
import { RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Stack } from '@fairgarden/procedure/lib/ui/Page'
import { PolicyDetails } from '@fairgarden/procedure/lib/ui/PolicyDetails'
import { TakenOut } from '@fairgarden/procedure/lib/ui/TakenOut'
import { UpkeepSection } from '@fairgarden/procedure/lib/ui/Upkeep'
import { readerOf } from '@fairgarden/procedure/lib/viewer'
import { askPolicy } from '../actions'

type Props = { params: Promise<{ tenant: string; locale: string; policy: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** One policy in force, and how it is kept up to date. */
export default async function PolicyPage({ params }: Props) {
  const { policy: id } = await params
  const { site, place, session, standing } = await readerOf(params, `/policies/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  const simulation = simulationOf(handbook, id)
  // A link to one outlives it: said to be out of force, with what it was, rather than to be missing.
  if (!simulation) return <TakenOut tenant={site.tenant} kind="policies" id={id} />
  const thing = { kind: 'policies', id } as const
  const { policy } = simulation
  return (
    <PolicyDetails
      handbook={handbook}
      simulation={simulation}
      id={id}
      marks={inRepository(handbook, thing) ? <RepositoryBadge handbook={handbook} /> : null}
      action={askPolicy.bind(null, place, id)}
      bundle={href('/api/v1alpha1/revisions/current/bundle', place)}
      binding={
        isBinding(policy) ? (
          <OurBinding handbook={handbook} binding={policy} site={site} place={place} session={session} standing={standing} />
        ) : isAgreeing(policy) ? (
          <AgreesTo policy={policy} followed={await followedBy(site)} />
        ) : undefined
      }
    >
      {/* Put together from the documents, rather than written in them: nobody keeps it up to date. */}
      {isWorkedOut(handbook, id) ? null : (
        <>
          <UpkeepSection tenant={site.tenant} place={place} handbook={handbook} kind="policies" id={id} title={simulation.policy.title} writes={standing.drafts && !isFixed(handbook, thing)} />
          <Stack row>
            <Button render={<Link href={`/ask?policy=${id}`} />} nativeButton={false}>
              <Locale.AskAgentButton />
            </Button>
          </Stack>
        </>
      )}
    </PolicyDetails>
  )
}
