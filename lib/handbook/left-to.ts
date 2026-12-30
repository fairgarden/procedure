import { authorityIn } from './authority.ts'
import { calling, MEMBERS, votersOf } from './calling.ts'
import type { Authority, ChoicePolicy, Handbook, Id } from './model.ts'
import { holderOf } from './inherit.ts'
import { CORRECTIONS, LIST_READERS, LOCKS, PLACE_BOOKERS } from './known-answers.ts'
import { standardsIn } from './standards.ts'

/**
 * Whom the documents leave something to, in the words of an answer: "the
 * secretary or the Credentialing Committee". An app lets somebody do it by
 * what it says, so it is read as whoever is named, each of them, and nothing
 * is guessed: words that say more than who it is, as "the secretary, once two
 * officers agree", are nobody the apps can go by, and let nobody in.
 *
 * And the few answers that are nobody, as "every member", which the rules in
 * `policies/` know by their ids. An id stays as the words change, so it counts
 * for as long as the words are still those it stands for.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Named = Pick<Handbook, 'organization' | 'positions' | 'committees'>

interface LeftTo {
  /** The answers the rules know by their ids, with the words of each. */
  known: Readonly<Record<Id, readonly string[]>>
  /** Whether any other answer is somebody. */
  who: boolean
  /** Whether it can be nobody's but whoever it is about, however that is said: then not even an officer may. */
  theirs?: true
  /** Whether it can be for everybody who belongs. */
  everybody?: true
}

/** The standards whose answers say who may do something in an app, each of them where they name several. */
const LEFT_TO: ReadonlyMap<string, LeftTo> = new Map([
  ['membership.fairgarden.org/policies/list-readers', { known: LIST_READERS, who: true, everybody: true }],
  ['membership.fairgarden.org/policies/dues-keepers', { known: {}, who: true }],
  ['meetings.fairgarden.org/policies/agenda-keepers', { known: {}, who: true }],
  ['meetings.fairgarden.org/policies/place-bookers', { known: PLACE_BOOKERS, who: true }],
  ['accounts.fairgarden.org/policies/position-keepers', { known: {}, who: true }],
  ['accounts.fairgarden.org/policies/checkers', { known: {}, who: true }],
  ['accounts.fairgarden.org/policies/corrections', { known: CORRECTIONS, who: true, theirs: true }],
  ['accounts.fairgarden.org/policies/locks', { known: LOCKS, who: false }],
])

/**
 * Those that go by one role alone, as they always have: read as several,
 * documents that were adopted before would let somebody do what they could not.
 */
const LEFT_TO_ONE: ReadonlySet<string> = new Set(['membership.fairgarden.org/policies/applicants', 'procedure.fairgarden.org/policies/apps'])

const bare = (words: string) => words.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ')
const key = (words: string) => bare(words).replace(/^(?:the|an?|any|any one of the)\s+/i, '').toLowerCase()

/** Somebody on a committee, however that is said: "the members of the X Committee", "anybody on the X Committee". */
const ON_IT = /^(?:(?:the|all|all the|any|any of the|every|an?|one of the) )?(?:members?|anybody|anyone|somebody|someone|everybody|everyone|whoever is) (?:on|of|in) (?:the )?(.+)$/i
/** "The Garden Committee members". Only of what is called one: "the garden members" may be all of them. */
const ITS_MEMBERS = /^(?:the |our )?((?:.+ )?(?:committee|board|council|team|crew|group|task force)) members$/i
/** Everybody who belongs, and nothing after it that could make them fewer: whoever asks an app is a member in good standing. A word can be the same for one as for many: "every staff". */
const EVERYBODY = /^(?:the members|all (?:the )?members|every members?|everybody who belongs)(?: in good standing)?$/i
/** As people say it of their own, and of any one of the officers: "our secretary", "one of the officers". */
const plainly = (name: string) => name.replace(/^our (?=\S)/i, 'the ').replace(/^(?:any|one) of (?=the officers$)/i, '')

/** The role one name is. */
const roleOf = (handbook: Named, name: string, everybody: boolean): Authority | undefined => {
  const said = calling(votersOf(handbook.organization), MEMBERS)(bare(name))
  if (EVERYBODY.test(said)) return everybody ? 'membership' : undefined
  for (const each of new Set([bare(name), plainly(bare(name))])) {
    const role = authorityIn(handbook, each)
    if (!role || role === 'membership') continue
    const committee = role.startsWith('committee:') ? handbook.committees[role.slice('committee:'.length)] : undefined
    // The chair of a committee that has none is nobody, and not all of it.
    return committee && key(committee.name) !== key(each) ? undefined : role
  }
  const body = ON_IT.exec(said)?.[1] ?? ITS_MEMBERS.exec(bare(name))?.[1]
  const on = body === undefined ? undefined : authorityIn(handbook, body)
  if (on === 'board' || on === 'executive') return on
  return on?.startsWith('committee:') && key(handbook.committees[on.slice('committee:'.length)].name) === key(body!) ? on : undefined
}

const BETWEEN = /(\s*[,;]\s*(?:(?:and\/or|and|or)\s+)?|\s+(?:and\/or|and|or|&)\s+)/i
/** Somebody else, by name or by what they are: nobody the documents know, and nothing that says when, or with whom. */
const SOMEBODY = /^(?:the|an?|any|our|whoever|somebody|someone|anybody|anyone|\p{Lu}\S*)(?=\s|$)/u
const MORE = /(?<![\p{L}\p{N}])(?:if|once|when|while|unless|until|after|before|with|without|together|both|jointly|only|alone|except|but|not|no|nobody|neither|nor|than|same|other|them|themselves|person|about|two|three|four|\d+|(?:agree|approv|consent|sign|decid)\p{L}*)(?![\p{L}\p{N}])/iu

/** Nobody but whoever it is about, in other words than the template's. */
const THEIRS = /(?<![\p{L}\p{N}])(?:nobody|no one|them|themself|themselves|it is about|the person)(?![\p{L}\p{N}])/iu

export interface Whoever {
  /** Every role that is named: whoever has any of them may. None at all, where any of the words are no role here. */
  roles: Authority[]
  /** What of the words is no role here. */
  unknown: string[]
}

/** One of the names in some words, and the role it is: none, where it is nobody here. */
export interface Name {
  words: string
  role?: Authority
}

/**
 * Each name in some words, in their order: "a, b or c" is three. Words that
 * say more than who it is, as what has to happen first, are one name, which is
 * nobody's. `also` is what else is a role to whoever reads them.
 */
export const namesIn = (handbook: Named, words: string, { everybody = false, also }: { everybody?: boolean; also?: (name: string) => Authority | undefined } = {}): Name[] => {
  const parts = bare(words).replace(/^either\s+/i, '').split(BETWEEN)
  const names: Name[] = []
  // The longest name first: the Operations and Maintenance Committee is one.
  for (let at = 0; at < parts.length; ) {
    let end = parts.length
    let role: Authority | undefined
    for (; end > at; end -= 2) {
      const name = parts.slice(at, end).join('')
      role = also?.(name) ?? roleOf(handbook, name, everybody)
      if (role) break
    }
    if (role) names.push({ words: parts.slice(at, end).join('').trim(), role })
    else {
      const name = parts[at].trim()
      if (!SOMEBODY.test(name) || MORE.test(name)) return [{ words: bare(words) }]
      names.push({ words: name })
      end = at + 1
    }
    at = end + 1
  }
  return names
}

/**
 * Everybody some words leave a thing to: each of those they name. Where any of
 * them is nobody here, none is: what is said of one can be meant of all of
 * them, as in "the heads of the Garden Committee and the Events Committee", or
 * take the rest back, as in "the clerk, the president permitting". It says who
 * may do something, so nobody is let in by half of what was said.
 */
export const whoeverIn = (handbook: Named, words: string, { everybody = false }: { everybody?: boolean } = {}): Whoever => {
  const names = namesIn(handbook, words, { everybody })
  const unknown = names.flatMap(({ words, role }) => (role ? [] : [words]))
  return { roles: unknown.length > 0 ? [] : [...new Set(names.flatMap(({ role }) => role ?? []))], unknown }
}

/** Whether an answer of the policy that fills a standard is one the rules know by its id. */
export const isKnown = (standard: string, outcome: Id): boolean => Object.hasOwn(LEFT_TO.get(standard)?.known ?? {}, outcome)

/** Whether an answer still says what its id stands for, in the group's own word for whoever belongs: which can be the same for one of them as for many, as "staff" is. */
const saysStill = ({ organization }: Named, label: string, words: readonly string[]): boolean => {
  const same = (text: string) => text.toLowerCase().replace(/\bmembers?\b/g, 'members')
  const said = same(calling(votersOf(organization), MEMBERS)(bare(label)))
  return words.some((each) => same(each) === said)
}

/** The policies that say whom an app lets do something. */
export const leftToIn = (handbook: Pick<Handbook, 'policies'>): Map<Id, LeftTo> =>
  new Map([...standardsIn(handbook)].flatMap(([standard, { id }]) => (LEFT_TO.has(standard) ? [[id, LEFT_TO.get(standard)!] as const] : [])))

/** An answer as it is compiled, where an app lets somebody do something by it. */
export type Outcome = ChoicePolicy['outcomes'][number] & {
  /** Each role it names, where that is not just one; none, where its words are nothing the apps can go by, whatever its id stands for. */
  anyOf?: Authority[]
}

/** Each of these policies' answers with whoever they name, by the policy's id: what its rule is written from. */
export const withWhoever = (handbook: Handbook): Map<Id, Outcome[]> =>
  new Map(
    [...leftToIn(handbook)].flatMap(([id, { known, who, everybody, theirs }]): [Id, Outcome[]][] => {
      const policy = handbook.policies[id]
      if (policy.kind !== 'choice') return []
      return [
        [
          id,
          policy.outcomes.map(({ id: outcome, label }) => {
            const stands = Object.hasOwn(known, outcome) ? known[outcome] : undefined
            if (stands && saysStill(handbook, label, stands)) return { id: outcome, label }
            const { roles } = who ? whoeverIn(handbook, label, { everybody }) : { roles: [] }
            if (roles.length === 1) return { id: outcome, label, authority: roles[0] }
            return { id: outcome, label, ...(roles.length > 1 || stands || (theirs && THEIRS.test(label)) ? { anyOf: roles } : {}) }
          }),
        ],
      ]
    })
  )

const [CHECKERS, LOCKED] = ['accounts.fairgarden.org/policies/checkers', 'accounts.fairgarden.org/policies/locks']

/** Whom one answer comes to in the apps: whoever has any of these roles, and any officer; or, by no role, as `policies/` has the ids it knows. */
export interface LetIn {
  /** The answer, in its own words. */
  answer: string
  who: readonly Authority[] | 'everybody' | 'in-full' | 'nobody' | 'its-head'
}

const COMES_TO: Readonly<Record<Id, LetIn['who']>> = { 'every-member': 'everybody', 'members-in-full': 'in-full', themselves: 'nobody', 'its-head': 'its-head' }

/**
 * Whom the apps let do what a policy says, for each of its answers, for
 * whoever wrote it to see what its words came to. From the answers its rule is
 * written from, and not from the words again. Locking a detail is whoever's
 * checks it, where any is locked, and nobody's where none is. Undefined for
 * any other policy.
 */
export const letInBy = (handbook: Handbook, policy: Id): { locks: boolean; by: LetIn[] } | undefined => {
  const left = leftToIn(handbook).get(policy)
  if (!left) return undefined
  const answers = withWhoever(handbook)
  const filled = standardsIn(handbook)
  if (filled.get(LOCKED)?.id === policy) {
    // As policies/locking.rego has it: by whoever checks it, where the documents say, and any officer.
    if (!answers.get(policy)?.some(({ id, anyOf }) => id === 'locked' && !anyOf)) return { locks: true, by: [] }
    const checkers = filled.get(CHECKERS)
    return { locks: true, by: (checkers && letInBy(handbook, checkers.id)?.by) ?? [{ answer: '', who: [] }] }
  }
  const { known, theirs } = left
  const by = (answers.get(policy) ?? []).filter(({ label }) => label.trim()).map(({ id, label, authority, anyOf }): LetIn => {
    const roles = authority ? [authority] : (anyOf ?? [])
    if (roles.includes('membership')) return { answer: label, who: 'everybody' }
    if (roles.length > 0) return { answer: label, who: roles }
    if (anyOf) return { answer: label, who: theirs ? 'nobody' : [] }
    return { answer: label, who: Object.hasOwn(known, id) ? COMES_TO[id] : [] }
  })
  return { locks: false, by }
}

export type LeftToProblem = { policy: Id; what: string } & (
  | { code: 'answer-reworded'; before: string }
  | { code: 'answer-unknown' | 'who-is-nobody' | 'who-is-several' }
)

/**
 * Where an app cannot do what an answer says: its words were changed by hand,
 * and are no longer what the rule goes by; or whoever it names is nobody here,
 * or not any more. Nobody is let in by either.
 */
export const leftToNobody = (handbook: Handbook): LeftToProblem[] => {
  const found: LeftToProblem[] = []
  // Before anybody has said who does what, every name is one nobody has here.
  const some = Object.keys(handbook.positions).length + Object.keys(handbook.committees).length > 0
  const ours = (id: Id) => holderOf(handbook, { kind: 'policies', id }) === undefined
  const inTheirWord = calling(MEMBERS, votersOf(handbook.organization))
  for (const [id, { known, who, everybody, theirs }] of leftToIn(handbook)) {
    const policy = handbook.policies[id]
    if (policy.kind !== 'choice' || !ours(id)) continue
    for (const { id: outcome, label } of policy.outcomes) {
      if (!label.trim()) continue
      const stands = Object.hasOwn(known, outcome) ? known[outcome] : undefined
      if (stands && saysStill(handbook, label, stands)) continue
      const { roles, unknown }: Whoever = who ? whoeverIn(handbook, label, { everybody }) : { roles: [], unknown: [] }
      if (stands && roles.length === 0) found.push({ policy: id, code: 'answer-reworded', what: label, before: inTheirWord(stands[0]) })
      else if (!who || (theirs && roles.length === 0 && THEIRS.test(label))) found.push({ policy: id, code: 'answer-unknown', what: label })
      else if (some) for (const what of unknown) found.push({ policy: id, code: 'who-is-nobody', what })
    }
  }
  const filled = standardsIn(handbook)
  for (const standard of some ? LEFT_TO_ONE : []) {
    const policy = filled.get(standard)
    if (policy?.kind !== 'choice' || !ours(policy.id)) continue
    for (const { label } of policy.outcomes) {
      const role = authorityIn(handbook, label)
      if (!label.trim() || (role && role !== 'membership')) continue
      // More than one of them, whether or not each is somebody here.
      const { roles, unknown } = whoeverIn(handbook, label)
      const several = roles.length > 1 || (unknown.length > 0 && !unknown.includes(bare(label)))
      found.push({ policy: policy.id, code: several ? 'who-is-several' : 'who-is-nobody', what: label })
    }
  }
  return found
}
