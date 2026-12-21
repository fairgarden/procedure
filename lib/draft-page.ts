import { notFound, redirect } from 'next/navigation'
import { draftHandbook, findDraft, isFinished, type Draft } from '@fairgarden/procedure/lib/drafts'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { asTheyAre } from '@fairgarden/procedure/lib/kept'
import { worksOn, type Standing } from '@fairgarden/procedure/lib/people'
import type { Site } from '@fairgarden/procedure/lib/site'
import { readerOf } from '@fairgarden/procedure/lib/viewer'

export interface DraftParams {
  tenant: string
  locale: string
  draft: string
}

export interface DraftPage {
  site: Site
  place: Place
  standing: Standing
  draft: Draft
  /** Whether they may change it: it is not over, and it is theirs or their group's. */
  editable: boolean
}

/** The draft a page is about. Anyone signed in may read one; someone who may not change it is sent from an editor to where they can. */
export const draftOf = async (params: Promise<DraftParams>, page = '', { editing = false } = {}): Promise<DraftPage> => {
  const { draft: id } = await params
  const { site, place, standing } = await readerOf(params, `/drafts/${id}${page}`)
  const draft = await findDraft(site.tenant, id)
  if (!draft) notFound()
  const editable = !isFinished(draft) && worksOn(standing, draft)
  if (editing && !editable) redirect(href(`/drafts/${id}`, place))
  return { site, place, standing, draft, editable }
}

/** The same, with its documents, for an editor: and what the group last said it does, which what is asked goes by. */
export const editorOf = async (params: Promise<DraftParams>, page: string): Promise<DraftPage & { handbook: Handbook }> => {
  const found = await draftOf(params, page, { editing: true })
  return { ...found, handbook: await asTheyAre(found.draft.tenant, await draftHandbook(found.draft)) }
}
