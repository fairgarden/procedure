'use server'

import { refresh } from 'next/cache'
import { after } from 'next/server'
import { deliver } from '@fairgarden/procedure/lib/deliveries'
import type { Place } from '@fairgarden/procedure/lib/href'
import { followedBy, goByLatest } from '@fairgarden/procedure/lib/parents'
import { standingOf } from '@fairgarden/procedure/lib/people'
import { proposeMoment, tendPulls } from '@fairgarden/procedure/lib/pulls'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import type { ActionState } from '../drafts/actions'

/** Go by a parent's newest documents from now on: whoever leads has looked over what changed. `version` is the one they were shown. */
export async function goByTheirs(place: Place, parent: string, version: number, _state: ActionState, _form: FormData): Promise<ActionState> {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  const at = Date.now()
  if (!session) return { error: 'session_ended', at }
  const { officer, leads } = await standingOf(site.tenant, session.sub)
  if (!officer && !leads) return { error: 'not_allowed', at }
  const waiting = (await followedBy(site)).organizations.find((one) => one.parent === parent)?.waiting
  if (waiting?.byRepository) {
    // It moves there, with a change that this makes.
    const asked = waiting.version === version && (await proposeMoment(site, parent, waiting.adoptedAt))
    refresh()
    if (!asked) return { error: waiting.version === version ? 'in_repository' : 'changed_meanwhile', at }
    after(() => tendPulls(site))
    return { at }
  }
  const done = await goByLatest(site, parent, version, session.sub)
  refresh()
  // There is another by now, which they are shown instead.
  if (!done) return { error: 'changed_meanwhile', at }
  after(() => deliver(site))
  return { at }
}
