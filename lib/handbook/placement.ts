import { notesInEnglish, policyText } from './english.ts'
import { decides, ownPoliciesIn, partsOf, type Handbook, type Id, type Passage, type Policy, type Procedure, type Section, type Topic } from './model.ts'
import { numberOf } from './passages.ts'
import { EXECUTIVE_MEETS, STANDARDS } from './standards.ts'

/**
 * Where each policy is, and where it ought to be.
 *
 * The bylaws say who belongs and who governs: what members agreed to when they
 * joined, and nobody should be able to change on a quiet evening. The P&P says
 * how things are done, and changes as they do. Someone drafting from what
 * happens on the day will write both without thinking of it, so this says
 * when a policy looks to be in the wrong one. It only ever advises: an
 * organization may have its reasons.
 */

export type Place = 'bylaws' | 'pnp'

/** What an organization is governed by. */
export const GOVERNING: ReadonlySet<Topic> = new Set(['membership', 'voting', 'officers', 'meetings', 'amendments', 'grievances'])

/**
 * Words that are about governing, whatever the topic says. English, like the
 * sentences they are looked for in. An officer who approves a purchase is only
 * doing their work: it is who the officers are that the bylaws say.
 */
const GOVERNING_WORDS =
  /\b(quorum|elect(?:ed|ions?|s)?|ballots?|votes?|voting|directors?|board seats?|(?:serve as|become|be|elect|remove|appoint) (?:an? )?officers?|terms? of office|bylaws|dissol(?:ve|ution)|become a member|expel(?:led)?|expulsion|membership (?:ends|is ended|is suspended)|recall(?:ed)?)\b/i

/** Every fact's and rule's words, as a reader comes across them. */
const wordsOf = (policy: Policy): string =>
  [
    policy.title,
    ...(policy.kind === 'permission' ? [policy.subject, policy.action] : []),
    ...(policy.kind === 'choice' ? [policy.lead, ...policy.outcomes.map(({ label }) => label)] : []),
    ...(decides(policy) ? policy.facts.map(({ label }) => label) : []),
  ].join('\n')

export interface Advice {
  place: Place
  /** `topic` says so, or a `word` in it does, or it holds an `amount` that will want changing. */
  because: 'topic' | 'word' | 'amount'
  word?: string
}

/** When the executive committee meets is its own to say, and to change: in its own documents, or in the bylaws where those say it. */
const saysWhenItMeets = ({ id, standard }: Policy): boolean => (standard ?? STANDARDS.find(({ usual }) => usual === id)?.name) === EXECUTIVE_MEETS

/** Where a policy ought to be, when that is not where it is. */
export const adviceFor = (policy: Policy, place: Place): Advice | undefined => {
  if (saysWhenItMeets(policy)) return undefined
  const governs = GOVERNING.has(policy.topic)
  if (place === 'pnp') {
    // What comes before a meeting every year is on its agenda, and changes nothing of how the meeting is held.
    if (governs && !policy.terms?.some((term) => term.type === 'schedule' && term.agenda)) return { place: 'bylaws', because: 'topic' }
    const word = GOVERNING_WORDS.exec(wordsOf(policy))?.[0]
    return word ? { place: 'bylaws', because: 'word', word: word.toLowerCase() } : undefined
  }
  if (holdsAmount(policy)) return { place: 'pnp', because: 'amount' }
  return governs || GOVERNING_WORDS.test(wordsOf(policy)) ? undefined : { place: 'pnp', because: 'topic' }
}

/** Whether it writes down a sum of money, which inflation alone will want changed. */
const holdsAmount = (policy: Policy): boolean => {
  if (!decides(policy)) return false
  const money = new Set(policy.facts.filter(({ type }) => type === 'money').map(({ id }) => id))
  const conditions =
    policy.kind === 'permission'
      ? policy.requirements.flatMap(({ condition, unless }) => (unless ? [condition, unless] : [condition]))
      : policy.cases.map(({ condition }) => condition)
  return conditions.some(({ tests }) =>
    tests.some((test) => 'compare' in test && money.has(test.fact) && 'number' in test.to && test.to.number > 0)
  )
}

const VOTES = /\b(votes?|voted|voting|ballots?)\b/i
const APART = /\b(outside (?:of )?(?:a|the) meetings?|between meetings|without (?:a|holding a) meeting|by (?:e-?mail|text|phone|post)|online)\b/i

/**
 * Whether it has people voting when they are not meeting. A vote is taken once
 * both sides have been heard; and a rule that lets five people vote for
 * something small, on their own, is soon taken to be how many it takes to vote
 * for anything. Saying that they agree, or approve, means the same and cannot
 * be.
 */
export const votesOutsideMeeting = (policy: Policy): boolean => {
  const options = { currency: 'USD' }
  const words = [wordsOf(policy), notesInEnglish(policy, options), policy.purpose, policy.kind === 'statement' ? policyText(policy, options) : undefined].join('\n')
  return VOTES.test(words) && APART.test(words)
}

export interface Home {
  place: Place
  /** The article and section, or the chapter. */
  part: Id
  section?: Id
  /** "Article 2, Section 3", or "Policy 4.2", as numbers. In a document, the chapter's, and 0. */
  number: [number, number]
  /** In a chapter that is a document, the parts whose words it is read from, outermost first, and the heading of the last, as it is printed. */
  parts?: Id[]
  heading?: string
  /** The passage of those words it is read from, and its number in their list, as "7" for `(7)`. */
  passage?: Id
  item?: string
}

/** A passage of some words, as where a policy is. */
const inPassage = (home: Home, { id, text }: Passage): Home => {
  const item = numberOf(text)
  return { ...home, passage: id, ...(item ? { item } : {}) }
}

/** Where every policy is printed in full: its first place, if it has been given two. */
export const homesOf = (handbook: Handbook): Map<Id, Home> => {
  const homes = new Map<Id, Home>()
  const put = (policies: readonly Id[], home: Home) => {
    for (const policy of policies) if (!homes.has(policy)) homes.set(policy, home)
  }
  const putWords = (words: Pick<Section, 'policy' | 'also' | 'passages'>, home: Home) => {
    put(ownPoliciesIn(words), home)
    for (const passage of words.passages ?? []) put(ownPoliciesIn(passage), inPassage(home, passage))
  }
  handbook.bylaws.articles.forEach((article, a) =>
    article.sections.forEach((section, s) => putWords(section, { place: 'bylaws', part: article.id, section: section.id, number: [a + 1, s + 1] }))
  )
  handbook.pnp.chapters.forEach((chapter, c) => {
    // Read from a document's own words, beside them.
    putWords(chapter, { place: 'pnp', part: chapter.id, number: [c + 1, 0], parts: [], heading: chapter.title })
    for (const { part, above } of partsOf(chapter)) putWords(part, { place: 'pnp', part: chapter.id, number: [c + 1, 0], parts: [...above, part].map(({ id }) => id), heading: part.title })
    chapter.policies.forEach((policy, p) => put([policy], { place: 'pnp', part: chapter.id, number: [c + 1, p + 1] }))
  })
  return homes
}

/** How a home is named, as `setIn` in `model.ts` names one: `bylaws/membership/dues`, `pnp/license-agreement/garden-use`. */
export const placeName = ({ place, part, section, parts, passage }: Home): string => [place, part, ...(section ? [section] : []), ...(parts ?? []), ...(passage ? [passage] : [])].join('/')

/** The other passages a policy is read with: where its rule is said again, or the rest of it is. In the order they are printed. */
export const saidAgainIn = (handbook: Pick<Handbook, 'bylaws' | 'pnp'>, policy: Id): Home[] => {
  const inWords = ({ passages }: Pick<Section, 'passages'>, home: Home): Home[] =>
    (passages ?? []).flatMap((passage) => (passage.readWith?.includes(policy) ? [inPassage(home, passage)] : []))
  return [
    ...handbook.bylaws.articles.flatMap((article, a) => article.sections.flatMap((section, s) => inWords(section, { place: 'bylaws', part: article.id, section: section.id, number: [a + 1, s + 1] }))),
    ...handbook.pnp.chapters.flatMap((chapter, c) => [
      ...inWords(chapter, { place: 'pnp', part: chapter.id, number: [c + 1, 0], parts: [], heading: chapter.title }),
      ...partsOf(chapter).flatMap(({ part, above }) => inWords(part, { place: 'pnp', part: chapter.id, number: [c + 1, 0], parts: [...above, part].map(({ id }) => id), heading: part.title })),
    ]),
  ]
}

/** The words a policy is read from, as adopted: its passage's, or else its section's or part's; and what they are under. Undefined where its own words are printed. */
export interface WordsAt {
  text: string
  /** Where it is a passage: its title, and the words it is in. */
  passage?: Passage
  /** The section, or part, or document. */
  id: Id
  title: string
  policy?: Id
  also?: Id[]
  passages?: Passage[]
}

export const wordsAt = (handbook: Pick<Handbook, 'bylaws' | 'pnp'>, home: Home | undefined): WordsAt | undefined => {
  if (!home) return undefined
  const at = ({ id, title, text, policy, also, passages }: { id: Id; title: string; text?: string; policy?: Id; also?: Id[]; passages?: Passage[] }): WordsAt | undefined => {
    if (text === undefined) return undefined
    const passage = home.passage ? passages?.find((each) => each.id === home.passage) : undefined
    return { id, title, policy, also, passages, text: passage?.text ?? text, ...(passage ? { passage } : {}) }
  }
  if (home.place === 'bylaws') {
    const section = handbook.bylaws.articles.find(({ id }) => id === home.part)?.sections.find(({ id }) => id === home.section)
    return section && at(section)
  }
  const chapter = handbook.pnp.chapters.find(({ id }) => id === home.part)
  if (!chapter || !home.parts) return undefined
  if (home.parts.length === 0) return at({ ...chapter, text: [chapter.intro, chapter.closing].filter(Boolean).join('\n\n') || undefined })
  const found = partsOf(chapter).find(({ part, above }) => [...above, part].map(({ id }) => id).join('/') === home.parts!.join('/'))
  return found && at(found.part)
}

/**
 * Every policy, or every procedure, in the order the documents have them, and
 * then any that is in neither. A record keeps no order anybody would know: the
 * database has its keys by how long they are.
 */
export const inOrder = <K extends 'policies' | 'procedures'>(handbook: Handbook, kind: K): { policies: Policy; procedures: Procedure }[K][] => {
  const placed = kind === 'policies' ? [...homesOf(handbook).keys()] : handbook.pnp.chapters.flatMap(({ procedures }) => procedures)
  const things = handbook[kind] as Record<Id, { policies: Policy; procedures: Procedure }[K]>
  return [...new Set([...placed, ...Object.keys(things).sort()])].flatMap((id) => (Object.hasOwn(things, id) ? [things[id]] : []))
}

/** The chapter a procedure is in, and its number there. */
export const chapterOf = (handbook: Handbook, procedure: Id): { id: Id; number: [number, number] } | undefined => {
  for (const [c, chapter] of handbook.pnp.chapters.entries()) {
    const index = chapter.procedures.indexOf(procedure)
    if (index >= 0) return { id: chapter.id, number: [c + 1, index + 1] }
  }
  return undefined
}

/** Every procedure with a step that turns on a policy. */
export const usesOf = (handbook: Handbook, policy: Id): { procedure: Id; step: Id }[] =>
  Object.values(handbook.procedures).flatMap((procedure) =>
    procedure.steps
      .filter((step) => step.policies.some((used) => used.policy === policy))
      .map((step) => ({ procedure: procedure.id, step: step.id }))
  )
