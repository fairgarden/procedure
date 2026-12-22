import { BylawsChanges, type Condition, type Policy, type Test } from './model.ts'

/**
 * What it takes to change the bylaws is kept twice: as numbers with the bylaws
 * (`bylaws.changes`), which are what this service holds a change to; and in
 * the bylaws' own words, as the policy `changing-the-bylaws`, which is what
 * the members read and programs ask. This reads the numbers that policy holds,
 * where it is written the way the template writes it, so the two can be kept
 * saying the same (`in-step.ts`), and a draft where they do not is refused
 * (`structure.ts`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** The policy that says it in words. */
export const AMENDING = 'changing-the-bylaws'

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

/** What the numbers of a rule for changing the bylaws are, whether or not they are ones that can be kept with them. */
export type Numbers = { noticeDays: number; votes: Share & { atLeast: boolean; of?: 'present' }; quorum?: Share; withoutNotice?: Share; consent?: string }

/** How the policy says that another organization agreed, with its name: written, and read back, here. */
export const agreedBy = (name: string): string => `${name} has agreed to it in writing`
const AGREED = /^(.+) has agreed to it in writing$/

/**
 * The numbers a policy holds for changing the bylaws, whatever they are:
 * undefined only where it is not written in a way they can be read from.
 * Other requirements beside them are the group's own.
 */
export const numbersIn = (policy: Policy | undefined): Numbers | undefined => {
  if (policy?.kind !== 'permission') return undefined
  const requirement = (id: string) => policy.requirements.find((each) => each.id === id)
  const [votes, notice, quorum, agreed] = [requirement('votes'), requirement('notice'), requirement('quorum'), requirement('consent')]

  const ofCast = shareIn(only(votes?.condition), 'votes-for', 'votes-cast', ['at-least', 'more-than'])
  const cast = ofCast ?? shareIn(only(votes?.condition), 'votes-for', 'members-taking-part', ['at-least', 'more-than'])
  if (!cast) return undefined
  let noticeDays = 0
  let withoutNotice: Share | undefined
  if (notice) {
    const test = only(notice.condition)
    if (!test || test.fact !== 'change-notice' || !('compare' in test) || test.compare !== 'at-least' || !('number' in test.to)) return undefined
    noticeDays = test.to.number
    if (notice.unless) {
      const most = shareIn(only(notice.unless), 'votes-for', 'voting-members', ['more-than'])
      if (!most) return undefined
      withoutNotice = { numerator: most.numerator, denominator: most.denominator }
    }
  }
  let taking: Share | undefined
  if (quorum) {
    const part = shareIn(only(quorum.condition), 'members-taking-part', 'voting-members', ['at-least'])
    if (!part) return undefined
    taking = { numerator: part.numerator, denominator: part.denominator }
  }
  let consent: string | undefined
  if (agreed) {
    const test = only(agreed.condition)
    const fact = test && 'is' in test && test.is === true ? policy.facts.find(({ id }) => id === test.fact) : undefined
    consent = fact && AGREED.exec(fact.label)?.[1]
    if (!consent) return undefined
  }
  return {
    noticeDays,
    votes: { numerator: cast.numerator, denominator: cast.denominator, atLeast: cast.compare === 'at-least', ...(ofCast ? {} : { of: 'present' as const }) },
    ...(taking ? { quorum: taking } : {}),
    ...(withoutNotice ? { withoutNotice } : {}),
    ...(consent ? { consent } : {}),
  }
}

/** The same, where they are numbers the bylaws can keep: whole days, up to a year, and shares of whole numbers. */
export const changesSaidBy = (policy: Policy | undefined): BylawsChanges | undefined => {
  const said = BylawsChanges.safeParse(numbersIn(policy))
  return said.success ? said.data : undefined
}

/** Two thirds is two thirds, however it is written. */
const sameShare = (a: Share | undefined, b: Share | undefined) =>
  a === undefined || b === undefined ? a === b : a.numerator * b.denominator === b.numerator * a.denominator

/** Whether two say the same. Doing without notice is nothing where no notice is asked. */
export const sameChanges = (a: BylawsChanges, b: BylawsChanges): boolean =>
  a.noticeDays === b.noticeDays &&
  a.votes.atLeast === b.votes.atLeast &&
  a.votes.of === b.votes.of &&
  sameShare(a.votes, b.votes) &&
  sameShare(a.quorum, b.quorum) &&
  a.consent === b.consent &&
  (a.noticeDays === 0 || sameShare(a.withoutNotice, b.withoutNotice))
