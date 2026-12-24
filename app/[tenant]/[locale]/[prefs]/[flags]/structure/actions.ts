'use server'

import { refresh } from 'next/cache'
import { text } from '@fairgarden/procedure/lib/forms/fields'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { adHocRef } from '@fairgarden/procedure/lib/groups'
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

/** Start a working group: anyone on any body can, and no advisor, since it looks after no part of the documents and approves nothing. A task force is in the documents, by a vote. */
export async function startGroup(place: Place, _state: ActionState, form: FormData): Promise<ActionState> {
  return as(place, async (tenant, { sub, drafts, advisor }) => {
    if (!drafts || advisor) return 'not_allowed'
    const textIn = (name: string, most: number) => text(String(form.get(name) ?? '')).slice(0, most)
    const name = textIn('name', MOST.title)
    if (!name) return 'incomplete'
    await createAdHocGroup(tenant, sub, { kind: 'working_group', name, purpose: textIn('purpose', MOST.summary) || null })
  })
}

/** Its work is done: an officer's to say, or that of whoever is in it. */
export async function finishGroup(place: Place, id: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  return as(place, async (tenant, { officer, groups }) => {
    if (!officer && !groups.includes(adHocRef(id))) return 'not_allowed'
    await endAdHocGroup(tenant, id)
  })
}
