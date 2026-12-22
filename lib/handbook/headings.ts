import { headingsOf, partsOf, type Handbook } from './model.ts'

/**
 * The documents' headings, by the names that things are set in, or bound to, by
 * (see `SetIn` and `BoundTo` in `model.ts`): what each is called, and where it is read.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

/** Every heading that something can be set in, by how `setIn` names it, with the headings above it: "Members: Membership". */
export const headingTitles = (handbook: Handbook): Map<string, string> => {
  const known = headingsOf(handbook)
  const titles = [
    ...handbook.bylaws.articles.flatMap((article) =>
      article.sections.map((section) => [`bylaws/${article.id}/${section.id}`, [article.title, section.title || (section.policy && handbook.policies[section.policy]?.title)]] as const)
    ),
    ...handbook.pnp.chapters.flatMap((chapter) => [
      [`pnp/${chapter.id}`, [chapter.title]] as const,
      ...partsOf(chapter).map(({ part, above }) => [['pnp', chapter.id, ...above.map(({ id }) => id), part.id].join('/'), [chapter.title, ...above.map(({ title }) => title), part.title]] as const),
    ]),
  ]
  return new Map(titles.flatMap(([where, words]) => (known.has(where) ? [[where, words.filter(Boolean).join(': ')]] : [])))
}

/** Where on the page of a document the words something is set in are: `/bylaws#article-members-membership`. See `Documents.tsx`. */
export const hrefOfHeading = (where: string): string => {
  const [document, ...rest] = where.split('/')
  return document === 'bylaws' ? `/bylaws#article-${rest.join('-')}` : `/procedures#chapter-${rest.join('-')}`
}
