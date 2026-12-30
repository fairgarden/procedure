import { withoutBindings } from './bindings.ts'
import { fiscalYearBelow } from './budget.ts'
import { digestOf } from './files.ts'
import { regularMeetingsOf } from './meeting-days.ts'
import { reportDatesOf } from './report-dates.ts'
import { decides, Handbook, idFrom, policiesIn, type Article, type Chapter, type Id, type Origin, type Part, type Passage, type Policy, type Procedure } from './model.ts'

/**
 * Rules that come from another organization. There are two ways they do, and
 * they are not alike:
 *
 * - A **previous** group's documents are taken over. They are this
 *   organization's from then on, to change like its own, and only remember
 *   where they came from.
 * - A **parent** organization's are followed. They stay the parent's: this one
 *   can use them in its procedures and add rules of its own beside them, and
 *   cannot change what they say. When the parent adopts a newer version, that
 *   takes the place of the one before, here as any other change: in a draft,
 *   which the group adopts.
 *
 * A rule of a parent's P&P can be made one's own, since how things are done is
 * each group's to say. One of its bylaws cannot.
 */

/** What another organization's documents are sent as: what `GET /handbooks/{version}` answers. */
export interface Sent {
  name: string
  version?: number
  handbook: Handbook
}

export class UnreadableError extends Error {
  constructor(cause?: unknown) {
    super('These are not documents this can read', { cause })
    this.name = 'UnreadableError'
  }
}

/** Read what was sent. Anything that is not whole documents of this kind is refused. */
export const readSent = (text: string): Sent => {
  let given: { kind?: unknown; metadata?: { version?: unknown }; spec?: unknown }
  try {
    given = JSON.parse(text)
  } catch (error) {
    throw new UnreadableError(error)
  }
  if (!given || typeof given !== 'object' || given.kind !== 'Handbook' || !given.spec || typeof given.spec !== 'object') throw new UnreadableError()
  // From a release before there were any of these.
  const read = Handbook.safeParse({ positions: {}, affiliations: {}, affiliates: {}, origins: {}, ...given.spec })
  if (!read.success) throw new UnreadableError(read.error)
  const version = given.metadata?.version
  const name = read.data.organization.name
  if (!name) throw new UnreadableError()
  return { name, handbook: read.data, ...(typeof version === 'number' && Number.isSafeInteger(version) && version > 0 ? { version } : {}) }
}

/*
 * What is held, and whether it still is as it came.
 */

type Held = { kind: 'policies' | 'procedures' | 'articles' | 'chapters'; id: Id }

const thingIn = (handbook: Handbook, { kind, id }: Held): Policy | Procedure | Article | Chapter | undefined => {
  if (kind === 'articles') return handbook.bylaws.articles.find((article) => article.id === id)
  if (kind === 'chapters') return handbook.pnp.chapters.find((chapter) => chapter.id === id)
  return Object.hasOwn(handbook[kind], id) ? handbook[kind][id] : undefined
}

const keyOf = ({ kind, id }: Held) => `${kind}/${id}`
const heldIn = (key: string): Held => {
  const [kind, id] = key.split('/') as [Held['kind'], Id]
  return { kind, id }
}

/** The parent whose thing this is, and that it is not this organization's to change. */
export const holderOf = (handbook: Handbook, held: Held): Origin | undefined =>
  Object.values(handbook.origins).find(({ kind, holds }) => kind === 'parent' && holds && Object.hasOwn(holds, keyOf(held)))

/** Whatever of a parent's is gone, or no longer says what it did when it came. */
export const changedFrom = (handbook: Handbook, { holds = {} }: Origin): Held[] =>
  Object.entries(holds).flatMap(([key, digest]) => {
    const held = heldIn(key)
    const thing = thingIn(handbook, held)
    return thing && digestOf(thing) === digest ? [] : [held]
  })

/*
 * Taking over, following, and letting go.
 */

const originId = (handbook: Handbook, name: string): Id => {
  const known = Object.values(handbook.origins).find((origin) => origin.name === name)
  return known?.id ?? idFrom(name, Object.keys(handbook.origins), 'origin')
}

/** Every policy a procedure's steps turn on, under new names. */
/** Its facts, answered by the parent's own policies and not by one of this group's that has the same name. */
const answeredByTheirs = (policy: Policy, names: Map<Id, Id>): Policy =>
  decides(policy)
    ? { ...policy, facts: policy.facts.map((fact) => (fact.type === 'yes-no' && fact.policy ? { ...fact, policy: names.get(fact.policy) ?? fact.policy } : fact)) }
    : policy

const renamed = (procedure: Procedure, names: Map<Id, Id>): Procedure => ({
  ...procedure,
  steps: procedure.steps.map((step) => ({ ...step, policies: step.policies.map((used) => ({ ...used, policy: names.get(used.policy) ?? used.policy })) })),
})

/**
 * Take over a previous group's documents: all of them, this organization's
 * from here on. What it has already under the same name stays as it is.
 */
export const takeOver = (handbook: Handbook, { name, version, handbook: theirs }: Sent): void => {
  const from = originId(handbook, name)
  handbook.origins[from] = { id: from, name, kind: 'previous', ...(version ? { version } : {}) }
  const blank = handbook.bylaws.articles.length === 0
  // Nothing of theirs is put in what the repository has, which is changed there.
  const ours = (kind: 'articles' | 'chapters', id: Id) => !Object.hasOwn(handbook.repository?.holds ?? {}, `${kind}/${id}`)
  const { bylaws, pnp, policies, procedures, positions, committees, affiliations, affiliates, organization } = structuredClone(theirs)
  if (!handbook.organization.name) handbook.organization = organization
  if (blank) handbook.bylaws.changes = bylaws.changes

  const add = <T extends object>(into: Record<Id, T>, more: Record<Id, T>, mark: object = {}) => {
    const fresh = Object.keys(more).filter((id) => !Object.hasOwn(into, id))
    for (const id of fresh) into[id] = { ...more[id], ...mark }
    return new Set(fresh)
  }
  add(handbook.committees, committees)
  add(handbook.positions, positions)
  add(handbook.affiliations, affiliations)
  add(handbook.affiliates, affiliates)
  const freshPolicies = add(handbook.policies, policies, { from })
  const freshProcedures = add(handbook.procedures, procedures, { from })

  for (const article of bylaws.articles) {
    const sections = article.sections.filter(({ policy }) => !policy || freshPolicies.has(policy))
    if (sections.length === 0 && article.sections.length > 0) continue
    const there = handbook.bylaws.articles.find(({ id, title, from: theirs }) => title === article.title && (!theirs || theirs === from) && ours('articles', id))
    if (there) there.sections.push(...sections.filter(({ id }) => !there.sections.some((section) => section.id === id)))
    else handbook.bylaws.articles.push({ ...article, id: idFrom(article.id, handbook.bylaws.articles.map(({ id }) => id)), sections, from })
  }
  for (const chapter of pnp.chapters) {
    const own = { procedures: chapter.procedures.filter((id) => freshProcedures.has(id)), policies: chapter.policies.filter((id) => freshPolicies.has(id)) }
    if (own.procedures.length + own.policies.length === 0) continue
    const there = handbook.pnp.chapters.find(({ id, title }) => title === chapter.title && ours('chapters', id))
    if (there) {
      there.procedures.push(...own.procedures)
      there.policies.push(...own.policies)
    } else handbook.pnp.chapters.push({ ...chapter, ...own, id: idFrom(chapter.id, handbook.pnp.chapters.map(({ id }) => id)), from })
  }
}

/**
 * Take out what is a parent's. A step of one's own that turns on a rule of
 * theirs goes on saying so: if the rule is not coming back the checks say it
 * is gone, for somebody to settle what the step turns on now.
 */
const release = (handbook: Handbook, { holds = {} }: Origin): void => {
  handbook.bylaws.articles = handbook.bylaws.articles.filter(({ id }) => !Object.hasOwn(holds, `articles/${id}`))
  handbook.pnp.chapters = handbook.pnp.chapters.filter(({ id }) => !Object.hasOwn(holds, `chapters/${id}`))
  for (const { kind, id } of Object.keys(holds).map(heldIn)) if (kind === 'policies' || kind === 'procedures') delete handbook[kind][id]
}

/**
 * Follow a parent's bylaws and P&P, or take in a newer version of them. Each
 * thing of theirs is named for whose it is, so a group's own rule for deciding
 * and its parent's are two. Who runs the parent, and how its documents
 * change, are its own business and stay there.
 */
export const follow = (handbook: Handbook, { name, version, handbook: all }: Sent): void => {
  // Whom a parent binds, and on what terms, is said of its affiliates, which are not known here.
  const theirs = withoutBindings(all, () => false)
  const from = originId(handbook, name)
  const before = handbook.origins[from]
  const names = new Map<Id, Id>()
  const named = (id: Id) => idFrom(`${from} ${id}`, [], from)
  for (const id of Object.keys(theirs.policies)) names.set(id, named(id))
  // Its P&P rules that were made one's own stay one's own, whatever it says now.
  const kept = new Set(
    [...names.values()].filter((id) => Object.hasOwn(handbook.policies, id) && handbook.policies[id].from === from && !before?.holds?.[`policies/${id}`])
  )
  if (before?.kind === 'parent') release(handbook, before)

  const holds: Record<string, string> = {}
  const hold = (held: Held) => {
    const thing = thingIn(handbook, held)
    if (thing) holds[keyOf(held)] = digestOf(thing)
  }
  const { policies, procedures, bylaws, pnp } = structuredClone(theirs)
  // What a parent itself follows comes along as the parent's: a group has only the one above it to look to.
  for (const policy of Object.values(policies)) {
    const id = names.get(policy.id)!
    if (kept.has(id)) continue
    handbook.policies[id] = { ...answeredByTheirs(policy, names), id, from }
    hold({ kind: 'policies', id })
  }
  const procedureNames = new Map(Object.keys(procedures).map((id) => [id, named(id)]))
  for (const procedure of Object.values(procedures)) {
    const id = procedureNames.get(procedure.id)!
    handbook.procedures[id] = { ...renamed(procedure, names), id, from }
    hold({ kind: 'procedures', id })
  }
  const articles = bylaws.articles.map(
    (article): Article => ({
      ...article,
      id: named(article.id),
      sections: article.sections.map((section) => ({
        ...section,
        ...(section.policy ? { policy: names.get(section.policy) ?? section.policy } : {}),
        ...(section.also ? { also: section.also.map((policy) => names.get(policy) ?? policy) } : {}),
        ...(section.passages ? { passages: renamedPassages(section.passages, names) } : {}),
      })),
      from,
    })
  )
  // Theirs come first: a group's own bylaws are under them.
  handbook.bylaws.articles.unshift(...articles)
  for (const { id } of articles) hold({ kind: 'articles', id })
  for (const { owner: _theirs, ...chapter } of pnp.chapters) {
    const id = named(chapter.id)
    handbook.pnp.chapters.push({
      ...chapter,
      id,
      procedures: chapter.procedures.map((procedure) => procedureNames.get(procedure) ?? procedure),
      policies: chapter.policies.map((policy) => names.get(policy) ?? policy).filter((policy) => !kept.has(policy)),
      ...(chapter.parts ? { parts: renamedParts(chapter.parts, names) } : {}),
      ...(chapter.policy ? { policy: names.get(chapter.policy) ?? chapter.policy } : {}),
      ...(chapter.also ? { also: chapter.also.map((policy) => names.get(policy) ?? policy) } : {}),
      ...(chapter.passages ? { passages: renamedPassages(chapter.passages, names) } : {}),
      from,
    })
    hold({ kind: 'chapters', id })
  }
  // What it asks of its local groups, each example by the name it has here.
  const asks = theirs.checklist?.local?.map((ask) => ({
    ...ask,
    id: named(ask.id),
    ...(ask.policy ? { policy: names.get(ask.policy) } : {}),
    ...(ask.procedure ? { procedure: procedureNames.get(ask.procedure) } : {}),
  }))
  const [meetings, reports, fiscalYear] = [regularMeetingsOf(theirs), reportDatesOf(theirs), fiscalYearBelow(theirs)]
  handbook.origins[from] = { id: from, name, kind: 'parent', ...(version ? { version } : {}), holds, ...(asks?.length ? { asks } : {}), ...(meetings.length > 0 ? { meetings } : {}), ...(reports ? { reports } : {}), ...(fiscalYear ? { fiscalYear } : {}) }
}

/** Stop following a parent: what was its is gone from here, and what was made one's own stays. */
export const stopFollowing = (handbook: Handbook, id: Id): void => {
  const origin = Object.hasOwn(handbook.origins, id) ? handbook.origins[id] : undefined
  if (origin?.kind !== 'parent') return
  release(handbook, origin)
  const used = Object.values(handbook.policies).some(({ from }) => from === id)
  if (used) handbook.origins[id] = { id, name: origin.name, kind: 'previous', ...(origin.version ? { version: origin.version } : {}) }
  else delete handbook.origins[id]
}

/** The passages of some words, with the policies read from them called what they are called here. */
const renamedPassages = (passages: readonly Passage[], names: ReadonlyMap<Id, Id>): Passage[] =>
  passages.map((passage) => ({
    ...passage,
    ...(passage.policy ? { policy: names.get(passage.policy) ?? passage.policy } : {}),
    ...(passage.also ? { also: passage.also.map((policy) => names.get(policy) ?? policy) } : {}),
    ...(passage.readWith ? { readWith: passage.readWith.map((policy) => names.get(policy) ?? policy) } : {}),
  }))

/** A document's parts, with the policies read from them called what they are called here. */
const renamedParts = (parts: readonly Part[], names: ReadonlyMap<Id, Id>): Part[] =>
  parts.map((part) => ({
    ...part,
    ...(part.policy ? { policy: names.get(part.policy) ?? part.policy } : {}),
    ...(part.also ? { also: part.also.map((policy) => names.get(policy) ?? policy) } : {}),
    ...(part.passages ? { passages: renamedPassages(part.passages, names) } : {}),
    ...(part.parts ? { parts: renamedParts(part.parts, names) } : {}),
  }))

/** Whether a rule of a parent's can be made one's own: one its bylaws do not hold. */
export const canMakeOwn = (handbook: Handbook, policy: Id): boolean =>
  holderOf(handbook, { kind: 'policies', id: policy }) !== undefined &&
  !handbook.bylaws.articles.some(({ sections }) => sections.some((section) => policiesIn(section).includes(policy)))

/** Make a rule of a parent's P&P one's own, in a chapter of one's own, to change from here. */
export const makeOwn = (handbook: Handbook, policy: Id, chapter: Chapter): void => {
  const origin = holderOf(handbook, { kind: 'policies', id: policy })
  if (!origin || !canMakeOwn(handbook, policy)) return
  delete origin.holds![`policies/${policy}`]
  for (const theirs of handbook.pnp.chapters) {
    if (!theirs.policies.includes(policy)) continue
    theirs.policies = theirs.policies.filter((id) => id !== policy)
    const key = `chapters/${theirs.id}`
    if (origin.holds![key]) origin.holds![key] = digestOf(theirs)
  }
  chapter.policies.push(policy)
}

/*
 * Bylaws on paper.
 */

const ARTICLE = /^\s*(?:#+\s*)?article\s+(?:[ivxlcdm]+|\d+)\b[\s.:–—-]*(.*)$/i
const SECTION = /^\s*(?:#+\s*)?(?:section\s+[\divxlc.]+|§\s*[\d.]+|\d+\.\d+(?:\.\d+)*)\b[\s.:–—-]*(.*)$/i

/** "OFFICERS AND ELECTIONS" shouts on a page that does not. Anything with a small letter in it was meant as it is. */
const calm = (title: string): string =>
  title.length > 3 && title === title.toUpperCase() && /[A-Z]/.test(title) ? title.charAt(0) + title.slice(1).toLowerCase() : title

/** The rest of a heading's line: its title, and whatever runs on after it. */
const titled = (rest: string): { title: string; text: string } => {
  const line = rest.trim()
  // "Quorum. A third of the members…": a short title, and then the section itself.
  const [, title, text] = /^([^.:]{1,80})[.:]\s+(\S.*)$/.exec(line) ?? []
  if (title) return { title, text }
  return line.length <= 100 ? { title: line.replace(/[.:]$/, ''), text: '' } : { title: '', text: line }
}

/**
 * Bylaws as they were typed or scanned, as articles and sections, by the
 * headings nearly all of them have. Words only: no rule is guessed at from
 * them. What comes before the first heading is an article of its own, so that
 * nothing is lost.
 */
export const readPasted = (text: string, taken: Iterable<Id> = []): Article[] => {
  const ids = [...taken]
  const articles: Article[] = []
  const open = (title: string): Article => {
    const article = { id: idFrom(title, ids, 'article'), title: calm(title).slice(0, 200), sections: [] }
    ids.push(article.id)
    articles.push(article)
    return article
  }
  let paragraphs: string[] = []
  const section = (title: string): Article['sections'][number] => {
    const article = articles.at(-1) ?? open('')
    const made = { id: idFrom(title || article.title, article.sections.map(({ id }) => id), 'section'), title: calm(title || article.title).slice(0, 200) }
    article.sections.push(made)
    return made
  }
  let current: Article['sections'][number] | undefined
  const finish = () => {
    const words = paragraphs.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    paragraphs = []
    if (!words) return
    // More than one section can hold goes on in the next.
    for (let at = 0; at < words.length; at += 8000) {
      const into = at === 0 && current ? current : section(current?.title ?? '')
      into.text = words.slice(at, at + 8000).trim()
    }
  }
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const [article, part] = [ARTICLE.exec(line), SECTION.exec(line)]
    if (article) {
      finish()
      current = undefined
      open(titled(article[1]).title || line.trim())
      const { text: rest } = titled(article[1])
      if (rest) paragraphs.push(rest)
    } else if (part) {
      finish()
      const { title, text: rest } = titled(part[1])
      current = section(title)
      if (rest) paragraphs.push(rest)
    } else {
      paragraphs.push(line.trimEnd())
    }
  }
  finish()
  for (const article of articles) {
    article.title ||= article.sections[0]?.title || 'Preamble'
    for (const part of article.sections) part.title ||= article.title
  }
  return articles.filter(({ sections }) => sections.length > 0).slice(0, 60)
}
