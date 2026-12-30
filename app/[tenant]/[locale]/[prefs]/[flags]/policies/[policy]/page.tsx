import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { appsOf, changedAt, isTheirs, whoLooksAfter } from '@fairgarden/procedure/lib/apps'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { isWorkedOut } from '@fairgarden/procedure/lib/handbook/authority'
import { isAgreeing, isBinding } from '@fairgarden/procedure/lib/handbook/bindings'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import { inRepository, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { isAsDecided, minutesBehind } from '@fairgarden/procedure/lib/minutes'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { titledAs } from '@fairgarden/procedure/lib/page-title'
import { AgreesTo, OurBinding } from '@fairgarden/procedure/lib/ui/BindingSections'
import { RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { OnMinutes } from '@fairgarden/procedure/lib/ui/OnMinutes'
import { Stack } from '@fairgarden/procedure/lib/ui/Page'
import { PolicyDetails } from '@fairgarden/procedure/lib/ui/PolicyDetails'
import { TakenOut } from '@fairgarden/procedure/lib/ui/TakenOut'
import { UpkeepSection } from '@fairgarden/procedure/lib/ui/Upkeep'
import { upkeepOf } from '@fairgarden/procedure/lib/upkeep'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { askPolicy } from '../actions'

type Props = PageProps<{ policy: string }>

export const generateMetadata = async ({ params }: Pick<Props, 'params'>): Promise<Metadata> => titledAs(params, 'policies', (await params).policy)

/** One policy in force, and how it is kept up to date. */
export default async function PolicyPage({ params, searchParams }: Props) {
  const { policy: id } = await params
  const { site, place, session, standing } = await readerOf({ params, searchParams }, `/policies/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  const simulation = simulationOf(handbook, id)
  // A link to one outlives it: said to be out of force, with what it was, rather than to be missing.
  if (!simulation) return <TakenOut tenant={site.tenant} kind="policies" id={id} />
  const thing = { kind: 'policies', id } as const
  const { policy } = simulation
  // What an app has somebody change where it shows it: for whoever looks after that.
  const standard = [...standardsIn(handbook)].find(([, filling]) => filling.id === id)?.[0]
  const app = standard === undefined || isFixed(handbook, thing) ? undefined : (await appsOf(site)).find(({ writes }) => writes.includes(standard))
  const inApp = app && isTheirs(standing, (await whoLooksAfter(site.tenant, app.name))?.authority) ? app : undefined
  const last = (await upkeepOf(site.tenant, 'policies', id)).changes[0]?.draft
  const rests = last === undefined ? undefined : (await minutesBehind(site.tenant, [last])).get(last)
  return (
    <PolicyDetails
      site={site}
      handbook={handbook}
      simulation={simulation}
      id={id}
      locale={place.locale}
      marks={inRepository(handbook, thing) ? <RepositoryBadge handbook={handbook} /> : null}
      action={askPolicy.bind(null, place, id)}
      // Not where it was changed beside what they decided, or says something else than that.
      rests={rests && isAsDecided(rests, `policies/${id}.json`) ? <OnMinutes rests={rests} /> : undefined}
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
          <UpkeepSection tenant={site.tenant} place={place} handbook={handbook} kind="policies" id={id} title={simulation.policy.title} writes={standing.drafts && !isFixed(handbook, thing)} confirms={!standing.advisor} />
          <Stack row>
            {inApp ? (
              <Button render={<a href={changedAt(inApp, standard!)} />} nativeButton={false}>
                <Locale.ChangeIn app={inApp.name} name={capitalize(inApp.name)} />
              </Button>
            ) : null}
            <Button icon="smart_toy" render={<Link href={`/ask?policy=${id}`} />} nativeButton={false}>
              <Locale.AskAgentButton />
            </Button>
          </Stack>
        </>
      )}
    </PolicyDetails>
  )
}
