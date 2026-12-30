import { changesSaidBy, isNumbered, sameChanges } from './amending.ts'
import { inTheirWords } from './bodies.ts'
import { changingTheBylaws } from './library/bylaws.ts'
import { FIRST_ADOPTION, type BylawsChanges, type Handbook, type Id, type PermissionPolicy } from './model.ts'
import { ownStandards, standardsIn } from './standards.ts'

/**
 * What it takes to change the bylaws, where no policy of the documents says it
 * for a program: from the numbers that are kept with them, which this service
 * holds a change to. A group can have said it in words only, or never have
 * been asked. So whoever holds the meeting is told the same as is checked here.
 *
 * It is put together each time, and nobody writes it. In a folder of the
 * documents it is beside the numbers, in `changes.rego`, and never read back.
 *
 * Until there are bylaws, nobody has decided it, so nobody is told it: what
 * the first take is no rule of the group's. `policies/enough-votes.rego` has
 * it for whoever asks of a vote.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export const AMENDING_THE_BYLAWS = 'procedure.fairgarden.org/policies/amending-the-bylaws'
export const BY_THE_NUMBERS: Id = 'changing-the-bylaws-by-the-numbers'

/** Whether a policy says it, or says that it does, and a check has something to say of that. */
const isSaid = (handbook: Handbook): boolean => standardsIn(handbook).has(AMENDING_THE_BYLAWS) || Object.values(handbook.policies).some(({ standard }) => standard === AMENDING_THE_BYLAWS)

/** Whether the next bylaws are the first: there are none to change, and no policy says what that takes, which the group would have decided then. */
export const areFirst = (handbook: Handbook): boolean => handbook.bylaws.articles.length === 0 && !isSaid(handbook)

/**
 * What a change to the bylaws is held to by these documents, once they are in
 * force. The first are adopted as a new group's are, and the numbers are for
 * what comes after that.
 */
export const heldToByBylaws = (handbook: Handbook): Readonly<BylawsChanges> => (areFirst(handbook) ? FIRST_ADOPTION : handbook.bylaws.changes)

/**
 * What the documents ask of a change to the bylaws in words, beside the
 * numbers: a change is held to both. The policy is found by what it answers,
 * whatever it is called. What it says as the numbers do is told by them, so it
 * is left out here. Nothing, where that is all there is to it.
 *
 * A policy can ask more than the numbers can say, or something else: a quorum,
 * two meetings, a share of everybody who was there. Where it asks for less, it
 * is the numbers that hold a change, and the checks say that the two differ.
 */
export const besideTheNumbers = (handbook: Handbook): PermissionPolicy | undefined => {
  const said = ownStandards(handbook).get(AMENDING_THE_BYLAWS)
  if (said?.kind !== 'permission') return undefined
  const numbers = changesSaidBy(said)
  if (!numbers || !sameChanges(numbers, handbook.bylaws.changes)) return said
  const requirements = said.requirements.filter((requirement) => !isNumbered(requirement))
  return requirements.length > 0 ? { ...said, requirements } : undefined
}

/** How many days everybody has the words of a change before a vote on it counts: the most that the numbers ask, or the documents’ own words. */
export const noticeAsked = (handbook: Handbook): number => {
  const asked = (besideTheNumbers(handbook)?.requirements ?? []).flatMap(({ condition: { match, tests } }) =>
    match === 'any' ? [] : tests.flatMap((test) => (test.fact === 'change-notice' && 'compare' in test && 'number' in test.to ? { 'at-least': [test.to.number], 'more-than': [test.to.number + 1] }[test.compare as string] ?? [] : []))
  )
  return Math.max(heldToByBylaws(handbook).noticeDays, ...asked)
}

/** The same as a policy, where none says it and there are bylaws to change. */
export const byTheNumbers = (handbook: Handbook): PermissionPolicy | undefined =>
  isSaid(handbook) || areFirst(handbook) ? undefined : { ...inTheirWords(handbook, changingTheBylaws(handbook.bylaws.changes)), id: BY_THE_NUMBERS, standard: AMENDING_THE_BYLAWS, examples: [] }
