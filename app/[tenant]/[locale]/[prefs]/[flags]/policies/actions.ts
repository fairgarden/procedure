'use server'

import { draftHandbook, findDraft, inForce } from '@fairgarden/procedure/lib/drafts'
import { ask, askFollowed, heldAsSigned, ownThen, withHeld, type Answered, type ReadThen } from '@fairgarden/procedure/lib/decisions'
import { fieldsOf, row } from '@fairgarden/procedure/lib/forms/fields'
import { readFactValue } from '@fairgarden/procedure/lib/forms/policy'
import { reach, type Reached } from '@fairgarden/procedure/lib/handbook/links'
import { factValueInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import type { Affiliate, FactValue, Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { simulationOf, type Asking } from '@fairgarden/procedure/lib/handbook/simulation'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import type { Place } from '@fairgarden/procedure/lib/href'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { currentSession } from '@fairgarden/procedure/lib/session'
import { theirsAt } from '@fairgarden/procedure/lib/signed'
import { siteOf } from '@fairgarden/procedure/lib/site-request'

export interface AskState extends Partial<Reached> {
  revision?: string
  /** What it was asked with, for the form to keep. */
  facts?: Record<string, FactValue>
  /** The affiliate it was asked about, and what was settled for it already, in words. */
  about?: string
  settled?: { name: string; settled: string }
  /** What it was asked as that affiliate last signed it, and on which day; with what it asks then, where that is not what it asks now. */
  asSigned?: { name: string; policies: string; on: string }
  asking?: Asking[]
  titles?: Record<Id, string>
  failed?: boolean
  at?: number
}

/** Read what was answered to every question there was, and ask. */
const asking = async (
  handbook: Handbook,
  id: Id,
  form: FormData,
  run: (facts: Record<Id, FactValue>, about: Affiliate | undefined) => Promise<Reached & Pick<Answered, 'settled' | 'asSigned'> & { revision?: string }>,
  { itself, read }: { /** Whom it is asked about, for one that is always asked about the same. */ itself?: Affiliate; /** The documents as they were, for what an affiliate last signed of them. */ read?: ReadThen } = {}
): Promise<AskState> => {
  const at = Date.now()
  const picked = String(form.get('about') ?? '')
  const affiliate = itself ?? (Object.hasOwn(handbook.affiliates, picked) ? handbook.affiliates[picked] : undefined)
  const about = itself ? undefined : affiliate?.id
  let documents = handbook
  try {
    if (affiliate && read) documents = withHeld(handbook, await heldAsSigned(handbook, affiliate.id, read))
  } catch (error) {
    console.error(`[procedure] what ${affiliate!.id} last signed of ${id} could not be had`, error)
    return { failed: true, at, about }
  }
  const simulation = simulationOf(documents, id)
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
  // The form is of what is in force: where they go by something else, it asks that from here on.
  const otherwise = documents === handbook ? {} : { asking: simulation.asking, titles: simulation.titles }
  try {
    const { answer, behind, revision, settled = {}, asSigned = {} } = await run(facts, affiliate)
    const words = simulation.asking.flatMap((policy) =>
      policy.facts.flatMap(({ fact }) => (Object.hasOwn(settled, fact.id) ? [factValueInEnglish(fact, settled[fact.id], { currency: handbook.organization.currency })] : []))
    )
    const signed = Object.keys(asSigned)
    const on = signed.map((policy) => asSigned[policy].on).sort().at(-1)
    return { answer, behind, revision, facts, at, about, ...otherwise, ...(affiliate && on ? { asSigned: { name: affiliate.name, policies: signed.map((policy) => documents.policies[policy].title).join('; '), on } } : {}), ...(affiliate && words.length > 0 ? { settled: { name: affiliate.name, settled: words.join('; ') } } : {}) }
  } catch (error) {
    console.error(`[procedure] ${id} could not be asked`, error)
    return { failed: true, facts, at, about, ...otherwise }
  }
}

/** Ask a policy in force, and every one it goes by, of the compiled policies in storage: what a service asking over the API is told. */
export async function askPolicy(place: Place, id: string, _state: AskState, form: FormData): Promise<AskState> {
  const site = await siteOf(place.tenant)
  if (!(await currentSession(site))) return { failed: true, at: Date.now() }
  const { handbook } = await inForce(site.tenant)
  return asking(handbook, id, form, (facts, about) => ask(site.tenant, { policy: id, facts, ...(about ? { affiliate: about.id } : {}) }), { read: ownThen(site.tenant) })
}

/** The same of a policy of an organization that this one follows. */
export async function askParentPolicy(place: Place, parent: string, id: string, _state: AskState, form: FormData): Promise<AskState> {
  const site = await siteOf(place.tenant)
  const found = (await currentSession(site)) ? (await followedBy(site)).organizations.find((organization) => organization.id === parent) : undefined
  if (!found?.bundle) return { failed: true, at: Date.now() }
  const { handbook, bundle } = found
  // About this one: it is told of no affiliate but itself.
  const then = theirsAt(site, found)
  const read: ReadThen = async (asOf) => {
    const documents = await then(asOf)
    return documents && { handbook: documents, open: (policy) => tryWith(documents, policy) }
  }
  return asking(handbook, id, form, (facts) => askFollowed(site.tenant, { handbook, bundle }, { policy: id, facts, read }), { itself: Object.values(handbook.affiliates)[0], read })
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
