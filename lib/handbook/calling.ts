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

const possessive = (many: string): string => (many.endsWith('s') ? `${many}’` : `${many}’s`)

export const MEMBERS: Voters = { one: 'member', many: 'members', meeting: 'members’ meeting', body: 'the membership', being: 'membership' }

export const votersOf = ({ member, boardRun }: Called): Voters => {
  if (boardRun) return { one: member?.one ?? 'director', many: member?.many ?? 'directors', meeting: 'board meeting', body: 'the board', being: `${member?.one ?? 'director'}ship` }
  // A resident, or an owner, still has a membership.
  return member ? { ...member, meeting: `${possessive(member.many)} meeting`, body: `the ${member.many}`, being: MEMBERS.being } : MEMBERS
}

const IRREGULAR: Readonly<Record<string, string>> = { people: 'person', children: 'child', alumni: 'alumnus', women: 'woman', men: 'man' }

/** One of them, from what they are called together: "families" are each a family. */
export const oneOfThem = (many: string): string => {
  const [last = '', ...before] = many.split(' ').reverse()
  const one = IRREGULAR[last] ?? (/[^aeiou]ies$/.test(last) ? last.replace(/ies$/, 'y') : /(ch|sh|x|ss)es$/.test(last) ? last.replace(/es$/, '') : /[^s]s$/.test(last) ? last.slice(0, -1) : last)
  return [...before.reverse(), one].join(' ')
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, '[’\']')
const starting = (like: string, word: string) => (/^\p{Lu}/u.test(like) ? word.replace(/^./, (first) => first.toUpperCase()) : word)
const article = (word: string) => (/^[aeiou]/i.test(word) && !/^(u[ns]i|eu|one\b)/i.test(word) ? 'an' : 'a')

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
  // An id, an address and a path are nobody's name: nothing right beside another part of one.
  const found = new RegExp(`${NAMED}${apart}(?:\\b(?<at>an?) )?(?<![\\w@/.-])(?<meeting>${literal(from.meeting)})(?<meetings>s?)\\b|${body}(?:\\b(?<a>an?) )?(?<![\\w@/.-])(?<word>${[from.many, from.one, ...(from.being === to.being ? [] : [from.being])].map(literal).join('|')})(?<of>[’']s|(?<=s)[’'](?![\\w]))?(?![\\w@-]|\\.\\w)`, 'gi')
  return (text) => {
    // An id is lowercase, with no space in it.
    if (!/\s/.test(text) && !/^\p{Lu}/u.test(text)) return text
    return text.replace(found, (...found: unknown[]) => {
      const whole = found[0] as string
      const { at, meeting, meetings, body: all, a, word, of } = found.at(-1) as Record<string, string | undefined>
      if (meeting) return `${at ? `${starting(at, article(to.meeting))} ` : ''}${starting(meeting, to.meeting)}${meetings ?? ''}`
      if (all) return starting(all, to.body)
      if (!word) return whole
      const many = word.toLowerCase() === from.many.toLowerCase()
      const said = starting(word, many ? to.many : word.toLowerCase() === from.being ? to.being : to.one)
      const theirs = of ? (said.endsWith('s') && many ? '’' : '’s') : ''
      return `${a ? `${starting(a, article(said))} ` : ''}${said}${theirs}`
    })
  }
}

/** What somebody in the group typed, a few words or more of it: theirs, and never said in other words. */
const TYPED = 12
const typedIn = (answers: Handbook['answers'], usual: ReadonlySet<string>): string[] => {
  const found = new Set<string>()
  const look = (said: unknown): void => {
    if (typeof said === 'string' && said.trim().length >= TYPED && !usual.has(said.trim())) found.add(said.trim().replace(/[.!?]+$/, ''))
    else if (said && typeof said === 'object') Object.values(said).forEach(look)
  }
  look(answers)
  return [...found].sort((one, other) => other.length - one.length)
}

/** `change`, for everything but what the group typed into its answers, wherever that is in a text. `usual` is what was in the fields already. */
export const apartFromTyped = (answers: Handbook['answers'], usual: ReadonlySet<string>, change: (text: string) => string): ((text: string) => string) => {
  const typed = typedIn(answers, usual)
  if (typed.length === 0) return change
  const theirs = new RegExp(`(${typed.map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  // What is between them, in other words; and each of them, at every second place, as it is.
  return (text) => text.split(theirs).map((part, index) => (index % 2 === 1 ? part : change(part))).join('')
}
