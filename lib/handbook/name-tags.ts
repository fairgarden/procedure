import { boardName, executiveName, USUAL_EXECUTIVE } from './bodies.ts'
import { placedIn } from './english.ts'
import { holderOf } from './inherit.ts'
import { namesIn, type Whoever } from './left-to.ts'
import type { Authority, Handbook, Id, Policy, Said, StatementPolicy, Term } from './model.ts'
import { NAME_TAG_COLORS, standardsIn } from './standards.ts'
import { isTagColor, isTagGround, TAG_COLORS, TAG_GROUNDS, type TagColor, type TagGround } from './tag-colors.ts'
import { whoThereIs } from './who.ts'

/**
 * What color name tags are, by what somebody is here: orange for the treasurer
 * and the Finance Committee, purple for the Membership Committee. The documents
 * say it in one statement, with a term for each color in use, by its name, whose
 * words say who has it, as any other answer that names somebody does: see
 * `left-to.ts`. Each of them who is there has it, and a name that is nobody
 * here is pointed out beside them. What the words do not say, no program goes
 * by: a term counts while they have it.
 *
 * What a service asks is `accounts.fairgarden.org/policies/name-tag`, with the
 * roles of one person, which procedure's own policy answers from this
 * (`policies/name-tag.rego`), with the color and what it is for.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

type Named = Pick<Handbook, 'organization' | 'positions' | 'committees'>

/** The term for whoever has none of the colors. White, where the words do not say. */
export const EVERYBODY_ELSE: Id = 'everybody-else'

/** The term for which color somebody with two of the roles has. In words that do not say, the first in them. */
export const WHICH_COUNTS: Id = 'which-counts'
/** The answers to it, each as the words have it. */
export const COUNTS = {
  'position-first': 'the color of their position before that of a committee, and otherwise the color that comes first here',
  'first-here': 'the color that comes first here',
} as const
type Counts = keyof typeof COUNTS

/** One color in use, and who has it. */
export interface Colored {
  color: TagColor
  /** Whose it is, in the documents' words. */
  words: string
  /** Every role that these name. */
  roles: Authority[]
  /** What of the words is nobody here. */
  unknown: string[]
}

export interface NameTags {
  policy: StatementPolicy
  /** In the order the words have them. */
  colors: Colored[]
  everybodyElse: TagGround
  /** Which color somebody with two of the roles has. */
  counts: Counts
  /** Whether the words have the term for that, and so say it themselves. */
  saysWhich: boolean
}

/** Every member, as people say it of a color. An app is not told that everybody may do something by these: `left-to.ts` has the words that are that. */
const ALL_OF_US = /^(?:everybody|everyone|all of us)(?: here)?$/i
/** A name that goes on past what somebody is, so that whoever comes after it can be a part of it: "the heads of the Finance Committee and the Garden Committee". */
const GOES_ON = /(?<![\p{L}\p{N}])(?:of|on|in|at|for|from|to|by|under|with|who|whoever|whom|whose|that|which)(?![\p{L}\p{N}])/iu

/**
 * Whose a color is by some words: each of those they name who is there. It is
 * a color alone, so one that is nobody here takes it from nobody else, as it
 * would what somebody may do: see `whoeverIn`. But where what is said of that
 * one could be meant of whoever comes after, it is nobody's, rather than all of
 * a committee's.
 */
const whoseIn = (handbook: Named, words: string): Whoever => {
  const names = namesIn(handbook, words, { everybody: true, also: (name) => (ALL_OF_US.test(name.trim()) ? 'membership' : undefined) })
  const unknown = names.flatMap(({ words, role }) => (role ? [] : [words]))
  const first = names.findIndex(({ words, role }) => !role && GOES_ON.test(words))
  const unsure = first >= 0 && names.slice(first).some(({ role }) => role)
  return { roles: unsure ? [] : [...new Set(names.flatMap(({ role }) => role ?? []))], unknown }
}

const isColor = (term: Term): term is Extract<Term, { type: 'text' }> & { id: TagColor } => term.type === 'text' && isTagColor(term.id) && term.value.trim() !== ''

/** All that a statement says: its words, and what goes with them. */
const wordsOf = ({ text, notes }: StatementPolicy): string => [text, notes].filter(Boolean).join('\n\n')

/** What the documents say of the colors of name tags, where they do. */
export const nameTagsIn = (handbook: Named & Pick<Handbook, 'policies'>): NameTags | undefined => {
  const policy = standardsIn(handbook).get(NAME_TAG_COLORS)
  if (policy?.kind !== 'statement') return undefined
  // As somebody reads them, and only what they read.
  const terms = [...placedIn(wordsOf(policy))].flatMap((id) => policy.terms?.find((term) => term.id === id) ?? [])
  const answer = (id: Id) => {
    const term = terms.find((each) => each.id === id)
    return term?.type === 'choice' ? term.value : ''
  }
  const rest = answer(EVERYBODY_ELSE)
  return {
    policy,
    colors: terms.filter(isColor).map(({ id, value }) => ({ color: id, words: value, ...whoseIn(handbook, value) })),
    everybodyElse: isTagGround(rest) ? rest : 'white',
    counts: answer(WHICH_COUNTS) === 'position-first' ? 'position-first' : 'first-here',
    saysWhich: answer(WHICH_COUNTS) !== '',
  }
}

/** One role that has a color, as the policy is compiled with it. */
export interface TagRole {
  color: TagColor
  role: Authority
  /** What the tag calls it: "Treasurer". Nothing, for what is every member's. */
  name?: string
}

/** What somebody is by themselves, as an officer is, comes before what they are with others, and that before what everybody is. */
const nearness = (role: Authority): number => (role.startsWith('position:') || role === 'officers' ? 0 : role === 'membership' ? EVERY_MEMBER : 1)
const EVERY_MEMBER = 2

const bare = (name: string) => name.trim().replace(/^the\s+/i, '')

const nameOf = ({ organization, positions, committees }: Named, role: Authority): string | undefined => {
  const [kind, id] = role.split(':')
  switch (kind) {
    case 'position':
      return bare(positions[id].title)
    case 'committee':
      return bare(committees[id].name)
    case 'board':
      return bare(boardName(organization))
    case 'executive':
      // A name of its own is one already.
      return executiveName(organization) === USUAL_EXECUTIVE ? 'Executive Committee' : bare(executiveName(organization))
    case 'officers':
      return 'Officer'
    default:
      return undefined
  }
}

/**
 * Each role that has a color, in the order in which they count. As the words
 * say: a position before a committee or a board, and of two alike the one that
 * comes first in them, so that a secretary who helps on the Finance Committee
 * is known for the secretary; or the color that comes first, whatever it is
 * for. What every member has is last either way, since whoever has another
 * color is one of them. And of two roles with one color, which no words have to
 * say, the tag names the position.
 */
export const inOrderOfCount = (handbook: Named, { colors, counts }: Pick<NameTags, 'colors' | 'counts'>): TagRole[] =>
  colors
    .flatMap(({ color, roles }, at) =>
      roles.map((role) => {
        const name = nameOf(handbook, role)
        const near = nearness(role)
        const order = [near === EVERY_MEMBER ? 1 : 0, ...(counts === 'position-first' ? [near, at] : [at, near])]
        return { order, given: { color, role, ...(name ? { name } : {}) } satisfies TagRole }
      })
    )
    .sort((one, other) => one.order.map((each, index) => each - other.order[index]).find((difference) => difference !== 0) ?? 0)
    .map(({ given }) => given)

/** The policy as it is compiled, with the roles that its words come to. */
export type Colors = StatementPolicy & { colors: TagRole[] }

/** The policy that says what color name tags are, as it is compiled, by its id. */
export const withColors = (handbook: Named & Pick<Handbook, 'policies'>): Map<Id, Colors> => {
  const tags = nameTagsIn(handbook)
  return new Map(tags ? [[tags.policy.id, { ...tags.policy, colors: inOrderOfCount(handbook, tags) }]] : [])
}

/** Every role a policy was given a color for, where it is the one that says so and is being compiled. */
export const colorsOf = (policy: Policy): TagRole[] | undefined => ('colors' in policy ? (policy as Colors).colors : undefined)

/** A name that a color is for, and that is nobody here, or not any more. */
export interface ColorProblem {
  policy: Id
  code: 'color-is-nobodys'
  what: string
  color: TagColor
}

/** Each name in it that is nobody here: a position or a committee that took another name, or is gone. Nothing of a parent's, which is not theirs to change. */
export const colorsOfNobody = (handbook: Handbook): ColorProblem[] => {
  const tags = nameTagsIn(handbook)
  // Before anybody has said who does what, every name is one nobody has here.
  const some = Object.keys(handbook.positions).length + Object.keys(handbook.committees).length > 0
  if (!tags || !some || holderOf(handbook, { kind: 'policies', id: tags.policy.id })) return []
  return tags.colors.flatMap(({ color, unknown }) => unknown.map((what): ColorProblem => ({ policy: tags.policy.id, code: 'color-is-nobodys', what, color })))
}

/** The words say one color, and the apps go by another: somebody changed what the questions wrote by hand. */
export interface SaidOtherwise {
  policy: Id
  code: 'color-said-otherwise'
  /** What the words say. */
  said: TagGround
  /** What the apps go by, for whoever it is that the words give it to: nothing, where nobody has the color that they say. */
  color?: TagGround
  /** Whose it is, in the documents' words. Everybody else's, where there is a color and not this. */
  what?: string
}

const COLOR = TAG_GROUNDS.join('|')
/** A color where the words give it to somebody: before "for" or "is", a tag, a name, or nothing more. Of a green shed, or the Red Hook Garden, they say nothing. */
const GIVEN = new RegExp(`(?<![\\p{L}\\p{N}’'-])(${COLOR})(?=["”*_]*(?:\\s+(?:name\\s+)?(?:tags?|badges?|ones?)\\b)?(?:\\s+(?:too|as well)\\b)?["”*_]*\\s*(?:$|[.:!?(){}–—]|(?:for|to|if|when|is|are|goes|belongs)\\b))`, 'giu')
/** Whether words are English at all: "red" is a network in Spanish. */
const ENGLISH = /\b(?:the|for|is|are|name tags?)\b/i
const NOT = /\b(?:not|no|never|nobody|none|neither|without|instead)\b|n[’']t\b/i
const THE_REST = /\b(?:(?:every|any)(?:body|one) else|the rest|(?:all|the) others)\b/i
const PLACE = /\{[a-z][a-z0-9-]*\}/g

/** Whether a color that no term is there for is still that of somebody's tag: the first word of a sentence, or of what one about tags lists; or said of a tag, or as what somebody has. */
const isOfATag = (before: string, after: string, first: boolean): boolean =>
  (first && /^\W*(?:(?:with|then|also)\s+)?$/i.test(before) && /^\W*(?:(?:name\s+)?(?:tags?|badges?)\s+)?(?:(?:is|are|goes|belongs)\s+)?(?:for|to)\b/i.test(after)) ||
  (/\b(?:tags?|badges?)\b/i.test(before) && !/\b(?:that|which)\s+(?:is|are)\s+$/i.test(before)) ||
  /^\s+(?:name\s+)?(?:tags?|badges?)\b/i.test(after) ||
  (/(?:[’']s?\s+(?:is|are)|\b(?:has|have|gets?|wears?)(?:\s+an?)?)\s+$/i.test(before) && /^\W*(?:one\W*)?(?:(?:too|as well)\W*)?$/i.test(after))

/**
 * Where the words say another color than the apps go by: "blue for
 * {orange}", or a color that no term is there for. Whatever is changed by hand
 * is right on paper, and nobody's tag is printed by it. Quiet where a color is
 * of something else, and in any other language, whose names for them it does
 * not know.
 */
export const saidOtherwise = (handbook: Handbook): SaidOtherwise[] => {
  const tags = nameTagsIn(handbook)
  if (!tags || holderOf(handbook, { kind: 'policies', id: tags.policy.id })) return []
  const { policy, colors, everybodyElse } = tags
  const words = [policy.text, policy.notes ?? ''].filter((part) => ENGLISH.test(part.replace(PLACE, '')))
  const found = new Map<string, SaidOtherwise>()
  const add = (one: Pick<SaidOtherwise, 'said' | 'color' | 'what'>) => found.set(JSON.stringify(one), { policy: policy.id, code: 'color-said-otherwise', ...one })
  for (const sentence of words.flatMap((part) => part.split(/(?<=[.!?])\s+|\n+/))) {
    const about = /\b(?:tags?|badges?)\b/i.test(sentence) || [...placedIn(sentence)].some((id) => isTagColor(id) || id === EVERYBODY_ELSE)
    // What the words before gave to somebody, for a name that comes right after: "blue for the auditor and {orange}".
    let before: TagGround[] = []
    for (const [index, clause] of sentence.split(/\s*[,;]\s*(?:(?:and|or|but)\s+)?|\s+(?:and|or|but|while)\s+/i).entries()) {
      const placed = placedIn(clause)
      const bare = clause.replace(PLACE, '{}')
      const given = NOT.test(bare) ? [] : [...bare.matchAll(GIVEN)].map(({ 1: color, index }) => ({ said: color.toLowerCase() as TagGround, before: bare.slice(0, index), after: bare.slice(index + color.length) }))
      const whose = colors.filter(({ color }) => placed.has(color))
      const said = given.length > 0 ? given.map(({ said }) => said) : /^\W*\{\}/.test(bare) ? before : []
      if (whose.length > 0) {
        for (const { color, words } of whose) if (said.length > 0 && !said.includes(color)) add({ said: said.at(-1)!, color, what: words })
      } else if (THE_REST.test(bare) && !placed.has(EVERYBODY_ELSE)) {
        if (said.length > 0 && !said.includes(everybodyElse)) add({ said: said.at(-1)!, color: everybodyElse })
      } else {
        for (const { said, before, after } of given) if (said !== 'white' && !colors.some(({ color }) => color === said) && isOfATag(before, after, about || index === 0)) add({ said })
      }
      if (given.length > 0) before = given.filter(({ after }) => /^\W*(?:for|to)\b/i.test(after)).map(({ said }) => said)
    }
  }
  // Once is enough of a color, with whose it is where the words say.
  return [...found.values()].filter(({ said, color }, _, all) => color || !all.some((other) => other.said === said && other.color))
}

/*
 * What a form starts from.
 */

/** Whose each color is by what the documents say now, for the questions that write it: nothing, where they say it in words of their own, with no color as a term. */
export const tagsSaid = (handbook: Handbook): Said => {
  const tags = nameTagsIn(handbook)
  if (!tags?.policy.terms?.some(({ id }) => id === EVERYBODY_ELSE || isTagColor(id))) return {}
  return {
    ...Object.fromEntries(TAG_COLORS.map((color) => [color, tags.colors.find((each) => each.color === color)?.words ?? ''])),
    [EVERYBODY_ELSE]: tags.everybodyElse,
    // Of one color, there is nothing to say.
    ...(tags.colors.length > 1 ? { [WHICH_COUNTS]: tags.counts } : {}),
  }
}

/**
 * What each color is for, as FairGarden has it on everything it prints: orange
 * for money, purple for membership, green for the grounds, blue for events,
 * yellow for projects and what is built, and red for grievances and personnel.
 * What informs, and what is legal, is white. By words of a title, and the
 * first that fits, since a "Garden Events Committee" is about events.
 */
const ABOUT: readonly (readonly [TagColor, RegExp])[] = [
  ['red', /\b(?:grievance|personnel|human resources|staff|hiring|conduct|mediat|conflict|dispute|complaint|disciplin|ethic)/i],
  ['orange', /\b(?:treasur|financ|money\b|budget|bookkeep|account(?:s|ing|ant)\b|audit|fundrais|grants?\b)/i],
  ['purple', /\b(?:membership|members\b|credential|welcom|admission)/i],
  ['yellow', /\b(?:projects?\b|construct|building\b|capital\b)/i],
  ['blue', /\b(?:events?\b|programs?\b|social\b(?! media)|hospitality|festival|music|concert)/i],
  ['green', /\b(?:garden|grounds?\b|operations?\b|maintenance|facilit|compost|landscap|plots?\b|beds?\b|plant|water|tools?\b)/i],
]

const colorFor = (title: string): TagColor | undefined => ABOUT.find(([, about]) => about.test(title))?.[0]

const SECRETARY = /^(?:(?:recording|corresponding|membership|general)\s+)?secretary$/i

/**
 * Whoever each color most often is, of the positions and committees the group
 * has, as a form says them: "the treasurer". For it to offer, and never to
 * pick: whose a color is, is theirs to say. The secretary, where the members
 * are theirs to keep a list of, or no committee's.
 */
export const likelyIn = (handbook: Named): Map<TagColor, string[]> => {
  const likely = new Map<TagColor, string[]>(TAG_COLORS.map((color) => [color, []]))
  const [positions, committees] = [Object.values(handbook.positions).filter(({ title }) => title.trim()), Object.values(handbook.committees).filter(({ name }) => name.trim())]
  // As the same form offers them anywhere else.
  const saidOf = (some: Pick<Named, 'positions' | 'committees'>) => {
    const who = whoThereIs({ organization: handbook.organization, ...some })
    return [...who.positions, ...who.committees][0]
  }
  const add = (color: TagColor | undefined, who: string) => {
    if (color && !likely.get(color)!.includes(who)) likely.get(color)!.push(who)
  }
  const signsUp = committees.some(({ name }) => colorFor(name) === 'purple')
  for (const position of positions) {
    // The head of the Finance Committee is on it, and has its color by that.
    if (committees.some(({ name }) => position.title.toLowerCase().includes(bare(name).toLowerCase()))) continue
    const theirs = SECRETARY.test(bare(position.title)) && (!signsUp || /\bmember/i.test(position.duties ?? ''))
    add(theirs ? 'purple' : colorFor(position.title), saidOf({ positions: { [position.id]: position }, committees: handbook.committees }))
  }
  for (const committee of committees) add(colorFor(committee.name), saidOf({ positions: {}, committees: { [committee.id]: committee } }))
  return likely
}
