import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { appsOf, backTo, grantsOf, isTheirs, keptElsewhere, whoLooksAfter } from '@fairgarden/procedure/lib/apps'
import { inForce } from '@fairgarden/procedure/lib/documents'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleApps } from '../_locales'
import { Letting, Written } from '../_ui/Letting'
import { letApp } from '../actions'

type Props = { params: Promise<Awaited<PageProps['params']> & { app: string }>; searchParams: Promise<{ back?: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.NavApps.text() }
}

/**
 * Whether an app may write drafts for whoever is looking: asked here, where
 * the documents are, by the app's own page when they first want it to. They
 * go back there after, whichever they say.
 */
export default async function AppPage({ params, searchParams }: Props) {
  const { app: name } = await params
  const { back } = await searchParams
  const { site, place, standing } = await readerOf(params, `/apps/${encodeURIComponent(name)}${typeof back === 'string' ? `?${new URLSearchParams({ back })}` : ''}`)
  const found = (await appsOf(site)).find((one) => one.name === name && one.writes.length > 0) ?? notFound()
  const [grants, looksAfter, { handbook }] = await Promise.all([grantsOf(site.tenant, standing.sub), whoLooksAfter(site.tenant, name), inForce(site.tenant)])
  const grant = grants.get(name)
  const app = { ...found, writes: found.writes.filter((standard) => !keptElsewhere(handbook, standard)) }
  const theirs = isTheirs(standing, looksAfter?.authority)
  const nothing = !grant && app.writes.length === 0
  const complete = grant && app.writes.every((standard) => grant.standards.includes(standard))
  const called = capitalize(name)
  const from = typeof back === 'string' ? back : undefined

  return (
    <Page
      eyebrow={
        <Link href="/apps">
          <Locale.NavApps />
        </Link>
      }
      title={complete || nothing ? <LocaleApps.AppName app={name} name={called} /> : <LocaleApps.LetTitle app={name} name={called} />}
    >
      {!theirs ? (
        <>
          <p>
            <LocaleApps.NotYours />
          </p>
          <p>{looksAfter ? <LocaleApps.LookedAfterBy who={looksAfter.who} /> : <LocaleApps.LookedAfterByOfficers />}</p>
        </>
      ) : nothing ? (
        <p>
          <LocaleApps.NothingToWrite app={name} name={called} />
        </p>
      ) : complete ? (
        <Letting app={app} place={place} handbook={handbook} grant={grant} />
      ) : (
        <>
          <Stack tight>
            <p>
              <LocaleApps.LetLede app={name} name={called} />
            </p>
            <Written handbook={handbook} standards={app.writes} />
          </Stack>
          <p>
            <LocaleApps.LetWhat />
          </p>
          <p>
            <LocaleApps.LetWhatNot />
          </p>
          <form action={letApp.bind(null, place, name, app.writes, from ?? null)}>
            <Stack row>
              <Button type="submit" variant="solid" size="lg">
                <LocaleApps.LetIt />
              </Button>
              <Button size="lg" render={<a href={backTo(app, from)} />} nativeButton={false}>
                <LocaleApps.NotNow />
              </Button>
            </Stack>
          </form>
          <Note>
            <LocaleApps.LetStop />
          </Note>
        </>
      )}
      {!theirs || nothing || complete ? (
        <Stack row>
          <Button render={<a href={backTo(app, from)} />} nativeButton={false}>
            <LocaleApps.GoBack app={name} name={called} />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
