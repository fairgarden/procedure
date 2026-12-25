'use client'

import { TableOfContents, useActiveHeading, type TableOfContentsItem } from '@fairgarden/design/navigation/table-of-contents'
import styles from './contents.module.css'

/**
 * A document's contents, in the frame, with the part in view marked: beside
 * the document where there is room for a column, or else one line over it that
 * opens the list. Nothing at all for a document nobody has written.
 */
export function Contents({ items, label }: { items: readonly TableOfContentsItem[]; label: string }) {
  const active = useActiveHeading(items.map(({ id }) => id))
  return <TableOfContents items={items} activeId={active} label={label} />
}

/** The line that opens the list, over one of several documents on a page rather than in the frame; or, without JavaScript, the list itself. */
export function ContentsOver({ items, label }: { items: readonly TableOfContentsItem[]; label: string }) {
  const active = useActiveHeading(items.map(({ id }) => id))
  return (
    <>
      <TableOfContents kind="bar" items={items} activeId={active} label={label} className={styles.bar} />
      <noscript>
        <TableOfContents items={items} label={label} />
      </noscript>
    </>
  )
}
