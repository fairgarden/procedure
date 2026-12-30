import type { Handbook, Organization } from './model.ts'

/**
 * What whoever belongs to a group and votes in it is called. The basics and
 * the examples say "member". A tenants' association has residents, a co-op
 * its owners; and a charity run by its board has nobody else who votes, so
 * that its directors meet, and decide, as the members of another group do.
 * What is written, and asked, says the group's own word.
 *
 * Only words change: every rule, and the ids of what it goes by, stay, so
 * that another service asks the same of any of them.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface Voters {
  /** "resident". */
  one: string
  /** "residents". */
  many: string
  /** Where they decide: "residents’ meeting", "board meeting". */
  meeting: string
  /** All of them together: "the residents", "the board". */
  body: string
  /** What somebody has who is one: "membership", "directorship". */
  being: string
}

type Called = Pick<Organization, 'member' | 'boardRun'>

/** What is theirs: “members’”, “people’s”. */
export const possessive = (many: string): string => (many.endsWith('s') ? `${many}’` : `${many}’s`)

export const MEMBERS: Voters = { one: 'member', many: 'members', meeting: 'members’ meeting', body: 'the membership', being: 'membership' }

export const votersOf = ({ member, boardRun }: Called): Voters => {
  if (boardRun) return { one: member?.one ?? 'director', many: member?.many ?? 'directors', meeting: 'board meeting', body: 'the board', being: `${member?.one ?? 'director'}ship` }
  // A resident, or an owner, still has a membership.
  return member ? { ...member, meeting: `${possessive(member.many)} meeting`, body: `the ${member.many}`, being: MEMBERS.being } : MEMBERS
}

const IRREGULAR: Readonly<Record<string, string>> = { people: 'person', children: 'child', alumni: 'alumnus', women: 'woman', men: 'man' }

/** Names for people that start with a capital only because they were typed first in a field: any other keeps it, as "Quakers" do. */
export const COMMON_NAMES = [
  'adults', 'affiliates', 'alumni', 'artists', 'associates', 'associations', 'chapters', 'churches', 'clubs', 'congregations', 'groups', 'leagues',
  'locals', 'lodges', 'organizations', 'parishes', 'schools', 'societies', 'teams', 'troops', 'unions', 'caregivers', 'children', 'citizens',
  'congregants', 'directors', 'employees', 'families', 'farmers', 'fellows', 'friends', 'gardeners', 'gardens', 'growers', 'homeowners', 'households',
  'landowners', 'leaseholders', 'members', 'men', 'neighbors', 'neighbours', 'owners', 'parents', 'parishioners', 'partners', 'patrons', 'people',
  'players', 'residents', 'shareholders', 'staff', 'students', 'subscribers', 'supporters', 'teachers', 'tenants', 'trustees', 'unit', 'users',
  'volunteers', 'voting', 'women', 'workers', 'writers', 'youth',
]
const COMMON = new RegExp(`^(?:${COMMON_NAMES.join('|')})\\b`, 'i')
/** Where a name for them goes on to say which: "parents of a pupil", "owners at Elm Court". */
const WHICH = /\s+(?:at|of|in|on|from|for|to|by|with|who|whose|that|living|over|under|aged)\s.*$/i
const LONGEST = 40

/** What they are called together, as it goes in the middle of a sentence, from what was typed: "Our Residents" are residents. */
export const namedTogether = (typed: string): string => {
  const bare = typed.trim().replace(/^(?:the|our|all|every)\s+/i, '').replace(/[.,;:!?]+$/, '').replace(WHICH, '').replace(/\s+/g, ' ')
  // Never cut in the middle of a word, nor left hanging on an "and".
  const short = bare.length > LONGEST ? bare.slice(0, LONGEST + 1).replace(/\s\S*$/, '').replace(/\s+(?:and|or|&)$/i, '') : bare
  return COMMON.test(short) && short !== short.toUpperCase() ? short.replace(/^\p{Lu}/u, (first) => first.toLowerCase()) : short
}

/** One of them, from what they are called together: "families" are each a family, and "parents and teachers" each a parent or teacher. */
export const oneOfThem = (many: string): string => {
  const [first, ...others] = many.split(/\s+(?:and|&)\s+/i)
  if (others.length > 0) return [first, ...others].map(oneOfThem).join(' or ')
  const [last = '', ...before] = many.split(' ').reverse()
  const one = IRREGULAR[last] ?? (/[^aeiou]ies$/.test(last) ? last.replace(/ies$/, 'y') : /(ch|sh|x|ss)es$/.test(last) ? last.replace(/es$/, '') : /[^s]s$/.test(last) ? last.slice(0, -1) : last)
  return [...before.reverse(), one].join(' ')
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, '[’\']')
const starting = (like: string, word: string) => (/^\p{Lu}/u.test(like) ? word.replace(/^./, (first) => first.toUpperCase()) : word)
const article = (word: string) => (/^[aeiou]/i.test(word) && !/^(u[ns]i|eu|one\b)/i.test(word) ? 'an' : 'a')
/** "a garden", "an organization". */
export const withArticle = (word: string): string => `${article(word)} ${word}`

/** Somebody on a committee is its member, whatever the group calls its own. */
const APART = String.raw`\b(?:an? )?(?:committee|board|family|household|team|crew|council|staff) members?\b|\b(?:an? )?members? of (?:[\w’'-]+ ){0,4}(?:committee|board|executive|household|family|public|staff|team|council)\b`
/** What a board is called is its name, whoever sits on it: "Board of Directors". */
const NAMED = String.raw`\bboards? of [\w’'-]+\b|`
/** What somebody has rather than who they are: "the membership form", "a trial membership". */
const NOT_ALL = String.raw`(?! (?:committee|form|fee|list|year|roll|card|agreement|application|drive|goes|ends?|is)\b)`

/** How to say, with the words of `to`, something written with those of `from`. `bodies` are what the group calls its own: somebody on one is its member still. */
export const calling = (from: Voters, to: Voters, bodies: readonly string[] = []): ((text: string) => string) => {
  if (from.one === to.one && from.many === to.many && from.meeting === to.meeting && from.body === to.body) return (text) => text
  const theirs = bodies.filter((name) => name.trim() !== '').map(literal)
  const apart = from.one === MEMBERS.one ? `${APART}|${theirs.length > 0 ? `\\b(?:an? )?(?:${theirs.join('|')}) members?\\b|\\b(?:an? )?members? of (?:the )?(?:${theirs.join('|')})\\b|` : ''}` : ''
  const body = from.body === `the ${from.many}` ? '' : `(?<body>\\b${literal(from.body)}\\b)${from.body === MEMBERS.body ? NOT_ALL : '(?! meetings?\\b)'}|`
  // An id, an address and a path are nobody's name: nothing right beside another part of one. Nor is `{members}`, which a value goes in place of.
  const found = new RegExp(`${NAMED}${apart}(?:\\b(?<at>an?) )?(?<![\\w@/.{-])(?<meeting>${literal(from.meeting)})(?<meetings>s?)\\b|${body}(?:\\b(?<a>an?) )?(?<![\\w@/.{-])(?<word>${[from.many, from.one, ...(from.being === to.being ? [] : [from.being])].map(literal).join('|')})(?<of>[’']s|(?<=s)[’'](?![\\w]))?(?![\\w@-]|\\.\\w)`, 'gi')
  // What the library calls a "voting member" is one still, and no voting voting member, in a group whose members are all called that.
  const which = to.one.split(' ').slice(0, -1).join(' ')
  const twice = which ? new RegExp(`\\b(${literal(which)}) ${literal(which)}(?= )`, 'gi') : undefined
  const once = (text: string) => (twice ? text.replace(twice, '$1') : text)
  return (text) => {
    // An id is lowercase, with no space in it.
    if (!/\s/.test(text) && !/^\p{Lu}/u.test(text)) return text
    return once(text.replace(found, (...found: unknown[]) => {
      const whole = found[0] as string
      const { at, meeting, meetings, body: all, a, word, of } = found.at(-1) as Record<string, string | undefined>
      if (meeting) return `${at ? `${starting(at, article(to.meeting))} ` : ''}${starting(meeting, to.meeting)}${meetings ?? ''}`
      if (all) return starting(all, to.body)
      if (!word) return whole
      const many = word.toLowerCase() === from.many.toLowerCase()
      const said = starting(word, many ? to.many : word.toLowerCase() === from.being ? to.being : to.one)
      const theirs = of ? (said.endsWith('s') && many ? '’' : '’s') : ''
      return `${a ? `${starting(a, article(said))} ` : ''}${said}${theirs}`
    }))
  }
}

/** What somebody in the group typed, a few words or more of it, or the name of something, as "Members First": theirs, and never said in other words. */
const TYPED = 12
const isName = (said: string) => /^\p{Lu}\S*\s+(?:\S+\s+)*\p{Lu}/u.test(said)
const typedIn = ({ answers, bylaws, affiliates, origins }: Named, usual: ReadonlySet<string>, change: (text: string) => string): string[] => {
  const found = new Set<string>()
  const look = (said: unknown): void => {
    if (typeof said === 'string' && (said.trim().length >= TYPED || isName(said.trim())) && !usual.has(said.trim())) found.add(said.trim().replace(/[.!?]+$/, ''))
    else if (said && typeof said === 'object') Object.values(said).forEach(look)
  }
  look(answers)
  // Another organization is called what it is, wherever it was named. There can be hundreds, and few have the word in their name.
  const others = [bylaws?.changes.consent ?? '', ...Object.values({ ...affiliates, ...origins }).map(({ name }) => name)]
  look(others.filter((name) => change(name) !== name))
  return [...found].sort((one, other) => other.length - one.length)
}

/** Where a group has named somebody, or said something in its own words. */
export type Named = Partial<Pick<Handbook, 'answers' | 'bylaws' | 'affiliates' | 'origins'>>

/** `change`, for everything but what the group typed into its answers, and what other organizations are called, wherever that is in a text. `usual` is what was in the fields already. */
export const apartFromTyped = (named: Named, usual: ReadonlySet<string>, change: (text: string) => string): ((text: string) => string) => {
  const typed = typedIn(named, usual, change)
  if (typed.length === 0) return change
  const theirs = new RegExp(`(${typed.map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  // What is between them, in other words; and each of them, at every second place, as it is.
  return (text) => text.split(theirs).map((part, index) => (index % 2 === 1 ? part : change(part))).join('')
}
