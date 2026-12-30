import { compileHandbook } from './compile.ts'
import { openBundle, type Evaluator } from './evaluate.ts'
import { runExamples, type ExampleResult } from './examples.ts'
import { digestOf } from './files.ts'
import { policiesOf } from './authority.ts'
import { linksIn, needsFor } from './links.ts'
import { emptyHandbook, type DecidingPolicy, type Handbook, type Id, type Organization } from './model.ts'

/**
 * One policy, tried out as it is being written: compiled on its own, and its
 * examples run, so whoever is writing sees what it does before saving it as a
 * version. Compiled once for as long as it says the same.
 */

export interface Trial {
  evaluator: Evaluator
  examples: ExampleResult[]
}

const tried = new Map<string, Promise<Trial>>()
const MOST_KEPT = 100

/**
 * Any policy of some documents, or several, with every other that they go by:
 * to ask it as a program will once they are in force. Throws when one of them
 * has a blank in it.
 */
export const tryWith = async (handbook: Handbook, ...ids: [Id, ...Id[]]): Promise<Evaluator> => {
  const all = policiesOf(handbook)
  const links = linksIn(all)
  const policies = Object.fromEntries(ids.flatMap((id) => needsFor(links, id).policies.map((needed) => [needed, all[needed]])))
  const key = digestOf({ policies, organization: handbook.organization })
  const known = together.get(key)
  if (known) return known
  if (together.size >= MOST_KEPT) together.delete(together.keys().next().value!)
  const trying = compileHandbook({ ...emptyHandbook(), organization: handbook.organization, policies }).then(({ archive }) => {
    if (!archive) throw new Error(`There was nothing to compile in ${ids.join(', ')}`)
    return openBundle(archive)
  })
  trying.catch(() => together.delete(key))
  together.set(key, trying)
  return trying
}
const together = new Map<string, Promise<Evaluator>>()

const compile = async (policy: DecidingPolicy, organization: Organization): Promise<Evaluator> => {
  const compiled = await compileHandbook({ ...emptyHandbook(), organization, policies: { [policy.id]: policy } })
  if (!compiled.archive) throw new Error(`There was nothing to compile in ${policy.id}`)
  return openBundle(compiled.archive)
}

/** Only for a policy that `isComplete`: one with a blank in it has nothing to compile. */
export const tryOut = (policy: DecidingPolicy, organization: Organization): Promise<Trial> => {
  const key = digestOf({ policy, organization })
  const known = tried.get(key)
  if (known) return known
  if (tried.size >= MOST_KEPT) tried.delete(tried.keys().next().value!)
  const trying = compile(policy, organization)
    .then(async (evaluator) => ({
      evaluator,
      examples: await runExamples(evaluator, { ...emptyHandbook(), organization, policies: { [policy.id]: policy } }),
    }))
    .catch((error: unknown) => {
      tried.delete(key)
      throw error
    })
  tried.set(key, trying)
  return trying
}
