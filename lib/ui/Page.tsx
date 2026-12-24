import type { ReactNode } from 'react'
import { RecordHeader } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { Trail, type Crumb } from './Trail'
import styles from './page.module.css'

/**
 * What every page here is made of: its title, and what is under it, straight
 * on the ground. The bar over it, the sidebar and how wide it runs are the
 * frame's: see `Frame.tsx`.
 */
export function Page({
  trail,
  here,
  eyebrow,
  title,
  lede,
  status,
  facts,
  actions,
  tabs,
  wide = false,
  signed = false,
  children,
}: {
  /** The pages over this one, the furthest first: none for a page the sidebar lists. See `Trail`. */
  trail?: readonly Crumb[]
  /** What it is called at the end of that, where its title is what the page over it is called too. */
  here?: ReactNode
  /** What kind of thing it is, or whose: never the way back, which is `trail`. */
  eyebrow?: ReactNode
  title: ReactNode
  lede?: ReactNode
  /** Of one thing that is kept, such as a draft: where it has got to, beside its title. */
  status?: ReactNode
  /** What there is to know of it at a glance, as `RecordHeaderFact`s. */
  facts?: ReactNode
  /** With `facts`: what there is to do with it, at the end of its title's row. The one thing the page is for first. */
  actions?: ReactNode
  /** With `facts`: the list of its tabs, under its header. Their panels are the page's children, and the `Tabs` they belong to is around the whole page. */
  tabs?: ReactNode
  /** An editor, with how it reads beside it. Anything else is no wider than a line of text reads well. */
  wide?: boolean
  /** Something to sign, or to keep once it is: on paper it is only itself, and not where it was found. */
  signed?: boolean
  children?: ReactNode
}) {
  return (
    <div className={wide ? styles.page : `${styles.page} ${styles.narrow}`}>
      {facts ? (
        <RecordHeader breadcrumb={trail && trail.length > 0 ? <Trail items={trail} current={here ?? title} /> : undefined} eyebrow={eyebrow} title={title} status={status} facts={facts} actions={actions} tabs={tabs} />
      ) : (
        <header className={styles.header}>
          {trail && trail.length > 0 ? (
            <div className={signed ? styles.screen : undefined}>
              <Trail items={trail} current={here ?? title} />
            </div>
          ) : null}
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
