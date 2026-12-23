import { headingsOf, partsOf, type Handbook, type Section } from './model.ts'

/**
 * The documents' headings, by the names that things are set in, or bound to, by
 * (see `SetIn` and `BoundTo` in `model.ts`): what each is called, and where it is read.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Every heading that something can be set in, by how `setIn` names it, with the headings above it: "Members: Membership". */
export const headingTitles = (handbook: Handbook): Map<string, string> => {
  const known = headingsOf(handbook)
  type Titles = readonly [string, readonly (string | undefined)[]]
  const withPassages = (at: string, words: readonly (string | undefined)[], { passages }: Pick<Section, 'passages'>): Titles[] => [[at, words], ...(passages ?? []).map(({ id, title }): Titles => [`${at}/${id}`, [...words, title]])]
  const titles: Titles[] = [
    ...handbook.bylaws.articles.flatMap((article) =>
      article.sections.flatMap((section) => withPassages(`bylaws/${article.id}/${section.id}`, [article.title, section.title || (section.policy && handbook.policies[section.policy]?.title)], section))
    ),
    ...handbook.pnp.chapters.flatMap((chapter) => [
      ...withPassages(`pnp/${chapter.id}`, [chapter.title], chapter),
      ...partsOf(chapter).flatMap(({ part, above }) => withPassages(['pnp', chapter.id, ...above.map(({ id }) => id), part.id].join('/'), [chapter.title, ...above.map(({ title }) => title), part.title], part)),
    ]),
  ]
  return new Map(titles.flatMap(([where, words]) => (known.has(where) ? [[where, words.filter(Boolean).join(': ')]] : [])))
}

/** Where on the page of a document the words something is set in are: `/bylaws#article-members-membership`. See `Documents.tsx`. */
export const hrefOfHeading = (where: string): string => {
  const [document, ...rest] = where.split('/')
  return document === 'bylaws' ? `/bylaws#article-${rest.join('-')}` : `/procedures#chapter-${rest.join('-')}`
}
