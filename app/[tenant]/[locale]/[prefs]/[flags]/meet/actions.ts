'use server'

import type { Place } from '@fairgarden/procedure/lib/href'
import { confirmKey } from '@fairgarden/procedure/lib/meeting'
import { DraftError } from '@fairgarden/procedure/lib/drafts'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import { refresh } from 'next/cache'
import type { ActionState } from '../drafts/actions'

/** An officer has seen, on the screen of one of another organization's, that a key is theirs. */
export async function confirmTheirKey(place: Place, party: string, key: string, _state: ActionState, _form: FormData): Promise<ActionState> {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  const at = Date.now()
  if (!session) return { error: 'session_ended', at }
  try {
    await confirmKey(site, party, key, session.sub)
  } catch (error) {
    refresh()
    if (error instanceof DraftError) return { error: error.code, at }
    console.error('[procedure] a key could not be confirmed', error)
    return { error: 'unknown', at }
  }
  refresh()
  return { at }
}
