import { AMENDING, changesSaidBy, sameChanges } from './amending.ts'
import { inTheirWords } from './bodies.ts'
import { factsIn } from './conditions.ts'
import { canonical } from './files.ts'
import { changingTheBylaws } from './library/bylaws.ts'
import type { BylawsChanges, FactValue, Handbook, PermissionPolicy, Policy } from './model.ts'

/**
 * How the bylaws change is kept twice: as numbers with them, and in their own
 * words, as a rule to be asked (see `amending.ts`). Whichever of the two is
 * changed, the other is changed to say the same. Where both are, or the rule is
 * written so that its numbers cannot be read, they are let be, and the checks
 * say so.
 */

/** The two, as they were before something was changed. */
export interface Step {
  changes: BylawsChanges
  said: Policy | undefined
}

const saidIn = ({ policies }: Pick<Handbook, 'policies'>): Policy | undefined => (Object.hasOwn(policies, AMENDING) ? policies[AMENDING] : undefined)

export const stepOf = (handbook: Pick<Handbook, 'bylaws' | 'policies'>): Step => structuredClone({ changes: handbook.bylaws.changes, said: saidIn(handbook) })

/** What the template writes from some numbers, in this group's words. */
const written = (handbook: Handbook, changes: BylawsChanges): PermissionPolicy => inTheirWords(handbook, changingTheBylaws(changes))

const NUMBERED = new Set(['notice', 'votes', 'quorum'])
const WORDS = ['title', 'purpose', 'notes', 'subject', 'action'] as const

/**
 * The rule written again for the numbers there are now. Whatever the group put
 * in its own words stays; what came with the numbers it had comes with the new
 * ones. So does anything it asks of its own beside them, and the examples it
 * wrote, for the checks to try on the new numbers.
 */
const rewritten = (handbook: Handbook, said: PermissionPolicy, was: BylawsChanges): PermissionPolicy => {
  const [old, now] = [written(handbook, was), written(handbook, handbook.bylaws.changes)]
  const words = Object.fromEntries(WORDS.map((key) => [key, canonical(said[key] ?? null) === canonical(old[key] ?? null) ? now[key] : said[key]]))
  const extra = said.requirements.filter(({ id }) => !NUMBERED.has(id))
  const asked = new Set(extra.flatMap(({ condition, unless }) => [condition, ...(unless ? [unless] : [])].flatMap(factsIn)))
  const facts = [...now.facts, ...said.facts.filter(({ id }) => asked.has(id) && !now.facts.some((fact) => fact.id === id))]
  // What it asks of its own is met in the new examples as it is in its own example of a yes.
  const yes = said.examples.find(({ expect }) => expect.allow)?.facts ?? {}
  const met: Record<string, FactValue> = Object.fromEntries([...asked].flatMap((id) => (Object.hasOwn(yes, id) ? [[id, yes[id]]] : [])))
  const theirs = said.examples.filter(({ id }) => !old.examples.some((example) => example.id === id))
  return {
    ...said,
    ...words,
    facts,
    requirements: [...now.requirements, ...extra],
    examples: [...now.examples.map((example) => ({ ...example, facts: { ...met, ...example.facts } })), ...theirs],
  }
}

/**
 * Changes `handbook`: the rule says what the numbers kept with the bylaws do,
 * as somebody chooses where the two say different things. One whose numbers
 * cannot be read is written again whole.
 */
export const ruleAsBylaws = (handbook: Handbook): void => {
  const said = saidIn(handbook)
  if (!said) return
  const was = changesSaidBy(said)
  handbook.policies[AMENDING] = said.kind === 'permission' && was ? rewritten(handbook, said, was) : written(handbook, handbook.bylaws.changes)
}

/** Changes `handbook`: the numbers kept with the bylaws are what the rule says, where they can be read from it. */
export const bylawsAsRule = (handbook: Handbook): void => {
  const said = changesSaidBy(saidIn(handbook))
  if (said) handbook.bylaws.changes = said
}

/** Changes `handbook`: the one of the two that was not changed since `before` says what the other does now. */
export const keepInStep = (handbook: Handbook, before: Step): void => {
  const said = saidIn(handbook)
  if (!said) return
  const { changes } = handbook.bylaws
  const [changed, reworded] = [canonical(before.changes) !== canonical(changes), canonical(before.said ?? null) !== canonical(said)]
  if (changed && !reworded) {
    // Only one that said the same as the numbers did, and asks nothing of its own beside them.
    const was = changesSaidBy(said)
    if (said.kind !== 'permission' || !was || !sameChanges(was, before.changes) || said.requirements.some(({ id }) => !NUMBERED.has(id))) return
    handbook.policies[AMENDING] = rewritten(handbook, said, before.changes)
  } else if (reworded && !changed) {
    const now = changesSaidBy(said)
    if (now && !sameChanges(now, changes)) handbook.bylaws.changes = now
  }
}
