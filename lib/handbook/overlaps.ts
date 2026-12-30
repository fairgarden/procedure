import { authorityIn } from './authority.ts'
import type { Evaluator } from './evaluate.ts'
import { isFixed } from './repository.ts'
import type { ChoicePolicy, FactValue, Handbook, Id } from './model.ts'
import { standardsIn } from './standards.ts'

/**
 * Two standards that ask the same question, one about everything of a kind
 * and the other about a part of it: who decides what, and who approves
 * spending. A group answers both, each with a policy of its own, and the two
 * can disagree: its table says the leadership approves purchases, and its
 * purchasing rules that the members vote on any above $60. Nothing else would
 * notice, since each standard has one policy, and each policy holds by its
 * own examples.
 *
 * So each example of the narrower policy is asked of the broader one as well,
 * as the part it is about, and where the two name somebody different to
 * decide, the checks say so (see `checks.ts`), and so does the home page.
 * What a group has noted already, as an inconsistency of the two, is not said
 * again.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface Overlap {
  /** The standard about everything of a kind. */
  broad: string
  /** Asked as the part: by the first of these facts it has, as the first of these choices it has. Each group names its choices its own way. */
  as: { facts: readonly Id[]; choices: readonly Id[] }
  /** The standard about the part. */
  narrow: string
  /** Only those of the narrower policy's examples these facts hold for: where it is about more than the part. */
  where?: Readonly<Record<Id, FactValue>>
}

const DECISIONS = 'meetings.fairgarden.org/policies/decision-threshold'
const KIND = ['decision-kind', 'matter']
const SPENDING = 'finances.fairgarden.org/policies/spending-approval'

export const OVERLAPS: readonly Overlap[] = [
  { broad: DECISIONS, as: { facts: KIND, choices: ['purchases', 'purchase', 'spending', 'expenses'] }, narrow: SPENDING, where: { emergency: false } },
  { broad: DECISIONS, as: { facts: KIND, choices: ['emergency', 'emergencies', 'emergency-expenses'] }, narrow: SPENDING, where: { emergency: true } },
  { broad: DECISIONS, as: { facts: KIND, choices: ['grants', 'grant'] }, narrow: 'finances.fairgarden.org/policies/grants' },
  { broad: DECISIONS, as: { facts: KIND, choices: ['fundraisers', 'fundraising', 'activities'] }, narrow: 'events.fairgarden.org/policies/activity-approval' },
  { broad: DECISIONS, as: { facts: KIND, choices: ['changes', 'design', 'space-changes'] }, narrow: 'operations.fairgarden.org/policies/space-changes' },
]

/** Where two of the group's own policies have somebody different decide the same thing. */
export interface Disagreement {
  /** The narrower policy, and the example of it they disagree on. */
  policy: Id
  example: { id: Id; title: string }
  /** Who it has decide. */
  says: string
  /** The broader policy, and who it has decide. */
  other: Id
  otherSays: string
}

/** The group's own, of a choice: a parent's is the parent's to look at. */
const ownChoice = (handbook: Handbook, filled: Map<string, { id: Id }>, standard: string): ChoicePolicy | undefined => {
  const found = filled.get(standard)
  const policy = found && handbook.policies[found.id]
  return policy?.kind === 'choice' && !isFixed(handbook, { kind: 'policies', id: policy.id }) ? policy : undefined
}

/** Whether the group has noted it already, as an inconsistency about both. */
const noted = (handbook: Handbook, a: Id, b: Id) => (handbook.inconsistencies ?? []).some(({ policies }) => policies.includes(a) && policies.includes(b))

/**
 * Where the group's policies for two overlapping standards disagree, asked of
 * its compiled policies. Only where both name the role that decides: said so,
 * or read from the words as a step's are ("the Treasurer", "the members").
 */
export const disagreementsIn = (handbook: Handbook, evaluator: Pick<Evaluator, 'evaluate'>): Disagreement[] => {
  const filled = standardsIn(handbook)
  const found: Disagreement[] = []
  for (const { broad, as, narrow, where } of OVERLAPS) {
    const [whole, part] = [ownChoice(handbook, filled, broad), ownChoice(handbook, filled, narrow)]
    if (!whole || !part || whole.id === part.id || noted(handbook, whole.id, part.id)) continue
    const fact = whole.facts.find((each) => each.type === 'choice' && as.facts.includes(each.id))
    const choice = fact?.type === 'choice' ? as.choices.find((id) => fact.choices.some((each) => each.id === id)) : undefined
    if (!fact || !choice) continue
    for (const example of part.examples) {
      if (where && Object.entries(where).some(([id, value]) => example.facts[id] !== value)) continue
      const outcome = part.outcomes.find(({ id }) => id === example.expect.outcome)
      const theirs = outcome && (outcome.authority ?? authorityIn(handbook, outcome.label))
      if (!outcome || !theirs) continue
      let answer
      try {
        answer = evaluator.evaluate(whole.id, { ...example.facts, [fact.id]: choice })
      } catch {
        continue
      }
      if (answer.kind !== 'choice' || answer.missing.length > 0) continue
      const ours = answer.authority ?? (answer.label ? authorityIn(handbook, answer.label) : undefined)
      if (!ours || ours === theirs) continue
      found.push({ policy: part.id, example: { id: example.id, title: example.title || example.id }, says: outcome.label, other: whole.id, otherSays: answer.label ?? answer.outcome ?? '' })
    }
  }
  return found
}
