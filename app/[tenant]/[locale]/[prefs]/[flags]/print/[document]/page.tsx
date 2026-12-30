import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { BylawsDocument, ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { printedAt, type PrintProps } from '../_ui/Printed'
import { PrintedContents } from '../_ui/PrintedContents'
import { PrintPage, Titled } from '../_ui/PrintPage'

const DOCUMENTS = ['bylaws', 'procedures', 'all'] as const
type Printed = (typeof DOCUMENTS)[number]
type Props = PrintProps<{ document: string }>

const documentIn = (value: string): Printed => DOCUMENTS.find((document) => document === value) ?? notFound()

/** What a browser names the PDF it saves. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const document = documentIn((await params).document)
  return { title: await (document === 'bylaws' ? Locale.Bylaws : Locale.PoliciesAndProcedures).text() }
}

function TitleOf({ document, handbook }: { document: 'bylaws' | 'procedures'; handbook: Handbook }) {
  const { name } = handbook.organization
  if (document === 'bylaws') return name ? <Locale.BylawsOf organization={name} /> : <Locale.Bylaws />
  return name ? <Locale.PoliciesAndProceduresOf organization={name} /> : <Locale.PoliciesAndProcedures />
}

/** The bylaws, the P&P, or both, those there are, for paper. */
export default async function PrintDocumentPage({ params, searchParams }: Props) {
  const document = documentIn((await params).document)
  const { handbook, standing, back } = await printedAt({ params, searchParams }, document)
  return (
    <PrintPage back={back}>
      {document === 'procedures' || (document === 'all' && handbook.bylaws.articles.length === 0) ? null : (
        <Titled id="title-bylaws" title={<TitleOf document="bylaws" handbook={handbook} />} standing={standing}>
          <PrintedContents handbook={handbook} document="bylaws" titledBy="title-bylaws" />
          <BylawsDocument handbook={handbook} />
        </Titled>
      )}
      {document === 'bylaws' || (document === 'all' && handbook.pnp.chapters.length === 0) ? null : (
        <Titled id="title-procedures" title={<TitleOf document="procedures" handbook={handbook} />} standing={standing}>
          <PrintedContents handbook={handbook} document="procedures" titledBy="title-procedures" />
          <ProceduresDocument handbook={handbook} />
        </Titled>
      )}
    </PrintPage>
  )
}
