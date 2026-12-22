import { addArticle } from '../forms/outline.ts'
import { inTheirWords } from './bodies.ts'
import { isFixed } from './repository.ts'
import type { Article, Handbook } from './model.ts'

/**
 * The articles of a set of bylaws in the order they usually come, which is
 * the one Robert's Rules of Order Newly Revised has them in: what the group
 * is, who belongs, its officers, its meetings, its board, its committees, the
 * rules its meetings go by, and how all of that is changed. What a group adds
 * of its own stays where the group puts it.
 */
const ORDER = [
  'Name and purpose',
  'Membership',
  'Officers',
  'Meetings',
  'Between the members’ meetings',
  'Committees',
  'Grievances',
  'Dividing or ending the group',
  'Rules of order',
  'About these bylaws',
]

/** The group's own article of this title, put where it usually goes if there is none yet. A parent's is never written in. */
export const articleFor = (handbook: Handbook, title: string): Article => {
  const { articles } = handbook.bylaws
  const ours = (article: Article) => !isFixed(handbook, { kind: 'articles', id: article.id })
  const there = articles.find((article) => article.title === title && ours(article))
  if (there) return there
  // As this group says them: its directors’, where another has its members’. Kept under the same id whatever it is called.
  const order = inTheirWords(handbook, ORDER)
  const rank = order.indexOf(title)
  const made = addArticle(handbook, rank < 0 ? title : ORDER[rank])
  made.title = title
  const after = rank < 0 ? -1 : articles.findIndex((article) => article !== made && ours(article) && order.indexOf(article.title) > rank)
  if (after >= 0) {
    articles.pop()
    articles.splice(after, 0, made)
  }
  return made
}
