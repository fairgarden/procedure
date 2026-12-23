import type { ReactNode } from 'react'
import {
  IndexRow,
  IndexRowDek,
  IndexRowMeta,
  IndexRows,
  IndexRowsList,
  IndexRowTitle,
  IndexRowTitleLink,
} from '@fairgarden/design/content/index-rows'
import { Link } from '@fairgarden/procedure/lib/link'

/** A page's own list of things to open. Inside something with a title of its own, `Items` is. */
export function Rows({ children }: { children: ReactNode }) {
  return (
    <IndexRows kind="article" render={<div />}>
      <IndexRowsList>{children}</IndexRowsList>
    </IndexRows>
  )
}

export function Row({
  href,
  title,
  meta,
  level = 3,
  block = false,
  children,
}: {
  /** Left out where there is nothing more to open. */
  href?: string
  title: ReactNode
  meta?: ReactNode
  level?: 2 | 3
  /** What is said of it holds more than words in a line, such as something that folds open: a paragraph cannot. */
  block?: boolean
  children?: ReactNode
}) {
  return (
    <IndexRow>
      <IndexRowTitle render={level === 2 ? <h2 /> : <h3 />}>
        {href === undefined ? title : <IndexRowTitleLink render={<Link href={href} />}>{title}</IndexRowTitleLink>}
      </IndexRowTitle>
      {children ? <IndexRowDek render={block ? <div /> : undefined}>{children}</IndexRowDek> : null}
      {meta ? <IndexRowMeta>{meta}</IndexRowMeta> : null}
    </IndexRow>
  )
}
