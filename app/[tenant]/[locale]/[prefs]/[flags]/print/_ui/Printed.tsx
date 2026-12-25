import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { draftHandbook, findDraft, inForce, versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { Trail, type Crumb } from '@fairgarden/procedure/lib/ui/Trail'
import { readerOf } from '@fairgarden/procedure/lib/viewer'

export interface PrintProps<Params> {
  params: Promise<{ tenant: string; locale: string } & Params>
  searchParams: Promise<{ draft?: string; version?: string }>
}

/**
 * What a page for paper is of, `path` being where it is under `/print`: what is
 * in force, a version that was, or a draft, which says on every copy that it is
 * one.
 */
export const printedAt = async (params: Promise<{ tenant: string; locale: string }>, searchParams: PrintProps<object>['searchParams'], path: string): Promise<{ handbook: Handbook; standing: ReactNode; /** Where it is among the pages, and so the way back to where they came from: a page for paper has no other. */ back: ReactNode }> => {
  const { draft: draftId, version } = await searchParams
  const query = new URLSearchParams({ ...(draftId ? { draft: draftId } : {}), ...(version ? { version } : {}) })
  const { site } = await readerOf(params, `/print/${path}${query.size ? `?${query}` : ''}`)

  const draft = draftId ? await findDraft(site.tenant, draftId) : undefined
  if (draftId && !draft) notFound()
  const number = Number(version)
  if (version && !(Number.isSafeInteger(number) && number > 0 && number < 2 ** 31)) notFound()
  const found = draft
    ? { adoption: undefined, handbook: await draftHandbook(draft) }
    : version
      ? await versionOf(site.tenant, number)
      : await inForce(site.tenant)
  if (!found) notFound()
  const { adoption, handbook } = found
  const standing = draft ? (
    <>
      <strong>
        <Locale.PrintDraft />
      </strong>{' '}
      {draft.title}
    </>
  ) : adoption ? (
    <Locale.PrintAsOf number={adoption.number} date={localTo(handbook.organization, adoption.adoptedAt)} />
  ) : (
    <Locale.NotInForceYet />
  )
  // The documents by the sidebar's own words for them, and both of them together under the longer.
  const over: Crumb[] = draft
    ? trailOf(draft)
    : version
      ? [
          { label: <Locale.NavVersions />, href: '/versions' },
          { label: <Locale.PrintBackVersion number={number} />, href: `/versions/${number}` },
        ]
      : [path === 'bylaws' ? { label: <Locale.NavBylaws />, href: '/bylaws' } : { label: <Locale.NavPoliciesAndProcedures />, href: '/procedures' }]
  return { handbook, standing, back: <Trail items={over} current={<Locale.Print />} /> }
}
