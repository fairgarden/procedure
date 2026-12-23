import type { ReactNode } from 'react'
import { RecordHeader } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './page.module.css'

/**
 * What every page here is made of: its title, and what is under it, straight
 * on the ground. The bar over it, the sidebar and how wide it runs are the
 * frame's: see `Frame.tsx`.
 */
export function Page({
  eyebrow,
  title,
  lede,
  status,
  facts,
  wide = false,
  children,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  lede?: ReactNode
  /** Of one thing that is kept, such as a draft: where it has got to, beside its title. */
  status?: ReactNode
  /** What there is to know of it at a glance, as `RecordHeaderFact`s. */
  facts?: ReactNode
  /** An editor, with how it reads beside it. Anything else is no wider than a line of text reads well. */
  wide?: boolean
  children?: ReactNode
}) {
  return (
    <div className={wide ? styles.page : `${styles.page} ${styles.narrow}`}>
      {facts ? (
        <RecordHeader eyebrow={eyebrow} title={title} status={status} facts={facts} />
      ) : (
        <header className={styles.header}>
          {eyebrow ? <p className={type.typeEyebrow}>{eyebrow}</p> : null}
          <h1 className={type.typeH2}>{title}</h1>
          {lede ? <p className={type.typeLead}>{lede}</p> : null}
        </header>
      )}
      {children}
    </div>
  )
}

/** A titled part of a page. */
export function Section({ title, id, plain = false, children }: { title?: ReactNode; /** For a link to it. */ id?: string; /** With no rule over it: after folds, whose own last rule is right there. */ plain?: boolean; children?: ReactNode }) {
  return (
    <section className={plain ? styles.stack : styles.section} id={id}>
      {title ? <h2 className={type.typeSubhead}>{title}</h2> : null}
      {children}
    </section>
  )
}

/** Lay children out in a wrapping row, or a column: a `tight` one where they say one thing between them. */
export function Stack({
  row = false,
  tight = false,
  children,
}: {
  row?: boolean
  tight?: boolean
  children?: ReactNode
}) {
  return <div className={row ? styles.row : tight ? styles.tight : styles.stack}>{children}</div>
}

/** Small print under a form. */
export function Note({ children }: { children?: ReactNode }) {
  return <p className={`${type.typeSmall} ${styles.note}`}>{children}</p>
}
