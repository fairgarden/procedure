import { AMENDING, changesSaidBy } from './amending.ts'
import { carries, doesWithoutNotice, isQuorate } from './approval.ts'
import { AMENDING_THE_BYLAWS, areFirst } from './by-the-numbers.ts'
import { heldToRule } from './deciding.ts'
import type { Handbook, Id } from './model.ts'
import { ownStandards } from './standards.ts'

/**
 * Where the policy that says in words how the bylaws change would have a
 * change pass that the numbers would not. Both are asked of the same votes:
 * the best there is that is too few for the numbers, or that comes a day too
 * soon. So it is known of a policy however it is written, or whatever it is
 * called. Of the one that has the usual name and numbers that can be read,
 * that is an error in the documents, which the checks have already.
 *
 * A change is held to both, so a policy that asks for more needs no more said
 * of it: see `besideTheNumbers`.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Where a policy on changing the bylaws asks for less than the numbers do: of what, and what those ask, so that a group can note it for as long as they do. */
export interface AskingLess {
  policy: Id
  less: { line: 'notice' | 'votes' | 'quorum' | 'consent'; asked: string }[]
}

/** As many as a half, a third, a quarter, and a fifth of them all come out even. */
const SO_MANY = 120
/** More notice than anybody asks for. */
const A_LONG_TIME = 1000
/** Everything that whoever has the numbers can know of a vote: but for that, what a rule asks is for somebody to tell. */
const toldOf = (days: number, agreed: boolean) => ({ told: true, 'change-notice': days, 'voted-as-sent': true, 'other-organization-agreed': agreed })
/** What the numbers ask of, by the names a rule has for it: where one turns on some of this and nobody can say how, it may well ask as much. */
const OF_THE_COUNT: ReadonlySet<Id> = new Set(['change-notice', 'votes-for', 'votes-against', 'votes-cast', 'members-present', 'members-taking-part', 'voting-members', 'quorum-present', 'quorum-votes'])

export const askingLess = (handbook: Handbook): AskingLess | undefined => {
  const said = ownStandards(handbook).get(AMENDING_THE_BYLAWS)
  if (said?.kind !== 'permission' || areFirst(handbook) || (said.id === AMENDING && changesSaidBy(said))) return undefined
  const numbers = handbook.bylaws.changes
  const { noticeDays, votes, quorum, withoutNotice, consent } = numbers
  const of = (inFavor: number, against = 0, abstained = 0) => ({ inFavor, against, abstained, entitled: SO_MANY, heldOn: '' })
  type Vote = ReturnType<typeof of>
  const lets = (vote: Vote, days = A_LONG_TIME, agreed = true): boolean => {
    const { because, turnsOn } = heldToRule(handbook, said, vote, toldOf(days, agreed))
    // Nothing passes with as many against it, whatever a policy leaves out.
    return vote.inFavor > vote.against && because.length === 0 && !turnsOn.some((fact) => OF_THE_COUNT.has(fact) || !agreed)
  }
  const most = (isTooFew: (count: number) => boolean) => Array.from({ length: SO_MANY + 1 }, (_, few) => SO_MANY - few).find(isTooFew)

  const tooFewFor = [(count: number) => of(count, SO_MANY - count), (count: number) => of(count, 0, SO_MANY - count)].flatMap((voted) => {
    const count = most((some) => !carries(voted(some), votes) && !doesWithoutNotice(voted(some), numbers))
    return count === undefined ? [] : [voted(count)]
  })
  const tooFewThere = most((some) => !isQuorate(of(some), quorum))
  // As many for it as there can be without their doing without the notice.
  const waiting = withoutNotice ? most((some) => !doesWithoutNotice(of(some), numbers)) : SO_MANY
  const tooSoon = waiting === undefined ? [] : [of(waiting, SO_MANY - waiting), of(waiting, 0, SO_MANY - waiting), of(waiting)].filter((vote) => carries(vote, votes) && isQuorate(vote, quorum))

  const share = ({ numerator, denominator }: { numerator: number; denominator: number }) => `${numerator}/${denominator}`
  return {
    policy: said.id,
    less: [
      ...(noticeDays > 0 && tooSoon.some((vote) => lets(vote, noticeDays - 1)) ? [{ line: 'notice' as const, asked: `${noticeDays}` }] : []),
      ...(tooFewFor.some((vote) => lets(vote)) ? [{ line: 'votes' as const, asked: `${votes.atLeast ? 'at least' : 'more than'} ${share(votes)} of the votes ${votes.of ?? 'cast'}` }] : []),
      ...(quorum && tooFewThere !== undefined && lets(of(tooFewThere)) ? [{ line: 'quorum' as const, asked: share(quorum) }] : []),
      ...(consent && lets(of(SO_MANY), A_LONG_TIME, false) ? [{ line: 'consent' as const, asked: consent }] : []),
    ],
  }
}

/**
 * What that policy asks that no number says, in its own sentences: two more
 * meetings, say, which can come to as much time as the numbers ask. Nobody but
 * the group can tell.
 */
export const asksBeside = (handbook: Handbook, policy: Id): string[] => {
  const said = Object.hasOwn(handbook.policies, policy) ? handbook.policies[policy] : undefined
  return said?.kind === 'permission' ? heldToRule(handbook, said, { inFavor: SO_MANY, against: 0, abstained: 0, entitled: SO_MANY }, toldOf(A_LONG_TIME, true)).unsaid : []
}
