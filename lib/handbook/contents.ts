import type { Handbook, Id } from './model.ts'

/** What a part of a document is gone to by, on the page it is read on: `policy-spending`. */
export const anchor = (kind: string, id: Id): string => `${kind}-${id.replaceAll('_', '-')}`

/** The parts whose names are this app's words rather than the organization's. */
export type Named = 'who' | 'affiliates' | 'bylaws-change' | 'pnp-change'

/** One heading of a document, as its contents list has it. */
export interface Heading {
  /** The part's own, on the page: see `Documents.tsx`, which is where each is. */
  id: string
  /** An article or a chapter; or something in one. */
  level: 2 | 3
  /** What the organization calls it. */
  title?: string
  /** What it is, where this app has the word for it. */
  named?: Named
  /** An article's or a chapter's number, or "2.3" for a section: said before its title. A procedure and a policy can have the same one, and go by their titles alone. */
  number?: string
}

/**
 * A document's headings, in the order it prints them: its articles or
 * chapters, and under each its sections, or its parts, its procedures and its
 * policies. A part's own parts are left out: whoever is there is there already.
 */
export const headingsIn = (handbook: Pick<Handbook, 'bylaws' | 'pnp' | 'policies' | 'procedures' | 'positions' | 'committees' | 'affiliates'>, document: 'bylaws' | 'procedures'): Heading[] => {
  if (document === 'bylaws') {
    const { articles } = handbook.bylaws
    if (articles.length === 0) return []
    return [
      ...articles.flatMap((article, a): Heading[] => [
        { id: anchor('article', article.id), level: 2, title: article.title, number: String(a + 1) },
        ...article.sections.map((section, s): Heading => ({
          id: anchor(`article-${article.id}`, section.id),
          level: 3,
          title: section.title || (section.policy && handbook.policies[section.policy]?.title) || '',
          number: `${a + 1}.${s + 1}`,
        })),
      ]),
      { id: 'bylaws-change', level: 2, named: 'bylaws-change', number: String(articles.length + 1) },
    ]
  }
  const { chapters } = handbook.pnp
  if (chapters.length === 0) return []
  const some = (things: Record<Id, unknown>) => Object.keys(things).length > 0
  return [
    ...(some(handbook.positions) || some(handbook.committees) ? [{ id: 'who-does-what', level: 2, named: 'who' } as const] : []),
    ...(some(handbook.affiliates) ? [{ id: 'affiliates', level: 2, named: 'affiliates' } as const] : []),
    ...chapters.flatMap((chapter, c): Heading[] => [
      { id: anchor('chapter', chapter.id), level: 2, title: chapter.title, number: String(c + 1) },
      ...(chapter.parts ?? []).map((part): Heading => ({ id: anchor(`chapter-${chapter.id}`, part.id), level: 3, title: part.title })),
      ...chapter.procedures.flatMap((id): Heading[] => (Object.hasOwn(handbook.procedures, id) ? [{ id: anchor('procedure', id), level: 3, title: handbook.procedures[id].title }] : [])),
      ...chapter.policies.flatMap((id): Heading[] => (Object.hasOwn(handbook.policies, id) ? [{ id: anchor('policy', id), level: 3, title: handbook.policies[id].title }] : [])),
    ]),
    { id: 'pnp-change', level: 2, named: 'pnp-change' },
  ]
}
