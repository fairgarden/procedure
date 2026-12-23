import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { findFollowed } from '@fairgarden/procedure/lib/followed-page'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { viewerOf } from '@fairgarden/procedure/lib/viewer'

type Which = { tenant: string; parent?: string }

/**
 * What the page of one policy or procedure is called, in a tab and wherever a
 * link to it is shown: by its own name, so that whoever is sent it knows what
 * it is. Only for whoever may read it. To anybody else it says what it is one
 * of, and not that there is one.
 */
export const titledAs = async (params: Promise<Which>, kind: 'policies' | 'procedures', id: Id): Promise<Metadata> => {
  const { tenant, parent } = await params
  const { site, session } = await viewerOf(tenant)
  const handbook: Handbook | undefined = !session
    ? undefined
    : parent === undefined
      ? (await inForce(site.tenant)).handbook
      : findFollowed((await followedBy(site)).organizations, parent)?.handbook
  const title = handbook && Object.hasOwn(handbook[kind], id) ? handbook[kind][id].title : ''
  return { title: title || (await Locale.PoliciesAndProcedures.text()) }
}
