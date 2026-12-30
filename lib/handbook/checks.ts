import { policiesOf } from './authority.ts'
import { CompileError, compileHandbook } from './compile.ts'
import { findingsIn } from './consistent.ts'
import { openBundle } from './evaluate.ts'
import { runExamples, type ExampleResult } from './examples.ts'
import { isFixed } from './repository.ts'
import { disagreementsIn } from './overlaps.ts'
import { type Handbook, type Id } from './model.ts'
import { problemsIn, type Problem } from './structure.ts'

/**
 * The checks: what a continuous integration job would do with the documents.
 * Everything a rule needs is there; every policy compiles; and every example,
 * asked of the compiled policy itself, gives the answer its author said it
 * should.
 */

export interface Report {
  problems: Problem[]
  examples: ExampleResult[]
  /** What the compiler would not have, if it would not: a fault of this service's rather than the author's. */
  compiler: { message: string; policy?: Id } | null
  /** Where the draft and what is in force now both changed the same thing. */
  conflicts: string[]
  /** The compiled policies, by their digest; null when there are none, or they did not compile. */
  bundle: string | null
  revision: string | null
  /** The policies do as their examples say: enough to save a version. */
  holds: boolean
  /** And nothing else is wrong: enough to adopt it. */
  passed: boolean
}

export interface Checked {
  report: Report
  compiled?: { archive: Uint8Array; digest: string; revision: string; rego: { path: string; text: string }[] }
}

/** Requirements that no example fails by alone: drop one, and nothing would notice. */
const unshown = (handbook: Handbook, examples: ExampleResult[]): Problem[] =>
  Object.values(handbook.policies).flatMap((policy) => {
    // A parent's examples are its own to add to, and the repository's are added to there.
    if (policy.kind !== 'permission' || isFixed(handbook, { kind: 'policies', id: policy.id })) return []
    const alone = new Set(
      examples.flatMap(({ policy: id, answer }) => {
        const reasons = id === policy.id && answer?.kind === 'permission' ? Object.keys(answer.reasons) : []
        return reasons.length === 1 ? reasons : []
      })
    )
    return policy.requirements.flatMap(({ id }, index) =>
      alone.has(id)
        ? []
        : [{ code: 'examples-skip-requirement', level: 'advice', about: { kind: 'policy', id: policy.id }, what: String(index + 1) } as const]
    )
  })

export const check = async (handbook: Handbook, { conflicts = [] }: { conflicts?: string[] } = {}): Promise<Checked> => {
  // What is said twice, and not alike, is for the group to settle: it stops nothing.
  const problems = [
    ...problemsIn(handbook),
    ...(await findingsIn(handbook)).map((finding): Problem => ({ code: 'policies-inconsistent', level: 'advice', about: { kind: 'policy', id: finding.in }, what: finding.title, finding })),
  ]
  const report: Report = {
    problems,
    examples: [],
    compiler: null,
    conflicts,
    bundle: null,
    revision: null,
    holds: false,
    passed: false,
  }
  // A rule with a blank in it has nothing to run, and the reader has been told which it is.
  const broken = (about: 'policy' | 'any') =>
    problems.some((problem) => problem.level === 'error' && (about === 'any' || (problem.about.kind === 'policy' && problem.code !== 'policy-unplaced' && problem.code !== 'policy-placed-twice')))
  if (broken('policy')) return { report }
  // What is put together from the rest, such as whose each task is, is asked like any other: it is compiled with them, and alone.
  if (Object.keys(policiesOf(handbook)).length === 0) {
    report.holds = true
    report.passed = !broken('any') && conflicts.length === 0
    return { report }
  }

  let compiled
  try {
    compiled = await compileHandbook(handbook)
  } catch (error) {
    if (!(error instanceof CompileError)) throw error
    console.error('[procedure] a policy would not compile', error)
    report.compiler = { message: error.message, ...(error.policy ? { policy: error.policy } : {}) }
    return { report }
  }
  if (!compiled.archive) return { report }

  const evaluator = await openBundle(compiled.archive)
  report.examples = await runExamples(evaluator, handbook)
  problems.push(...unshown(handbook, report.examples))
  // Two of its own policies that have somebody different decide the same thing.
  for (const { policy, example, says, other, otherSays } of disagreementsIn(handbook, evaluator)) {
    problems.push({ code: 'policies-disagree', level: 'advice', about: { kind: 'policy', id: policy }, what: example.title, disagrees: { says, other: handbook.policies[other]?.title || other, otherSays } })
  }
  report.bundle = compiled.digest
  report.revision = compiled.revision
  report.holds = report.examples.every(({ passed }) => passed)
  report.passed = report.holds && !broken('any') && conflicts.length === 0
  return { report, compiled }
}
