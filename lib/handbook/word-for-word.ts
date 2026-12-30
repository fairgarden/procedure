import { canChangeAtMeeting } from './amending.ts'
import { touchedBy, type Touched } from './changes.ts'
import { decidedBy, heldTo, type Matter } from './deciding.ts'
import { policiesHeld, type Handbook, type Id } from './model.ts'
import { homesOf } from './placement.ts'

/**
 * What everybody who votes has to have in front of them word for word before a
 * meeting: the bylaws, always; and whatever the members adopt, where their own
 * rules for deciding would not have it pass without that, however many are for
 * it. It is voted on as it was sent, so a meeting that agrees in other words
 * has agreed on something to send out.
 */

/** More than there are in any organization, and every one of them for it. */
const EVERYBODY = { inFavor: 1_000_000, against: 0, abstained: 0, entitled: 1_000_000 }

/** Whether the rules for deciding keep something from passing for no other reason than that nobody was told of it: `again` where it goes back on what was decided. */
const takesNotice = (handbook: Pick<Handbook, 'organization' | 'policies'>, again: boolean): boolean =>
  !decidedBy(handbook, EVERYBODY, { again, told: false }).passed && decidedBy(handbook, EVERYBODY, { again, told: true }).passed

export interface WordForWord {
  /** Whether its exact words have to be out before the meeting. */
  wordForWord: boolean
  /** Where they do: whether they can still be changed there, as long as that goes no further than what was sent. */
  within?: boolean
}

const asSaid = (handbook: Handbook, bylaws: boolean, notice: boolean): WordForWord =>
  // Only the bylaws say so of themselves. What nobody has said is voted on as it was sent.
  bylaws ? { wordForWord: true, within: canChangeAtMeeting(handbook) } : notice ? { wordForWord: true, within: false } : { wordForWord: false }

/** Of a change to the documents in force, by what it touches in them. */
export const wordForWordIn = (inForce: Handbook, { bylaws, members }: Pick<Touched, 'bylaws' | 'members'>): WordForWord =>
  asSaid(inForce, bylaws, members !== undefined && takesNotice(inForce, members === 'change'))

/** The same of two sets of documents, with whether the bylaws are among what it changes. */
export const wordsAskedOf = (before: Handbook, after: Handbook): WordForWord & { bylaws: boolean } => {
  const touched = touchedBy(before, after)
  return { bylaws: touched.bylaws, ...wordForWordIn(before, touched) }
}

export const isWordForWord = (before: Handbook, after: Handbook): boolean => wordsAskedOf(before, after).wordForWord

/** The same of anything there is that a value alone would change, by the policy it is in; and what a vote on that is held to. */
export const askedOfAValueIn = (handbook: Handbook): ((policy: Id) => WordForWord & { bylaws: boolean; heldTo: Matter[] }) => {
  const homes = homesOf(handbook)
  // A value they have already is one that they adopted.
  const theirs = new Set(handbook.pnp.chapters.flatMap((chapter) => (chapter.adoptedBy === 'membership' ? policiesHeld(chapter) : [])))
  const notice = takesNotice(handbook, true)
  return (policy) => {
    const [bylaws, asked] = [homes.get(policy)?.place === 'bylaws', theirs.has(policy)]
    return { bylaws, heldTo: heldTo(handbook, { bylaws, asked, again: asked }), ...asSaid(handbook, bylaws, asked && notice) }
  }
}
