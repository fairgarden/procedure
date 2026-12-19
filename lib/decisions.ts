import { adoptedBundles, evaluatorFor, type AdoptedBundle } from './bundles.ts'
import { db } from './db.ts'
import { latestAdoption } from './documents.ts'
import { reach, type Reached } from './handbook/links.ts'
import type { Id } from './handbook/model.ts'

/**
 * Asking a policy something: the compiled policy is fetched from storage,
 * checked, and run in this process. What is in force is asked, or a revision
 * that was: one that was only ever in a draft decides nothing.
 */

export class UnknownPolicyError extends Error {
  readonly what: 'policy' | 'clause' | 'revision' | 'nothing'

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

/**
 * Ask one, and first every policy it goes by: what has to be known for those
 * is asked for in place of what they answer. Which go by which is read from
 * the bundle itself, so one that was in force before is asked as it was then.
 */
export const ask = async (
  tenant: string,
  { policy: asked, facts, revision }: { policy: string; facts: Record<string, unknown>; revision?: string }
): Promise<Reached & { revision: string; version: number }> => {
  const bundle = await bundleFor(tenant, revision)
  const evaluator = await evaluatorFor(tenant, bundle.digest)
  // A standard policy is asked of whichever policy fills it in that version, and a standard agreement of the clause asked for: see `standards.ts`.
  const clauses = evaluator.agreements.get(asked)
  const { clause, ...rest } = facts
  const policy = clauses ? (typeof clause === 'string' ? clauses.get(clause) : undefined) : (evaluator.standards.get(asked) ?? asked)
  if (clauses && policy === undefined) throw new UnknownPolicyError('clause')
  if (!policy || !evaluator.policies.includes(policy)) throw new UnknownPolicyError('policy')
  const told = clauses ? rest : facts
  return { ...reach(evaluator.links, policy, told, (id, given) => evaluator.evaluate(id, given)), revision: bundle.revision, version: bundle.version }
}
