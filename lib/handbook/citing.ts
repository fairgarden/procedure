import { policyText } from './english.ts'
import type { Handbook, Id } from './model.ts'
import { unmarked } from './passages.ts'
import { wordsAt, type Home } from './placement.ts'

/** As much as a card beside a link has room for. */
const ROOM = 200

/** The first sentence or two of some words, on one line: whole, unless the first alone is too long. */
export const gist = (text: string, room = ROOM): string => {
  const line = unmarked(text.trim()).words.replace(/\s+/g, ' ').trim()
  const [first = '', second = ''] = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(line)].map(({ segment }) => segment)
  if (first.length > room) return `${first.slice(0, room).replace(/\W*\s\S*$/, '')}…`
  return (first.length + second.length > room ? first : first + second).trim()
}

/**
 * What a rule or a procedure says, in short, for whoever is pointed to it from
 * somewhere else: its own words as they were adopted, or what they come to
 * where it was written as a rule. `read`, it is how a rule is read all the
 * same: for a link from those very words, which are already in front of whoever
 * follows it.
 */
export const gistOf = (handbook: Handbook, kind: 'policies' | 'procedures', id: Id, home?: Home, read = false): string => {
  if (kind === 'procedures') {
    const { purpose, trigger, steps } = handbook.procedures[id]
    return gist(purpose || trigger || steps.map(({ actor, action }) => `${actor} ${action}.`).join(' '))
  }
  const adopted = read ? undefined : wordsAt(handbook, home)?.text
  return gist(adopted ?? policyText(handbook.policies[id], { currency: handbook.organization.currency }))
}
