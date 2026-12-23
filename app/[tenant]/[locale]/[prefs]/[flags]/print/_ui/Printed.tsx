import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { draftHandbook, findDraft, inForce, versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { PrintButton } from '@fairgarden/procedure/lib/ui/PrintButton'
import { readerOf } from '@fairgarden/procedure/lib/viewer'
import styles from './print.module.css'

export interface PrintProps<Params> {
  params: Promise<{ tenant: string; locale: string } & Params>
  searchParams: Promise<{ draft?: string; version?: string }>
}

/**
 * What a page for paper is of, `path` being where it is under `/print`: what is
 * in force, a version that was, or a draft, which says on every copy that it is
 * one.
 */
export const printedAt = async (params: Promise<{ tenant: string; locale: string }>, searchParams: PrintProps<object>['searchParams'], path: string): Promise<{ handbook: Handbook; standing: ReactNode }> => {
  const { draft: draftId, version } = await searchParams
  const query = new URLSearchParams({ ...(draftId ? { draft: draftId } : {}), ...(version ? { version } : {}) })
  const { site } = await readerOf(params, `/print/${path}${query.size ? `?${query}` : ''}`)

  const draft = draftId ? await findDraft(site.tenant, draftId) : undefined
  if (draftId && !draft) notFound()
  const number = Number(version)
  if (version && !(Number.isSafeInteger(number) && number > 0 && number < 2 ** 31)) notFound()
  const found = draft
    ? { adoption: undefined, handbook: await draftHandbook(draft) }
    : version
      ? await versionOf(site.tenant, number)
      : await inForce(site.tenant)
  if (!found) notFound()
  const { adoption, handbook } = found
  const standing = draft ? (
    <>
      <strong>
        <Locale.PrintDraft />
      </strong>{' '}
      {draft.title}
    </>
  ) : adoption ? (
    <Locale.PrintAsOf number={adoption.number} date={localTo(handbook.organization, adoption.adoptedAt)} />
  ) : (
    <Locale.NotInForceYet />
  )
  return { handbook, standing }
}

/** The page, with what is printed in it, and a button that is not. */
export function PrintPage({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.controls}>
        <PrintButton>
          <Locale.PrintPage />
        </PrintButton>
        <p className={`${type.typeSmall} ${styles.note}`}>
          <Locale.PrintNote />
        </p>
      </div>
      {children}
    </div>
  )
}

/** One document, under its title and what it is: in force since when, or a draft. */
export function Titled({ id, title, standing, children }: { id: string; title: ReactNode; standing: ReactNode; children: ReactNode }) {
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
