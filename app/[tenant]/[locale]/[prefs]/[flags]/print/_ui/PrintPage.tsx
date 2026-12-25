import type { ReactNode } from 'react'
import { Skeleton } from '@fairgarden/design/feedback/skeleton'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { PrintButton } from '@fairgarden/procedure/lib/ui/PrintButton'
import styles from './print.module.css'

/** The page, with what is printed in it, and a button that is not. */
export function PrintPage({ back, waiting = false, children }: { back: ReactNode; /** There is nothing to print yet, while the page is on its way: what stands in for it says so of the button. */ waiting?: boolean; children: ReactNode }) {
  const button = (
    <PrintButton>
      <Locale.PrintPage />
    </PrintButton>
  )
  return (
    <div className={styles.page}>
      <div className={styles.back}>{back}</div>
      <div className={styles.controls}>
        {waiting ? (
          <Skeleton shape="round" width="fit-content">
            {button}
          </Skeleton>
        ) : (
          button
        )}
        <p className={`${type.typeSmall} ${styles.note}`}>
          <Locale.PrintNote />
        </p>
      </div>
      {children}
    </div>
  )
}

/** One document, under its title and what it is: in force since when, or a draft. */
export function Titled({ id, title, standing, children }: { id?: string; title: ReactNode; standing: ReactNode; children: ReactNode }) {
  return (
    <article className={styles.document}>
      <header className={styles.header}>
        <h1 id={id} className={type.typeDisplay}>
          {title}
        </h1>
        <p className={type.typeLead}>{standing}</p>
      </header>
      {children}
    </article>
  )
}
