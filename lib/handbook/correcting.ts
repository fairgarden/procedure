import { answeredTogether, mergeAnswered } from './answered-together.ts'
import type { Vote } from './approval.ts'
import type { Deciding } from './bodies.ts'
import { changesBetween } from './changes.ts'
import { differencesIn, type Difference } from './differences.ts'
import { canonical, fileIn, filesOf, handbookOf, isBeside } from './files.ts'
import { mergeHandbooks, settledTogether, type Side } from './merge.ts'
import type { Handbook } from './model.ts'
import { saysIn } from './still-says.ts'
import { titleOfFile } from './text.ts'

/**
 * What a meeting decided, held to what a draft has of it by now; and the same
 * put right with its minutes: what a later meeting says it decided, which is
 * not what was put into force. That rests on the vote on the minutes, so it is
 * held to three things. It took as much as the change itself did; it is all of
 * what they said, word for word, and nothing else; and it goes no further than
 * what the change did. Anything more is a decision of its own.
 */

/** One set of documents, and the same with something changed. */
export interface Changed {
  before: Handbook
  after: Handbook
}

export interface Correcting {
  /** Whose meeting put it right. */
  body: Deciding
  heldOn: string
  vote: Vote
  /** Whether the chair announced that it carried. */
  adopted: boolean
  /** What the change took of whoever decided it, by the documents as they were then: `again` where it went back on what they had decided before, and `told` where they knew what was coming. */
  took: { documents: Handbook; again: boolean; told: boolean }
  /** The change is in force, so that whoever approved it is not asked again for what they did not do. */
  standing: boolean
  /** Whether the draft says what was approved: all of it, and where that is in force already, nothing else. */
  same: boolean
  /** What it changes besides what the decision did, by name. */
  beyond: string[]
}

const isOrder = ({ was, is }: Difference): boolean => [was, is].every((side) => Array.isArray(side) && side.every((one) => typeof one === 'string'))

/** Whether one is of what the other changed: that, or something in it. What was only put in another order is no more than its order. */
const isOf = (other: Difference, { at }: Difference): boolean => at === other.at || (!isOrder(other) && at.startsWith(`${other.at}/`))

/**
 * What a correction changes that none of these did, by name: nothing, for one
 * that only puts them right. What a rule's examples come to goes with the rule.
 */
export const beyond = (changes: readonly Changed[], { before, after }: Changed): string[] => {
  const done = changes.map((change) => ({ ...change, kinds: new Map(changesBetween(change.before, change.after).map(({ path, change: kind }) => [path, kind])) }))
  return changesBetween(before, after).flatMap(({ path }) => {
    if (isBeside(path)) return []
    const theirs = done.filter(({ kinds }) => kinds.has(path))
    // One that it wrote, or took out, is all of it.
    if (theirs.some(({ kinds }) => kinds.get(path) !== 'changed')) return []
    const changed = theirs.flatMap((change) => differencesIn(change.before, change.after, path))
    const within = (difference: Difference) => (changed.length > 0 && path.startsWith('policies/') && /^\/examples(?:\/|$)/.test(difference.at)) || changed.some((other) => isOf(other, difference))
    return differencesIn(before, after, path).every(within) ? [] : [titleOfFile(path, [after, before])]
  })
}

/** Whether both change one thing, or something in it, whatever each makes of that. */
export const isOnTheSame = (one: Changed, other: Changed): boolean => {
  const theirs = new Set(changesBetween(other.before, other.after).map(({ path }) => path))
  return changesBetween(one.before, one.after).some(({ path }) => {
    if (isBeside(path) || !theirs.has(path)) return false
    const [mine, others] = [one, other].map(({ before, after }) => differencesIn(before, after, path))
    return mine.some((difference) => others.some((another) => isOf(another, difference) || isOf(difference, another)))
  })
}

/** What stands at a place in the documents, as a conflict names it: by the id of whatever is in a list. */
const valueAt = (handbook: Handbook, at: string): unknown => {
  const [, path, inside] = /^(.+?\.json)(?:\/(.*))?$/.exec(at)!
  return (inside?.split('/') ?? []).reduce<unknown>((within, key) => {
    if (Array.isArray(within)) return within.find((one: unknown) => typeof one === 'object' && one !== null && 'id' in one && one.id === key)
    return typeof within === 'object' && within !== null && Object.hasOwn(within, key) ? (within as Record<string, unknown>)[key] : undefined
  }, fileIn(handbook, path))
}

const isLike = (one: unknown, other: unknown): boolean => canonical(one ?? null) === canonical(other ?? null)
const isLikeIn = (path: string, one: Handbook, other: Handbook): boolean => isLike(fileIn(one, path), fileIn(other, path))

/** One policy or one procedure, which is as it was decided or is not. Any other file has the affairs of many in it. */
const isOne = (path: string): boolean => /^(?:policies|procedures)\//.test(path)

/**
 * What was decided, on top of what is in force: all of it; and as far as
 * somebody has not chosen to keep what is in force, where something else came
 * to the same words since. A rule is taken whole from one of the two, or it is
 * neither.
 */
const ontop = (decided: Changed, { before, after }: Changed): { all: Handbook; chosen: Handbook; isChosen: boolean } => {
  const { handbook: all, conflicts } = mergeAnswered(decided.before, decided.after, before)
  const kept = settledTogether(conflicts).flatMap((choice) => (choice.conflicts.every(({ at, theirs }) => isLike(valueAt(after, at), theirs)) ? choice.conflicts : []))
  if (kept.length === 0) return { all, chosen: all, isChosen: false }
  const sides = Object.fromEntries(kept.map(({ at }): [string, Side] => [at, 'theirs']))
  return { all, chosen: mergeAnswered(decided.before, decided.after, before, sides).handbook, isChosen: true }
}

/** How what was decided stands in a draft, or in the version that it became. */
export interface Held {
  /** It is what was decided: all of it, and nothing else where it was to be `alone`, but for what somebody chose to keep as it is in force. */
  is: boolean
  /** Something else is changed as well, which is for whoever approves that. */
  besides: boolean
  /** The files that say what was decided. */
  as: string[]
  /** The files that say something else than was decided. */
  otherwise: string[]
  /** The documents, had those been as they were decided. Not there where nobody kept what that was. */
  decided?: Handbook
  /** The day it takes effect, where that is another than was decided. Null is as soon as it is adopted. */
  day?: { decided: string | null; says: string | null }
}

/**
 * Hold a change to what was decided. `alone` is for one that is all there may
 * be: what minutes put right of what is in force already. Otherwise somebody
 * can have changed more with it, as where it goes against another policy: that
 * takes whatever it takes, and is no part of what was decided.
 */
export const heldTo = (decided: Changed, change: Changed, { alone }: { alone: boolean }): Held => {
  const { before, after } = change
  const { all, chosen, isChosen } = ontop(decided, change)
  const paths = changesBetween(before, all).map(({ path }) => path)
  const more = changesBetween(after, all).length > 0
  // A file that many things are in has what was decided, where that brought into it changes nothing.
  const into = more ? mergeHandbooks(before, all, after) : undefined
  const has = (path: string): boolean => !into || (isOne(path) ? isLikeIn(path, after, all) : isLikeIn(path, into.handbook, after) && !into.conflicts.some(({ at }) => at === path || at.startsWith(`${path}/`)))
  // What came into force another way is no change of the draft's any more, and is lacking all the same where it takes that back.
  const [toDo, isIn] = [new Set(paths), (path: string, documents: Handbook) => saysIn(path, decided, documents)]
  const undone = more ? changesBetween(decided.before, decided.after).flatMap(({ path }) => (!toDo.has(path) && isIn(path, before) && !isIn(path, after) ? [path] : [])) : []
  const lacking = [...paths.filter((path) => !has(path)), ...undone]
  const beyondThat = alone ? changesBetween(after, chosen).map(({ path }) => path) : lacking
  const is = beyondThat.length === 0
  // What was chosen is not what was decided either, and is said to be otherwise all the same.
  const otherwise = is && isChosen ? lacking : beyondThat
  const should = is ? all : alone ? chosen : all
  const files = filesOf(after)
  for (const path of otherwise) {
    const said = fileIn(should, path)
    if (said === undefined) delete files[path]
    else files[path] = said
  }
  return { is, besides: is && !alone && more, as: paths.filter(has), otherwise, decided: otherwise.length === 0 ? after : handbookOf(files) }
}

/** A draft with what was decided put back into it, and whatever else is in it as it is; or `alone`, with nothing else. */
export const withDecided = (decided: Changed, change: Changed, { alone }: { alone: boolean }): Handbook => {
  const { all, chosen } = ontop(decided, change)
  if (alone) return chosen
  // Where both changed the same thing, it is as it was decided; and a rule is that as a whole.
  const files = filesOf(mergeHandbooks(change.before, all, change.after).handbook)
  for (const { path } of changesBetween(change.before, all)) {
    if (!isOne(path)) continue
    const said = fileIn(all, path)
    if (said === undefined) delete files[path]
    else files[path] = said
  }
  // And written from the answers that wrote that, where somebody had answered otherwise since.
  return answeredTogether(handbookOf(files), { base: change.before, mine: all, theirs: change.after })
}
