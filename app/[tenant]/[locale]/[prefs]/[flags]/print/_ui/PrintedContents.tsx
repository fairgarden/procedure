import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { anchor } from '@fairgarden/procedure/lib/handbook/contents'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import styles from './print.module.css'

/**
 * Every article, or every chapter and its procedures, at the front of a
 * document for paper. The design system's Table of Contents is for finding the
 * way on a screen, and is on none. `titledBy` is the title of what it is of,
 * since a page can have both.
 */
export function PrintedContents({ handbook, document, titledBy }: { handbook: Handbook; document: 'bylaws' | 'procedures'; titledBy: string }) {
  if ((document === 'bylaws' ? handbook.bylaws.articles : handbook.pnp.chapters).length === 0) return null
  return (
    <nav className={styles.contents} aria-labelledby={`contents-${document} ${titledBy}`}>
      <h2 id={`contents-${document}`} className={type.typeFieldLabel}>
        <Locale.Contents />
      </h2>
      <ol>
        {document === 'bylaws'
          ? handbook.bylaws.articles.map((article, a) => (
              <li key={article.id}>
                <a href={`#${anchor('article', article.id)}`}>
                  <Locale.ArticleNumber number={a + 1} /> {article.title}
                </a>
              </li>
            ))
          : handbook.pnp.chapters.map((chapter, c) => (
              <li key={chapter.id}>
                <a href={`#${anchor('chapter', chapter.id)}`}>
                  <Locale.ChapterNumber number={c + 1} /> {chapter.title}
                </a>
                <ol>
                  {chapter.procedures.map((id) => (
                    <li key={id}>
                      <a href={`#${anchor('procedure', id)}`}>{handbook.procedures[id]?.title}</a>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
      </ol>
    </nav>
  )
}
