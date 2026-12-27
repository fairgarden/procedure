import { boardName, executiveName, hasBoard, hasExecutive } from './bodies.ts'
import { votersOf } from './calling.ts'
import { capitalize } from './english.ts'
import type { Handbook } from './model.ts'

/**
 * Whoever the documents have already to do something: each position, each
 * committee and each body, as they go in the middle of a sentence: "the vice
 * president", "the Membership Committee". A form that asks who does something
 * offers them, so that the same one is said the same way everywhere, and a
 * slip of the pen does not make a second treasurer.
 */
export interface Who {
  positions: string[]
  /** The members, whatever they are called, and each body there is. */
  groups: string[]
  /** Which of those is everybody who belongs. */
  everybody?: string
  committees: string[]
  /** Anybody else that something of the group's already names: "Whoever is at the shed". */
  others?: string[]
}

type Named = Pick<Handbook, 'organization' | 'positions' | 'committees'>

const the = (name: string) => `the ${name.replace(/^the\s+/i, '')}`

/** "Vice President" is the vice president; and "Head of the Membership Committee" is the head of the Membership Committee, which is a name. */
const asSaid = (title: string, names: readonly string[]): string => {
  const [name] = names.filter((each) => title.includes(each)).sort((one, other) => other.length - one.length)
  if (name) return title.split(name).map((words) => asSaid(words, [])).join(name)
  // A word in capitals, as "IT", is a name; and so is one with a capital inside it.
  return title.replace(/(?<![\p{L}\p{N}])\p{Lu}(?=\p{Ll}*(?![\p{L}\p{N}]))/gu, (first, at: number) => (/^\p{Lu}(?![\p{L}\p{N}])/u.test(title.slice(at)) && title.length > 1 ? first : first.toLowerCase()))
}

export const whoThereIs = ({ organization, positions, committees }: Named): Who => {
  const bodies = [...(hasBoard(organization) ? [boardName(organization)] : []), ...(hasExecutive(organization) ? [executiveName(organization)] : [])]
  const names = [...Object.values(committees).map(({ name }) => name), ...bodies]
  const everybody = `the ${votersOf(organization).many}`
  return {
    everybody,
    positions: [...new Set(Object.values(positions).flatMap(({ title }) => (title ? [the(asSaid(title, names))] : [])))],
    groups: [...new Set([everybody, ...bodies.map(the), 'the officers'])],
    committees: [...new Set(Object.values(committees).flatMap(({ name }) => (name ? [the(name)] : [])))],
  }
}

/** Without everybody who belongs, where it is not for all of them to do. */
export const onlySome = (who: Who): Who => ({ ...who, groups: who.groups.filter((each) => each !== who.everybody) })

/** The same for a step of a procedure, which starts with who does it; with whatever parts the steps there are have somebody play. */
export const whoActs = (handbook: Named & Pick<Handbook, 'procedures'>): Who => {
  const { positions, groups, committees } = whoThereIs(handbook)
  const there = { positions: positions.map(capitalize), groups: groups.map(capitalize), committees: committees.map(capitalize) }
  const known = new Set(Object.values(there).flat().map((who) => who.toLowerCase()))
  const actors = Object.values(handbook.procedures).flatMap(({ steps }) => steps.map(({ actor }) => actor))
  return { ...there, others: [...new Set(actors)].filter((actor) => actor && !known.has(actor.toLowerCase())) }
}

/** Those that `typed` could be the start of, or a word in: all of them where nothing was. */
export const seek = (who: Who, typed: string): Who => {
  const words = typed.toLowerCase().replace(/^\s*the\s+/, '').split(/\s+/).filter(Boolean)
  const found = (some: readonly string[] = []) => some.filter((each) => words.every((word) => each.toLowerCase().includes(word)))
  return { positions: found(who.positions), groups: found(who.groups), committees: found(who.committees), others: found(who.others) }
}
