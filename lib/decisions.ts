import { builtBundle, type BuiltBundle } from './built.ts'
import { adoptedBundles, builtEvaluator, BundleUnavailableError, evaluatorFor, type AdoptedBundle } from './bundles.ts'
import { db } from './db.ts'
import { latestAdoption, versionAt, versionOf } from './documents.ts'
import { agreedDigest, heldTo, settlesTheSame } from './handbook/agreed.ts'
import { policiesOf } from './handbook/authority.ts'
import { isBinding, settledFor } from './handbook/bindings.ts'
import { linksIn, needsFor, reach, type Link, type Reached } from './handbook/links.ts'
import type { Evaluator } from './handbook/evaluate.ts'
import type { FactValue, Handbook, Id } from './handbook/model.ts'
import { agreementsIn, standardsIn } from './handbook/standards.ts'

/**
 * Asking a policy something: the compiled policy is fetched from storage,
 * checked, and run in this process. What is in force is asked, or a revision
 * that was: one that was only ever in a draft decides nothing.
 */

export class UnknownPolicyError extends Error {
  readonly what: 'policy' | 'clause' | 'revision' | 'affiliate' | 'nothing'

  constructor(what: UnknownPolicyError['what']) {
    super(what === 'nothing' ? 'No policy is in force' : `There is no such ${what}`)
    this.name = 'UnknownPolicyError'
    this.what = what
  }
}

/**
 * The compiled policies that have been in force, by revision, or the ones now.
 * Now is the last version adopted, whatever came before it: one with nothing
 * to run has nothing to answer, and a version before it is not asked instead.
 */
export const bundleFor = async (tenant: string, revision?: string): Promise<AdoptedBundle> => {
  const [adopted, latest] = await Promise.all([adoptedBundles(tenant), revision === undefined ? db().then((database) => latestAdoption(database, tenant)) : undefined])
  if (revision === undefined) {
    // Newest first: the last adoption's own, if it has one.
    const now = adopted[0]
    if (!latest || now?.version !== latest.number) throw new UnknownPolicyError('nothing')
    return now
  }
  const found = adopted.find((bundle) => bundle.revision === revision)
  if (!found) throw new UnknownPolicyError('revision')
  return found
}

/** The documents as they were at a moment, and what answers for them: each policy, with those it goes by. */
export interface Then {
  handbook: Handbook
  open: (policy: Id) => Promise<Evaluator>
}
export type ReadThen = (asOf: string) => Promise<Then | undefined>

/** This organization's own. */
export const ownThen =
  (tenant: string): ReadThen =>
  async (asOf) => {
    const then = await versionAt(tenant, new Date(asOf))
    const bundle = then?.adoption?.bundle
    return bundle ? { handbook: then.handbook, open: () => evaluatorFor(tenant, bundle) } : undefined
  }

/** A policy that an affiliate goes by as both sides last signed it, where it says something else now. */
export interface AsSigned extends Then {
  asOf: string
  /** The day the second of them signed. */
  on: string
}
export interface Held {
  /** By the policy's id. */
  signed: ReadonlyMap<Id, AsSigned>
  /** Those that something holds them to as they are now. */
  now: ReadonlySet<Id>
}

/**
 * Which policies those are. An agreement that has changed holds whoever signed
 * it to what they signed, until they sign the change: its rules as much as its
 * terms. A policy that something else holds them to as it is now is gone by as
 * it is now; and one that two agreements have, as whichever they signed last.
 *
 * Throws where what they signed cannot be had: nothing is decided for them by
 * rules they have not agreed to, and nobody guesses.
 */
export const heldAsSigned = async (handbook: Handbook, affiliate: Id, read: ReadThen): Promise<Held> => {
  const found = Object.hasOwn(handbook.affiliates, affiliate) ? handbook.affiliates[affiliate] : undefined
  if (!found) throw new UnknownPolicyError('affiliate')
  const signed = new Map<Id, AsSigned>()
  const { now, before } = heldTo(handbook, found)
  for (const { binding, last } of before) {
    const ids = last.policies.filter((id) => !now.has(id))
    if (ids.length === 0) continue
    const then = await read(last.asOf)
    const was = then && Object.hasOwn(then.handbook.policies, binding.id) ? then.handbook.policies[binding.id] : undefined
    if (!then || !was || !isBinding(was) || agreedDigest(then.handbook, was) !== last.digest) throw new BundleUnavailableError(last.digest, new Error(`${binding.id} is not to be had as it was signed as of ${last.asOf}`))
    for (const id of ids) {
      const policy = Object.hasOwn(then.handbook.policies, id) ? then.handbook.policies[id] : undefined
      if (!policy) continue
      const is = Object.hasOwn(handbook.policies, id) ? handbook.policies[id] : undefined
      if (is && is.standard === policy.standard && settlesTheSame(policy, is)) signed.delete(id)
      else signed.set(id, { ...then, asOf: last.asOf, on: last.us.on > last.them.on ? last.us.on : last.them.on })
    }
  }
  return { signed, now }
}

/** The documents as they are for whom that is so: what somebody is asked, before a policy is, is what the policy they go by asks. */
export const withHeld = (handbook: Handbook, { signed }: Held): Handbook =>
  signed.size === 0 ? handbook : { ...handbook, policies: { ...handbook.policies, ...Object.fromEntries([...signed].map(([id, then]) => [id, then.handbook.policies[id]])) } }

/**
 * Ask one, and first every policy it goes by: what has to be known for those
 * is asked for in place of what they answer. Which go by which is read from
 * the bundle itself, so one that was in force before is asked as it was then.
 */
export const ask = async (
  tenant: string,
  { policy: asked, facts, revision, affiliate }: { policy: string; facts: Record<string, unknown>; revision?: string; /** The one it is asked about, by its id: see `askIn`. */ affiliate?: string }
): Promise<Answered & { revision: string; version: number }> => {
  const bundle = await bundleFor(tenant, revision)
  // Whom the documents bound to what in that version, and not since.
  const handbook = affiliate === undefined ? undefined : (await versionOf(tenant, bundle.version))?.handbook
  const about = handbook && { handbook, affiliate: affiliate!, held: await heldAsSigned(handbook, affiliate!, ownThen(tenant)) }
  return { ...(await askIn(await evaluatorFor(tenant, bundle.digest), asked, facts, about)), revision: bundle.revision, version: bundle.version }
}

/**
 * The same, of a policy of an organization that this one follows: as this site
 * was built with it, or as it was delivered. It is asked as what this one is
 * to it, by what binds it there.
 */
export const askFollowed = async (
  tenant: string,
  { handbook, bundle }: { handbook: Handbook; bundle: BuiltBundle },
  { policy, facts, read }: { policy: string; facts: Record<string, unknown>; /** That organization's documents as they were, for what this one last signed of them. */ read: ReadThen }
): Promise<Answered & { revision: string }> => {
  // It is told of no affiliate but itself.
  const [itself] = Object.keys(handbook.affiliates)
  const about = itself === undefined ? undefined : { handbook, affiliate: itself, held: await heldAsSigned(handbook, itself, read) }
  return {
    ...(await askIn(await (builtBundle(bundle.digest) ? builtEvaluator(bundle.digest) : evaluatorFor(tenant, bundle.digest)), policy, facts, about)),
    revision: bundle.revision,
  }
}

/** An answer, with what was settled of what it asks for the affiliate it was asked about. */
export interface Answered extends Reached {
  settled?: Record<Id, FactValue>
  /** Which of the policies it took were asked as both sides last signed them, and not as they are now: the moment whose documents those are, and the day they were signed. */
  asSigned?: Record<Id, Pick<AsSigned, 'asOf' | 'on'>>
}

/** Which policy of some documents is asked for: by its id; as the standard it fills; or as a clause of a standard agreement. */
const namedIn = (handbook: Handbook, asked: string, clause: unknown): Id | undefined => {
  const agreement = agreementsIn(handbook).get(asked)
  if (agreement) return typeof clause === 'string' ? agreement.clauses.get(clause) : undefined
  return standardsIn(handbook).get(asked)?.id ?? (Object.hasOwn(handbook.policies, asked) ? asked : undefined)
}

/**
 * About an affiliate, what the policies that bind it settle is what is gone by,
 * whatever else is said: a garden's own limit is the one that was adopted for
 * it. See `handbook/bindings.ts`. And where an agreement has changed since both
 * last signed it, its policies are asked as they were then.
 */
const askIn = async (evaluator: Evaluator, asked: string, facts: Record<string, unknown>, about?: { handbook: Handbook; affiliate: Id; held: Held }): Promise<Answered> => {
  // A standard policy is asked of whichever policy fills it in that version, and a standard agreement of the clause asked for: see `standards.ts`.
  const clauses = evaluator.agreements.get(asked)
  const { clause, ...rest } = facts
  const now = clauses ? (typeof clause === 'string' ? clauses.get(clause) : undefined) : (evaluator.standards.get(asked) ?? asked)
  const held: Held['signed'] = about?.held.signed ?? new Map()
  // What filled it when they signed, where another does by now that nothing holds them to.
  const then = now !== undefined && (held.has(now) || about?.held.now.has(now)) ? now : [...held.values()].map(({ handbook }) => namedIn(handbook, asked, clause)).findLast((id) => id !== undefined && held.has(id))
  const policy = then ?? now
  if (clauses && policy === undefined) throw new UnknownPolicyError('clause')
  if (!policy || !(evaluator.policies.includes(policy) || held.has(policy))) throw new UnknownPolicyError('policy')

  // Each as it is gone by; and whatever one of then went by that there is no more of, as it was too.
  const links = new Map<Id, Link>(evaluator.links)
  const from = new Map<Id, AsSigned>(held)
  for (const [id, then] of held) {
    const were = linksIn(policiesOf(then.handbook))
    for (const one of needsFor(were, id).policies) {
      if (one !== id && (links.has(one) || held.has(one))) continue
      links.set(one, were.get(one)!)
      from.set(one, then)
    }
  }
  const { policies } = needsFor(links, policy)
  const opened = new Map(await Promise.all(policies.flatMap((id) => (from.has(id) ? [from.get(id)!.open(id).then((then) => [id, then] as const)] : []))))

  const told = clauses ? rest : facts
  const settled = about ? settledFor(about.handbook, about.handbook.affiliates[about.affiliate], policies) : {}
  const reached = reach(links, policy, { ...told, ...settled }, (id, given) => (opened.get(id) ?? evaluator).evaluate(id, given))
  const asSigned = Object.fromEntries(policies.flatMap((id) => (held.has(id) ? [[id, { asOf: held.get(id)!.asOf, on: held.get(id)!.on }]] : [])))
  return { ...reached, ...(Object.keys(settled).length > 0 ? { settled } : {}), ...(Object.keys(asSigned).length > 0 ? { asSigned } : {}) }
}
