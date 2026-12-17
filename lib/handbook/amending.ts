import { BylawsChanges, type Condition, type Policy, type Test } from './model.ts'

/**
 * What it takes to change the bylaws is kept twice: as numbers with the bylaws
 * (`bylaws.changes`), which are what this service holds a change to; and in
 * the bylaws' own words, as the policy `changing_the_bylaws`, which is what
 * the members read and programs ask. This reads the numbers that policy holds,
 * where it is written the way the template writes it, so the two can be kept
 * saying the same (`in-step.ts`), and a draft where they do not is refused
 * (`structure.ts`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** The policy that says it in words. */
export const AMENDING = 'changing_the_bylaws'

type Share = { numerator: number; denominator: number }

/** A condition of one test alone, all of it asked. */
const only = (condition: Condition | undefined): Test | undefined =>
  condition?.match === 'all' && condition.tests.length === 1 ? condition.tests[0] : undefined

/** A share of `of` that `fact` is held against, with one of `compares`. */
const shareIn = (test: Test | undefined, fact: string, of: string, compares: readonly string[]): (Share & { compare: string }) | undefined => {
  if (!test || test.fact !== fact || !('compare' in test) || !('share' in test.to) || test.to.share.of !== of || !compares.includes(test.compare)) return undefined
  const { numerator, denominator } = test.to.share
  return { numerator, denominator, compare: test.compare }
}

/**
 * The numbers a policy holds for changing the bylaws; undefined where it is
 * not written in a way they can be read from, or they are none that could be
 * kept with the bylaws. Other requirements beside them are the group's own.
 */
export const changesSaidBy = (policy: Policy | undefined): BylawsChanges | undefined => {
  if (policy?.kind !== 'permission') return undefined
  const requirement = (id: string) => policy.requirements.find((each) => each.id === id)
  const [votes, notice, quorum] = [requirement('votes'), requirement('notice'), requirement('quorum')]

  const cast = shareIn(only(votes?.condition), 'votes_for', 'votes_cast', ['at_least', 'more_than'])
  if (!cast) return undefined
  let noticeDays = 0
  let withoutNotice: Share | undefined
  if (notice) {
    const test = only(notice.condition)
    if (!test || test.fact !== 'change_notice' || !('compare' in test) || test.compare !== 'at_least' || !('number' in test.to)) return undefined
    noticeDays = test.to.number
    if (notice.unless) {
      const most = shareIn(only(notice.unless), 'votes_for', 'voting_members', ['more_than'])
      if (!most) return undefined
      withoutNotice = { numerator: most.numerator, denominator: most.denominator }
    }
  }
  let taking: Share | undefined
  if (quorum) {
    const part = shareIn(only(quorum.condition), 'members_taking_part', 'voting_members', ['at_least'])
    if (!part) return undefined
    taking = { numerator: part.numerator, denominator: part.denominator }
  }
  const said = BylawsChanges.safeParse({
    noticeDays,
    votes: { numerator: cast.numerator, denominator: cast.denominator, atLeast: cast.compare === 'at_least' },
    ...(taking ? { quorum: taking } : {}),
    ...(withoutNotice ? { withoutNotice } : {}),
  })
  return said.success ? said.data : undefined
}

/** Two thirds is two thirds, however it is written. */
const sameShare = (a: Share | undefined, b: Share | undefined) =>
  a === undefined || b === undefined ? a === b : a.numerator * b.denominator === b.numerator * a.denominator

/** Whether two say the same. Doing without notice is nothing where no notice is asked. */
export const sameChanges = (a: BylawsChanges, b: BylawsChanges): boolean =>
  a.noticeDays === b.noticeDays &&
  a.votes.atLeast === b.votes.atLeast &&
  sameShare(a.votes, b.votes) &&
  sameShare(a.quorum, b.quorum) &&
  (a.noticeDays === 0 || sameShare(a.withoutNotice, b.withoutNotice))
