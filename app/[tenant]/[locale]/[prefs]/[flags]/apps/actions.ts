'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { appsOf, backTo, letWrite, stopWriting } from '@fairgarden/procedure/lib/apps'
import { href, signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { standingOf } from '@fairgarden/procedure/lib/people'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

/** Let an app write drafts for whoever is signed in, of what the page showed them; and go back to it, where they came from there. */
export async function letApp(place: Place, name: string, standards: string[], back: string | null): Promise<void> {
  const site = await siteOf(place.tenant)
  const page = `/apps/${encodeURIComponent(name)}`
  const session = await currentSession(site)
  if (!session) redirect(signInHref(place, page))
  const app = (await appsOf(site)).find((one) => one.name === name)
  if (!app || !(await letWrite(site, await standingOf(site.tenant, session.sub), name, standards))) redirect(href(page, place))
  redirect(back ? backTo(app, back) : href(page, place))
}

export async function stopApp(place: Place, name: string): Promise<void> {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  if (!session) redirect(signInHref(place, '/apps'))
  await stopWriting(site.tenant, session.sub, name)
  refresh()
}
