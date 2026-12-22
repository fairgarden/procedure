import { canonical, digestOf } from './files.ts'
import { holderOf } from './inherit.ts'
import { idFrom, partsOf, policiesIn, type Article, type Chapter, type Handbook, type Id, type Repository } from './model.ts'

/**
 * Documents an organization keeps in its repository, as the files its site is
 * built from, beside what it adopts here. Both are its own, and both are in
 * force: read as one set of documents, compiled as one policy.
 *
 * What the repository has is changed there, and arrives with the next
 * deployment. A site that can propose changes there (`pulls.ts`) lets a draft
 * make them, which `changeable` says. Otherwise nobody changes it here: a policy
 * that said one thing in the repository and another on the site would be two. So the
 * documents say which things are the repository's (`handbook.repository`),
 * each with a digest of it as it came, and an organization adds its own beside
 * them: a new article, a new chapter, a policy in it, a committee.
 *
 * A new deployment's documents take the place of the ones before, whole, and
 * what was adopted here stays beside them. Where both have the same thing, by
 * its id, the repository's is the one in force.
 */

/** The parts of the documents that there is one of. */
type One = 'organization' | 'bylaws/title' | 'bylaws/changes' | 'pnp/changes' | 'checklist/local'

const RECORDS = ['policies', 'procedures', 'committees', 'positions', 'affiliations', 'affiliates', 'origins'] as const
const KINDS = [...RECORDS, 'articles', 'chapters', 'inconsistencies'] as const
export type KeptThing = { kind: (typeof KINDS)[number]; id: Id }

const keyOf = (thing: KeptThing | One): string => (typeof thing === 'string' ? thing : `${thing.kind}/${thing.id}`)

/** Every thing there is in some documents, by the key it is held by. */
export const thingsIn = (handbook: Handbook): Map<string, unknown> => {
  const things = new Map<string, unknown>([
    ['organization', handbook.organization],
    ...(handbook.bylaws.title === undefined ? [] : [['bylaws/title', handbook.bylaws.title] as const]),
    ['bylaws/changes', handbook.bylaws.changes],
    ['pnp/changes', handbook.pnp.changes],
    ...(handbook.checklist?.local === undefined ? [] : [['checklist/local', handbook.checklist.local] as const]),
  ])
  for (const kind of RECORDS) for (const [id, thing] of Object.entries(handbook[kind])) things.set(`${kind}/${id}`, thing)
  for (const article of handbook.bylaws.articles) things.set(`articles/${article.id}`, article)
  for (const chapter of handbook.pnp.chapters) things.set(`chapters/${chapter.id}`, chapter)
  for (const inconsistency of handbook.inconsistencies ?? []) things.set(`inconsistencies/${inconsistency.id}`, inconsistency)
  return things
}

/** What a thing is called, by its key where it has no name. */
export const calledIn = (key: string, thing: unknown): string => {
  const { title, name } = (thing ?? {}) as { title?: string; name?: string }
  return title || name || key.slice(key.indexOf('/') + 1).replaceAll('-', ' ')
}

/** Whether this is kept in the organization's repository. */
export const inRepository = (handbook: Pick<Handbook, 'repository'>, thing: KeptThing | One): boolean =>
  handbook.repository !== undefined && Object.hasOwn(handbook.repository.holds, keyOf(thing))

/** Whether this is kept in the repository, and nothing here can change it. */
export const onlyThere = (handbook: Pick<Handbook, 'repository'>, thing: KeptThing | One): boolean => inRepository(handbook, thing) && !handbook.repository?.changeable

/** Whether this is not to be changed here: a parent's, or one that only the repository changes. */
export const isFixed = (handbook: Handbook, thing: KeptThing | One): boolean => {
  if (onlyThere(handbook, thing)) return true
  if (typeof thing === 'string') return false
  const { kind, id } = thing
  return (kind === 'policies' || kind === 'procedures' || kind === 'articles' || kind === 'chapters') && holderOf(handbook, { kind, id }) !== undefined
}

/** Everything the repository has that is not to be changed here, by its key: `policies/plot-fees`, `organization`. */
export const fixedHere = ({ repository }: Handbook): string[] => (repository?.changeable ? [] : Object.keys(repository?.holds ?? {}))

/** `ours`, among the articles or the chapters that are not to be changed here: after the repository's, whose own words name them by number; and where a parent's go. */
export const amongFixed = <K extends 'articles' | 'chapters'>(handbook: Handbook, kind: K, ours: readonly { articles: Article; chapters: Chapter }[K][]): { articles: Article; chapters: Chapter }[K][] => {
  type Thing = { articles: Article; chapters: Chapter }[K]
  const all = (kind === 'articles' ? handbook.bylaws.articles : handbook.pnp.chapters) as Thing[]
  // What a draft here can change is among `ours`, as anything else it changes.
  const repositorys = handbook.repository?.changeable ? [] : all.filter(({ id }) => inRepository(handbook, { kind, id }))
  const parents = all.filter(({ id }) => !repositorys.some((one) => one.id === id) && isFixed(handbook, { kind, id }))
  // A new one is named where nobody saw these: never like one of them.
  const taken = new Set([...repositorys, ...parents].map(({ id }) => id))
  const named = ours.map((one) => (taken.has(one.id) ? { ...one, id: idFrom(one.id, [...taken, ...ours.map(({ id }) => id)]) } : one))
  return kind === 'articles' ? [...parents, ...repositorys, ...named] : [...repositorys, ...named, ...parents]
}

/**
 * Changes `handbook`, as a form does that has no fields for what there is one
 * of and is not to be changed here: each is as it was.
 */
export const besideFixed = <T>(handbook: Handbook, change: () => T): T => {
  const { organization, bylaws, pnp } = structuredClone({ organization: handbook.organization, bylaws: handbook.bylaws, pnp: handbook.pnp })
  const result = change()
  if (isFixed(handbook, 'organization')) handbook.organization = organization
  if (isFixed(handbook, 'bylaws/changes')) handbook.bylaws.changes = bylaws.changes
  if (isFixed(handbook, 'pnp/changes')) handbook.pnp.changes = pnp.changes
  return result
}

/** Whether anything here was adopted on the site, beside what the repository has. */
export const hasOwnAdditions = (handbook: Handbook): boolean => [...thingsIn(handbook).keys()].some((key) => !handbook.repository || !Object.hasOwn(handbook.repository.holds, key))

/** Whatever of the repository's is gone, or no longer says what it did when it came: by its key, and what it is called. */
export const changedInRepository = (handbook: Handbook): { key: string; title: string }[] => {
  if (!handbook.repository) return []
  const things = thingsIn(handbook)
  return Object.entries(handbook.repository.holds).flatMap(([key, digest]) => {
    const thing = things.get(key)
    if (thing !== undefined && digestOf(thing) === digest) return []
    return [{ key, title: calledIn(key, thing) }]
  })
}

/** Whether what these change is the repository's to have, and so goes there: see `pulls.ts`. */
export const goesToRepository = (handbook: Handbook): boolean => handbook.repository?.changeable === true && changedInRepository(handbook).length > 0

/** The documents as they are kept: whether the repository's can be changed here, or read by anybody, is the site's to say, each time they are read. */
export const asKept = <T extends Pick<Handbook, 'repository'>>(handbook: T): T => {
  if (!handbook.repository || (handbook.repository.changeable === undefined && handbook.repository.public === undefined)) return handbook
  const { changeable: _changeable, public: _public, ...repository } = handbook.repository
  return { ...handbook, repository }
}

/** What a chapter says itself, beside what is listed in it. */
const WORDS = ['intro', 'parts', 'closing', 'policy', 'also', 'standard'] as const satisfies ReadonlyArray<keyof Chapter>

/** The documents as a deployment brings them. */
export interface FromRepository extends Pick<Repository, 'digest' | 'builtAt' | 'url'> {
  handbook: Handbook
}

/** What a deployment's documents are told apart by. */
export const repositoryDigest = (handbook: Handbook): string => digestOf(withoutRepository(handbook))

/** Those documents alone, each thing of them noted as the repository's. */
export const asRepository = ({ handbook, digest, builtAt, url }: FromRepository): Handbook => ({
  ...structuredClone(handbook),
  repository: {
    digest,
    builtAt,
    ...(url ? { url } : {}),
    holds: Object.fromEntries([...thingsIn(handbook)].map(([key, thing]) => [key, digestOf(thing)])),
  },
})

/**
 * The documents in force once a deployment's have taken the place of the
 * repository's before them, or, where a site had none, of nothing: with what
 * was adopted here beside them, in its place.
 */
export const withRepository = (current: Handbook, given: FromRepository): Handbook => {
  const theirs = asRepository(given)
  const holds = current.repository?.holds ?? {}
  const ours = structuredClone(current)
  // What the repository had, and may have no more.
  const stays = (kind: KeptThing['kind']) => (id: Id) => !Object.hasOwn(holds, `${kind}/${id}`)
  const records = Object.fromEntries(
    RECORDS.map((kind) => [kind, { ...Object.fromEntries(Object.entries(ours[kind]).filter(([id]) => stays(kind)(id))), ...theirs[kind] }])
  ) as Pick<Handbook, (typeof RECORDS)[number]>

  // A policy or a procedure is in one place: where the repository has it.
  const theirPolicies = new Set([
    ...theirs.bylaws.articles.flatMap(({ sections }) => sections.flatMap(policiesIn)),
    ...theirs.pnp.chapters.flatMap((chapter) => [...chapter.policies, ...policiesIn(chapter), ...partsOf(chapter).flatMap(({ part }) => policiesIn(part))]),
  ])
  const theirProcedures = new Set(theirs.pnp.chapters.flatMap(({ procedures }) => procedures))
  const without = {
    articles: (article: Article): Article | undefined => {
      const sections = article.sections.filter(({ policy }) => policy === undefined || !theirPolicies.has(policy))
      return sections.length === article.sections.length ? article : sections.length > 0 ? { ...article, sections } : undefined
    },
    chapters: (chapter: Chapter): Chapter | undefined => {
      const policies = chapter.policies.filter((id) => !theirPolicies.has(id))
      const procedures = chapter.procedures.filter((id) => !theirProcedures.has(id))
      if (policies.length === chapter.policies.length && procedures.length === chapter.procedures.length) return chapter
      return policies.length + procedures.length > 0 ? { ...chapter, policies, procedures } : undefined
    },
  }
  /**
   * What was adopted here, after the repository's: those say "Article 7,
   * Section 2" of one another, and go on being right. One the repository has
   * by now is the repository's; whatever else was in it stays, under another id.
   */
  const placed = <T extends Article | Chapter>(kind: 'articles' | 'chapters', mine: readonly T[], repositorys: readonly T[], rest: (one: T) => T | undefined): T[] => {
    const taken = new Set([...repositorys, ...mine].map(({ id }) => id))
    const theirIds = new Set(repositorys.map(({ id }) => id))
    const kept = mine.flatMap((one) => {
      const left = stays(kind)(one.id) ? rest(one) : undefined
      if (!left || (theirIds.has(one.id) && left === one)) return []
      if (!theirIds.has(one.id)) return [left]
      const id = idFrom(one.id, taken)
      taken.add(id)
      // The same one, and part of it went there: its words did too, and are said once.
      const there = repositorys.find((other) => other.id === one.id) as Partial<Chapter>
      const said = WORDS.filter((word) => word in left && canonical((left as Partial<Chapter>)[word]) === canonical(there[word]))
      return [{ ...(Object.fromEntries(Object.entries(left).filter(([word]) => !(said as string[]).includes(word))) as T), id }]
    })
    const parents = ({ id }: T) => holderOf(ours, { kind, id }) !== undefined
    return kind === 'articles'
      ? [...kept.filter(parents), ...repositorys, ...kept.filter((one) => !parents(one))]
      : [...repositorys, ...kept]
  }
  const articles = placed('articles', ours.bylaws.articles, theirs.bylaws.articles, without.articles)
  const chapters = placed('chapters', ours.pnp.chapters, theirs.pnp.chapters, without.chapters)
  const noted = theirs.inconsistencies ?? []
  const inconsistencies = [...noted, ...(ours.inconsistencies ?? []).filter(({ id }) => stays('inconsistencies')(id) && !noted.some((one) => one.id === id))]

  // What the checklist says, thing by thing: a group puts an item aside here whatever the repository says of the others.
  const because = { ...ours.checklist?.because, ...theirs.checklist?.because }
  const unneeded = [...new Set([...(theirs.checklist?.unneeded ?? []), ...(ours.checklist?.unneeded ?? [])])]
  // What it asked its local groups in the repository, and does no more, is gone from there.
  const { local, ...said } = ours.checklist ?? {}
  const checklist =
    ours.checklist || theirs.checklist
      ? {
          ...said,
          ...(local && !Object.hasOwn(holds, 'checklist/local') ? { local } : {}),
          ...theirs.checklist,
          ...(unneeded.length > 0 ? { unneeded } : {}),
          ...(Object.keys(because).length > 0 ? { because } : {}),
        }
      : undefined
  const beside = <T>(mine: Record<string, T> | undefined, repositorys: Record<string, T> | undefined) =>
    mine || repositorys ? { ...mine, ...repositorys } : undefined
  const [answers, written] = [beside(ours.answers, theirs.answers), beside(ours.written, theirs.written)]

  return {
    organization: theirs.organization,
    bylaws: { ...(theirs.bylaws.title === undefined ? {} : { title: theirs.bylaws.title }), articles, changes: theirs.bylaws.changes },
    pnp: { chapters, changes: theirs.pnp.changes },
    ...records,
    ...(checklist ? { checklist } : {}),
    ...(inconsistencies.length > 0 ? { inconsistencies } : {}),
    ...(answers ? { answers } : {}),
    ...(written ? { written } : {}),
    repository: theirs.repository,
  }
}

/**
 * The documents of a site whose deployment no longer brings any: as they
 * were, and the site's own from here on, to change like the rest.
 */
export const withoutRepository = ({ repository: _gone, ...handbook }: Handbook): Handbook => handbook

/**
 * Take a draft's changes to the repository's things back out: each is `now`'s
 * again. For bringing a draft up to date where nobody can change them here, so
 * that nobody is asked to settle something that is not theirs to settle.
 */
export const asInRepository = (handbook: Handbook, now: Handbook): Handbook => {
  if (!now.repository) return withoutRepository(handbook)
  const { digest, builtAt, url, holds } = now.repository
  const has = (kind: KeptThing['kind']) => (id: Id) => Object.hasOwn(holds, `${kind}/${id}`)
  // What they put aside, and were answered, is the draft's to say.
  const { repository: _repository, checklist, answers: _answers, written: _written, inconsistencies = [], ...rest } = structuredClone(now)
  const alone: Handbook = {
    ...rest,
    ...(checklist?.local && Object.hasOwn(holds, 'checklist/local') ? { checklist: { local: checklist.local } } : {}),
    bylaws: { ...rest.bylaws, articles: rest.bylaws.articles.filter(({ id }) => has('articles')(id)) },
    pnp: { ...rest.pnp, chapters: rest.pnp.chapters.filter(({ id }) => has('chapters')(id)) },
    ...(Object.fromEntries(RECORDS.map((kind) => [kind, Object.fromEntries(Object.entries(rest[kind]).filter(([id]) => has(kind)(id)))])) as Pick<Handbook, (typeof RECORDS)[number]>),
    inconsistencies: inconsistencies.filter(({ id }) => has('inconsistencies')(id)),
  }
  return withRepository(handbook, { handbook: alone, digest, builtAt, ...(url ? { url } : {}) })
}
