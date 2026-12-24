import { changesBetween } from '@fairgarden/procedure/lib/handbook/changes'
import { canonical, type ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import { policiesHeld, policiesIn, type Handbook, type Id, type Section } from '@fairgarden/procedure/lib/handbook/model'
import { inOrder } from '@fairgarden/procedure/lib/handbook/placement'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { sectionPlace } from './places'

/** One thing in a draft's documents: a folder of others, or where one is read and changed. */
export interface Held {
  id: string
  /** What it is called; empty for one that nobody has named yet. */
  title: string
  /** Where it is changed, after the draft's own address. */
  at?: string
  /** New in this draft, or changed in it. */
  change?: ChangeKind
  holds?: Held[]
}

export interface Contents {
  bylaws: Held[]
  procedures: Held[]
  /** What no section and no chapter has: said, since it is printed nowhere. */
  loose: Held[]
}

/**
 * Everything a draft holds, as its documents have it: the articles with their
 * sections, and the chapters with their procedures and rules. `before` is what
 * it started from, and nothing where nothing was in force: all of it is new
 * then, and saying so of each says nothing.
 */
export const contentsOf = (handbook: Handbook, before?: Handbook): Contents => {
  const changes = new Map((before ? changesBetween(before, handbook) : []).map(({ path, change }) => [path, change]))
  const seen = new Set<string>()

  const thing = (kind: 'policies' | 'procedures') => (id: Id): Held[] => {
    if (!Object.hasOwn(handbook[kind], id)) return []
    seen.add(`${kind}/${id}`)
    return [{ id: `${kind}/${id}`, title: handbook[kind][id].title || id, at: `${kind}/${id}`, change: changes.get(`${kind}/${id}.json`) }]
  }
  const was = new Map((before?.bylaws.articles ?? []).flatMap((article) => article.sections.map((section) => [`${article.id}/${section.id}`, section] as const)))
  const changeOf = (article: Id, section: Section): ChangeKind | undefined => {
    if (!before) return undefined
    const old = was.get(`${article}/${section.id}`)
    return !old ? 'added' : canonical(old) === canonical(section) ? undefined : 'changed'
  }

  const bylaws = handbook.bylaws.articles.map((article) => {
    const fixed = isFixed(handbook, { kind: 'articles', id: article.id })
    return {
      id: `articles/${article.id}`,
      title: article.title,
      // With nothing in it yet, it is where something is put in it.
      at: article.sections.length === 0 ? 'bylaws' : undefined,
      holds: article.sections.map((section): Held => {
        const own = { id: `sections/${article.id}/${section.id}`, title: section.title, change: changeOf(article.id, section) }
        const rules = policiesIn(section).flatMap(thing('policies'))
        // Its rule is what it says, where it has no words of its own.
        if (rules.length === 1 && section.text === undefined) return { ...own, title: section.title || rules[0].title, at: rules[0].at, change: own.change ?? rules[0].change }
        // Another organization's, or the repository's, is on that page to read, and not to change.
        return { ...own, at: fixed ? 'bylaws' : `bylaws#${sectionPlace(article.id, section.id)}`, ...(rules.length > 0 ? { holds: rules } : {}) }
      }),
    }
  })
  const procedures = handbook.pnp.chapters.map((chapter) => {
    const holds = [...chapter.procedures.flatMap(thing('procedures')), ...policiesHeld(chapter).flatMap(thing('policies'))]
    return { id: `chapters/${chapter.id}`, title: chapter.title, at: holds.length === 0 ? 'outline' : undefined, holds }
  })
  const loose = (['procedures', 'policies'] as const).flatMap((kind) => inOrder(handbook, kind).flatMap(({ id }) => (seen.has(`${kind}/${id}`) ? [] : thing(kind)(id))))
  return { bylaws, procedures, loose }
}
