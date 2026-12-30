import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { appsOf, grantsOf, isTheirs, keptElsewhere, whoLooksAfter } from '@fairgarden/procedure/lib/apps'
import { inForce } from '@fairgarden/procedure/lib/documents'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import { LOOKED_AFTER, standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { Link } from '@fairgarden/procedure/lib/link'
import { Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleApps } from './_locales'
import { Letting } from './_ui/Letting'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.NavApps.text() }
}

/** Every app the group uses: who looks after it, and what whoever is looking lets it do for them. */
export default async function AppsPage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/apps')
  const [apps, grants, { handbook }] = await Promise.all([appsOf(site), grantsOf(site.tenant, standing.sub), inForce(site.tenant)])
  const each = await Promise.all(apps.map(async (app) => ({ app, looksAfter: await whoLooksAfter(site.tenant, app.name) })))
  const policy = standardsIn(handbook).get(LOOKED_AFTER)
  return (
    <Page title={<Locale.NavApps />} lede={<Locale.AppsLede />}>
      {each.map(({ app, looksAfter }) => (
        <Section key={app.name} title={<LocaleApps.AppName app={app.name} name={capitalize(app.name)} />}>
          <p>
            <LocaleApps.AppFor app={app.name} />
          </p>
          <p>{looksAfter ? <LocaleApps.LookedAfterBy who={looksAfter.who} /> : <LocaleApps.LookedAfterByOfficers />}</p>
          <Stack row>
            <Button icon="open_in_new" render={<a href={app.url} />} nativeButton={false}>
              <LocaleApps.OpenApp app={app.name} name={capitalize(app.name)} />
            </Button>
          </Stack>
          {isTheirs(standing, looksAfter?.authority) ? <Letting app={{ ...app, writes: app.writes.filter((standard) => !keptElsewhere(handbook, standard)) }} place={place} handbook={handbook} grant={grants.get(app.name)} /> : null}
        </Section>
      ))}
      {policy ? (
        <p>
          <Link href={`/policies/${policy.id}`}>
            <LocaleApps.WhoIsIn />
          </Link>
        </p>
      ) : standing.drafts ? (
        <Stack row>
          <Button icon="edit" render={<Link href="/drafts/new/looking-after-our-apps" />} nativeButton={false}>
            <LocaleApps.SayWho />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
