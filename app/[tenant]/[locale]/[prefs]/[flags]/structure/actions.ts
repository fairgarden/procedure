'use server'

import { refresh } from 'next/cache'
import { AD_HOC_KINDS, adHocRef, type AdHocKind } from '@fairgarden/procedure/lib/groups'
import type { Place } from '@fairgarden/procedure/lib/href'
import { createAdHocGroup, endAdHocGroup, standingOf, type Standing } from '@fairgarden/procedure/lib/people'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import type { ActionState } from '../drafts/actions'

const as = async (place: Place, work: (tenant: string, standing: Standing) => Promise<ActionState['error'] | void>): Promise<ActionState> => {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  const at = Date.now()
  if (!session) return { error: 'session_ended', at }
  const error = await work(site.tenant, await standingOf(site.tenant, session.sub))
  if (error) return { error, at }
  refresh()
  return { at }
}

/** Start a task force or working group: anyone on any body can, since it looks after no part of the documents and approves nothing. */
export async function startGroup(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return as(place, async (tenant, { sub, drafts }) => {
    if (!drafts) return 'not_allowed'
    const textIn = (name: string, most: number) => String(form.get(name) ?? '').trim().slice(0, most)
    const name = textIn('name', 200)
    const kind = AD_HOC_KINDS.find((candidate): candidate is AdHocKind => candidate === form.get('kind'))
    if (!name || !kind) return 'incomplete'
    await createAdHocGroup(tenant, sub, { kind, name, purpose: textIn('purpose', 2000) || null })
  })
}

/** Its work is done: an officer's to say, or that of whoever is in it. */
export async function finishGroup(place: Place, id: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return as(place, async (tenant, { officer, groups }) => {
    if (!officer && !groups.includes(adHocRef(id))) return 'not_allowed'
    await endAdHocGroup(tenant, id)
  })
}
