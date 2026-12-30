import { capitalize, shareName } from './english.ts'
import { BylawsChanges, type Condition, type Handbook, type Policy, type Requirement, type Test } from './model.ts'
import { homesOf, wordsAt } from './placement.ts'

/**
 * What it takes to change the bylaws is kept twice: as numbers with the bylaws
 * (`bylaws.changes`); and in the bylaws' own words, as the policy
 * `changing-the-bylaws`, which is what the members read and programs ask. This
 * service holds a change to both. This reads the numbers that policy holds,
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

/** What the numbers are read from, by the ids the template writes. */
const NUMBERED: ReadonlySet<string> = new Set(['notice', 'votes', 'quorum', 'consent', 'as-sent'])

type AtMeeting = NonNullable<BylawsChanges['atMeeting']>

/** The fact that a change was voted on in the words it was sent out in. */
export const AS_SENT = 'voted-as-sent'
/** That it was, and nothing else. */
const saysAsSent = (condition: Condition | undefined): boolean => {
  const test = only(condition)
  return test?.fact === AS_SENT && 'is' in test && test.is === true
}

/** Whether the numbers say what this asks. Anything else in the rule is the group's own, beside them, and so is what somebody added to the one that a change is voted on as it was sent: no number has that. */
export const isNumbered = ({ id, condition }: Requirement): boolean => NUMBERED.has(id) && (id !== 'as-sent' || saysAsSent(condition))

/** How the bylaws say that a change can still be changed at the meeting: the template's words for it, or those the books on order have. */
export const WITHIN = 'At the meeting it can be changed, as long as that goes no further than what was sent out.'
/** That it goes no further than what was sent: a limit to what can be done, and no word against doing it. */
const NO_FURTHER = /\bno further than what (?:was|has been|they were) (?:sent|announced|proposed|told)\b/gi
const IN_SCOPE = /\bwithin the scope of (?:the |its |that )?notice\b/i
/** That something can be done. */
const CAN = /\b(?:can|could|may|might|allowed|permitted|possible|free to|in order)\b/i
/** That something can't. */
const NOT = /\b(?:no|not|none|nothing|nobody|never|neither|nor|without|cannot|unless|except|forbidden|prohibited|barred|refused|rejected|out of order)\b|n[’']t\b/i
/** Read as a yes only where a sentence is one: whatever else it could mean, a change is voted on as it was sent. */
const isYes = (sentence: string): boolean => {
  const rest = sentence.replace(NO_FURTHER, '')
  return (rest !== sentence || IN_SCOPE.test(sentence)) && CAN.test(rest) && !NOT.test(rest)
}
const saysWithin = (words: string | undefined): boolean => (words ?? '').split(/(?<=[.!?])\s+|\n+/).some(isYes)

/** What the numbers of a rule for changing the bylaws are, whether or not they are ones that can be kept with them. */
export type Numbers = { noticeDays: number; votes: Share & { atLeast: boolean; of?: 'present' }; quorum?: Share; withoutNotice?: Share; consent?: string; atMeeting?: AtMeeting }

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
  const [votes, notice, quorum, agreed, sent] = ['votes', 'notice', 'quorum', 'consent', 'as-sent'].map(requirement)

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
  const atMeeting = saysAsSent(sent?.condition) ? 'as-sent' : saysWithin(policy.notes) ? 'within' : undefined
  return {
    noticeDays,
    votes: { numerator: cast.numerator, denominator: cast.denominator, atLeast: cast.compare === 'at-least', ...(ofCast ? {} : { of: 'present' as const }) },
    ...(taking ? { quorum: taking } : {}),
    ...(withoutNotice ? { withoutNotice } : {}),
    ...(consent ? { consent } : {}),
    ...(atMeeting ? { atMeeting } : {}),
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

/** The same, printed with the rest of how the bylaws change. */
export const AT_MEETING_SAID: Record<AtMeeting, string> = {
  'as-sent': 'It is voted on word for word as it was sent out.',
  within: 'At the meeting its words can still be changed, as long as that goes no further than what was sent out.',
}

/** What it takes to change the bylaws, in the words the app prints it in. */
export const changesInWords = ({ noticeDays, votes, quorum, withoutNotice, consent, atMeeting }: BylawsChanges): string => {
  const majority = !votes.atLeast && votes.numerator * 2 === votes.denominator && votes.of !== 'present'
  const share = shareName(votes.numerator, votes.denominator)
  return [
    noticeDays === 0 ? 'A change may be voted on as soon as it is proposed.' : `A change is in front of the members for ${noticeDays} ${noticeDays === 1 ? 'day' : 'days'} before they vote.`,
    majority ? 'It is adopted when more votes are for it than against.' : `It is adopted when ${votes.atLeast ? 'at least' : 'more than'} ${share} of ${votes.of === 'present' ? 'the members present, abstaining or not,' : 'the votes cast'} are for it.`,
    quorum && `The vote counts when at least ${shareName(quorum.numerator, quorum.denominator)} of those entitled to vote take part.`,
    withoutNotice && noticeDays > 0 && `Without that notice, it is adopted when more than ${shareName(withoutNotice.numerator, withoutNotice.denominator)} of all those entitled to vote are for it.`,
    consent && `${capitalize(consent)} has to agree to it as well, in writing.`,
    atMeeting && AT_MEETING_SAID[atMeeting],
    'Someone who abstains takes part, and is neither for nor against.',
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * What the documents say of changing the words of a change at the meeting:
 * what was answered, or else what the bylaws say in words, whoever wrote those.
 * Nothing, where neither does.
 */
export const saidAtMeeting = (handbook: Handbook): AtMeeting | undefined => {
  const { atMeeting } = handbook.bylaws.changes
  if (atMeeting) return atMeeting
  const policy = Object.hasOwn(handbook.policies, AMENDING) ? handbook.policies[AMENDING] : undefined
  const said = numbersIn(policy)?.atMeeting
  if (said) return said
  const where = handbook.bylaws.changes.setIn?.split('/')
  const set = where && handbook.bylaws.articles.find(({ id }) => id === where[1])?.sections.find(({ id }) => id === where[2])
  return [policy?.notes, wordsAt(handbook, homesOf(handbook).get(AMENDING))?.text, set?.text].some(saysWithin) ? 'within' : undefined
}

/** Whether they can be, as long as that goes no further than what was sent. Where nobody has said, a change is voted on as it was sent. */
export const canChangeAtMeeting = (handbook: Handbook): boolean => saidAtMeeting(handbook) === 'within'

/** Whether two say the same. Doing without notice is nothing where no notice is asked, and one that says nothing of the meeting itself says nothing else than the other. */
export const sameChanges = (a: BylawsChanges, b: BylawsChanges): boolean =>
  a.noticeDays === b.noticeDays &&
  a.votes.atLeast === b.votes.atLeast &&
  a.votes.of === b.votes.of &&
  sameShare(a.votes, b.votes) &&
  sameShare(a.quorum, b.quorum) &&
  a.consent === b.consent &&
  (a.atMeeting === undefined || b.atMeeting === undefined || a.atMeeting === b.atMeeting) &&
  (a.noticeDays === 0 || sameShare(a.withoutNotice, b.withoutNotice))
