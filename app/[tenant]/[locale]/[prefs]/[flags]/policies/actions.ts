'use server'

import { draftHandbook, findDraft, inForce } from '@fairgarden/procedure/lib/drafts'
import { ask } from '@fairgarden/procedure/lib/decisions'
import { fieldsOf, row } from '@fairgarden/procedure/lib/forms/fields'
import { readFactValue } from '@fairgarden/procedure/lib/forms/policy'
import { reach, type Reached } from '@fairgarden/procedure/lib/handbook/links'
import type { FactValue, Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import type { Place } from '@fairgarden/procedure/lib/href'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

export interface AskState extends Partial<Reached> {
  revision?: string
  /** What it was asked with, for the form to keep. */
  facts?: Record<string, FactValue>
  failed?: boolean
  at?: number
}

/** Read what was answered to every question there was, and ask. */
const asking = async (handbook: Handbook, id: Id, form: FormData, run: (facts: Record<Id, FactValue>) => Promise<Reached & { revision?: string }>): Promise<AskState> => {
  const at = Date.now()
  const simulation = simulationOf(handbook, id)
  if (!simulation) return { failed: true, at }
  const given = row(fieldsOf(form).facts)
  const facts = Object.fromEntries(
    simulation.asking.flatMap((policy) =>
      policy.facts.flatMap(({ fact }) => {
        const value = readFactValue(fact, given[fact.id])
        return value === undefined ? [] : [[fact.id, value] as const]
      })
    )
  )
  try {
    const { answer, behind, revision } = await run(facts)
    return { answer, behind, revision, facts, at }
  } catch (error) {
    console.error(`[procedure] ${id} could not be asked`, error)
    return { failed: true, facts, at }
  }
}

/** Ask a policy in force, and every one it goes by, of the compiled policies in storage: what a service asking over the API is told. */
export async function askPolicy(place: Place, id: string, _state: AskState, form: FormData): Promise<AskState> {
  const site = await siteOf(place.tenant)
  if (!(await currentSession(site))) return { failed: true, at: Date.now() }
  const { handbook } = await inForce(site.tenant)
  return asking(handbook, id, form, (facts) => ask(site.tenant, { policy: id, facts }))
}

/** The same of a draft, as it is being written. */
export async function askDraft(place: Place, draft: string, id: string, _state: AskState, form: FormData): Promise<AskState> {
  const site = await siteOf(place.tenant)
  const found = (await currentSession(site)) ? await findDraft(site.tenant, draft) : undefined
  if (!found) return { failed: true, at: Date.now() }
  const handbook = await draftHandbook(found)
  return asking(handbook, id, form, async (facts) => {
    const evaluator = await tryWith(handbook, id)
    return reach(evaluator.links, id, facts, (policy, told) => evaluator.evaluate(policy, told))
  })
}
