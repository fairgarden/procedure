import { AMENDING, changesSaidBy, numbersIn, sameChanges } from './amending.ts'
import { inTheirWords } from './bodies.ts'
import { factsIn } from './conditions.ts'
import { canonical } from './files.ts'
import { isFixed } from './repository.ts'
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

/** Either of them a parent organization's, or the repository's, which is never written over here, whatever the other says. */
const held = (handbook: Handbook): boolean => isFixed(handbook, { kind: 'policies', id: AMENDING }) || isFixed(handbook, 'bylaws/changes')

export const stepOf = (handbook: Pick<Handbook, 'bylaws' | 'policies'>): Step => structuredClone({ changes: handbook.bylaws.changes, said: saidIn(handbook) })

/** What the template writes from some numbers, in this group's words. */
const written = (handbook: Handbook, changes: BylawsChanges): PermissionPolicy => inTheirWords(handbook, changingTheBylaws(changes))

const NUMBERED = new Set(['notice', 'votes', 'quorum', 'consent', 'as-sent'])
const WORDS = ['title', 'purpose', 'notes', 'subject', 'action'] as const
const FACT_WORDS = ['label', 'negative', 'help', 'unit'] as const

/** Whether the group said something otherwise than the template did. */
const reworded = (theirs: unknown, template: unknown) => canonical(theirs ?? null) !== canonical(template ?? null)

/** `fresh`, with the words of `key` that the group wrote in `mine` in place of the template's in `old`. */
const theirWords = <T extends object>(fresh: T, mine: T | undefined, old: T | undefined, keys: readonly (keyof T)[]): T => {
  if (!mine || !old) return fresh
  const kept = { ...fresh }
  for (const key of keys) {
    if (!reworded(mine[key], old[key])) continue
    if (mine[key] === undefined) delete kept[key]
    else kept[key] = mine[key]
  }
  return kept
}

/**
 * The rule written again for the numbers there are now. Whatever the group put
 * in its own words stays; what came with the numbers it had comes with the new
 * ones. So does anything it asks of its own beside them, and the examples it
 * wrote, for the checks to try on the new numbers.
 */
const rewritten = (handbook: Handbook, said: PermissionPolicy, was: BylawsChanges): PermissionPolicy => {
  // Whether its words can be changed at the meeting is said by the rule alone where nobody was asked: it says so still.
  const saying = (changes: BylawsChanges): BylawsChanges => ({ ...changes, atMeeting: changes.atMeeting ?? numbersIn(said)?.atMeeting })
  const [old, now] = [written(handbook, saying(was)), written(handbook, saying(handbook.bylaws.changes))]
  const words = Object.fromEntries(WORDS.map((key) => [key, reworded(said[key], old[key]) ? said[key] : now[key]]))
  // The same for each part of it, by its id: a reason, what a fact is called, what an example is called.
  const byId = <T extends { id: string }>(things: readonly T[], id: string) => things.find((thing) => thing.id === id)
  const requirements = now.requirements.map((fresh) => theirWords(fresh, byId(said.requirements, fresh.id), byId(old.requirements, fresh.id), ['reason']))
  const nowFacts = now.facts.map((fresh) => {
    const [mine, before] = [byId(said.facts, fresh.id), byId(old.facts, fresh.id)]
    return mine?.type === fresh.type ? theirWords(fresh, mine, before?.type === fresh.type ? before : undefined, FACT_WORDS as readonly (keyof typeof fresh)[]) : fresh
  })
  const examples = now.examples.map((fresh) => theirWords(fresh, byId(said.examples, fresh.id), byId(old.examples, fresh.id), ['title']))
  const extra = said.requirements.filter(({ id }) => !NUMBERED.has(id))
  const asked = new Set(extra.flatMap(({ condition, unless }) => [condition, ...(unless ? [unless] : [])].flatMap(factsIn)))
  const facts = [...nowFacts, ...said.facts.filter(({ id }) => asked.has(id) && !now.facts.some((fact) => fact.id === id))]
  // What it asks of its own is met in the new examples as it is in its own example of a yes.
  const yes = said.examples.find(({ expect }) => expect.allow)?.facts ?? {}
  const met: Record<string, FactValue> = Object.fromEntries([...asked].flatMap((id) => (Object.hasOwn(yes, id) ? [[id, yes[id]]] : [])))
  const theirs = said.examples.filter(({ id }) => !old.examples.some((example) => example.id === id))
  return {
    ...said,
    ...words,
    facts,
    requirements: [...requirements, ...extra],
    examples: [...examples.map((example) => ({ ...example, facts: { ...met, ...example.facts } })), ...theirs],
  }
}

/**
 * Changes `handbook`: the rule says what the numbers kept with the bylaws do,
 * as somebody chooses where the two say different things. One whose numbers
 * cannot be read is written again whole.
 */
export const ruleAsBylaws = (handbook: Handbook): void => {
  const said = saidIn(handbook)
  if (!said || held(handbook)) return
  const was = changesSaidBy(said)
  handbook.policies[AMENDING] = said.kind === 'permission' && was ? rewritten(handbook, said, was) : written(handbook, handbook.bylaws.changes)
}

/** The numbers a rule says, with an answer about the meeting itself only where there was one: nobody has given one by leaving a sentence in it. */
const asAsked = ({ atMeeting = undefined, ...now }: BylawsChanges, was: BylawsChanges): BylawsChanges => (was.atMeeting === undefined ? now : { ...now, atMeeting: atMeeting ?? was.atMeeting })

/** Changes `handbook`: the numbers kept with the bylaws are what the rule says, where they can be read from it. */
export const bylawsAsRule = (handbook: Handbook): void => {
  if (held(handbook)) return
  const said = changesSaidBy(saidIn(handbook))
  if (said) handbook.bylaws.changes = asAsked(said, handbook.bylaws.changes)
}

/** Changes `handbook`: the one of the two that was not changed since `before` says what the other does now. */
export const keepInStep = (handbook: Handbook, before: Step): void => {
  const said = saidIn(handbook)
  if (!said || held(handbook)) return
  const { changes } = handbook.bylaws
  const [numbersChanged, ruleChanged] = [canonical(before.changes) !== canonical(changes), canonical(before.said ?? null) !== canonical(said)]
  if (numbersChanged && !ruleChanged) {
    // Only one that said the same as the numbers did, and asks nothing of its own beside them.
    const was = changesSaidBy(said)
    if (said.kind !== 'permission' || !was || !sameChanges(was, before.changes) || said.requirements.some(({ id }) => !NUMBERED.has(id))) return
    handbook.policies[AMENDING] = rewritten(handbook, said, before.changes)
  } else if (ruleChanged && !numbersChanged) {
    const now = changesSaidBy(said)
    if (now && !sameChanges(now, changes)) handbook.bylaws.changes = asAsked(now, changes)
  }
}
