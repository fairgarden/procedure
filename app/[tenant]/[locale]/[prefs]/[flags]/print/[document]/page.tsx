import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { draftHandbook, findDraft, inForce, versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { BylawsDocument, Contents, ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { PrintButton } from '@fairgarden/procedure/lib/ui/PrintButton'
import { readerOf } from '@fairgarden/procedure/lib/viewer'
import styles from './print.module.css'

const DOCUMENTS = ['bylaws', 'procedures', 'all'] as const
type Printed = (typeof DOCUMENTS)[number]

interface Props {
  params: Promise<{ tenant: string; locale: string; document: string }>
  searchParams: Promise<{ draft?: string; version?: string }>
}

const documentIn = (value: string): Printed => DOCUMENTS.find((document) => document === value) ?? notFound()

/** What a browser names the PDF it saves. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const document = documentIn((await params).document)
  return { title: await (document === 'bylaws' ? Locale.Bylaws : Locale.PoliciesAndProcedures).text() }
}

function Titled({ document, handbook, children }: { document: 'bylaws' | 'procedures'; handbook: Handbook; children: React.ReactNode }) {
  const { name } = handbook.organization
  return (
    <article className={styles.document}>
      <header className={styles.header}>
        <h1 id={`title-${document}`} className={type.typeDisplay}>
          {document === 'bylaws' ? (
            name ? <Locale.BylawsOf organization={name} /> : <Locale.Bylaws />
          ) : name ? (
            <Locale.PoliciesAndProceduresOf organization={name} />
          ) : (
            <Locale.PoliciesAndProcedures />
          )}
        </h1>
        <p className={type.typeLead}>{children}</p>
      </header>
      <Contents handbook={handbook} document={document} titledBy={`title-${document}`} />
      {document === 'bylaws' ? <BylawsDocument handbook={handbook} /> : <ProceduresDocument handbook={handbook} />}
    </article>
  )
}

/**
 * The bylaws, the P&P, or both, those there are, for paper: what is in force, a version that
 * was, or a draft, which says on every copy that it is one.
 */
export default async function PrintPage({ params, searchParams }: Props) {
  const document = documentIn((await params).document)
  const { draft: draftId, version } = await searchParams
  const query = new URLSearchParams({ ...(draftId ? { draft: draftId } : {}), ...(version ? { version } : {}) })
  const { site } = await readerOf(params, `/print/${document}${query.size ? `?${query}` : ''}`)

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
      {document === 'procedures' || (document === 'all' && handbook.bylaws.articles.length === 0) ? null : (
        <Titled document="bylaws" handbook={handbook}>
          {standing}
        </Titled>
      )}
      {document === 'bylaws' || (document === 'all' && handbook.pnp.chapters.length === 0) ? null : (
        <Titled document="procedures" handbook={handbook}>
          {standing}
        </Titled>
      )}
    </div>
  )
}
