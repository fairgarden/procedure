import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { foundersIn } from '@fairgarden/procedure/lib/handbook/library/founding'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { ChapterDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { printedAt, type PrintProps } from '../../_ui/Printed'
import { PrintPage, Titled } from '../../_ui/PrintPage'
import styles from '../../_ui/print.module.css'

type Props = PrintProps<{ chapter: string }>

const chapterAt = async ({ params, searchParams }: Props) => {
  const { chapter: id } = await params
  const { handbook, standing, back } = await printedAt({ params, searchParams }, `chapters/${encodeURIComponent(id)}`)
  const index = handbook.pnp.chapters.findIndex((chapter) => chapter.id === id)
  if (index < 0) notFound()
  return { handbook, standing, back, chapter: handbook.pnp.chapters[index], number: index + 1 }
}

/** What a browser names the PDF it saves. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await chapterAt(props)).chapter.title }
}

/** One chapter of the P&P for paper, as a document of its own: a founding agreement with a line for each of those it names to sign. */
export default async function PrintChapterPage(props: Props) {
  const { handbook, standing, back, chapter, number } = await chapterAt(props)
  const { name } = handbook.organization
  const founders = chapter.policies.flatMap((id) => foundersIn(handbook.policies[id]))
  return (
    <PrintPage back={back}>
      <Titled id="title-chapter" title={name ? <Locale.ChapterOf organization={name} chapter={chapter.title} /> : chapter.title} standing={standing}>
        <ChapterDocument handbook={handbook} chapter={chapter} number={number} homes={homesOf(handbook)} alone />
        {founders.length > 0 ? (
          <section className={styles.signing} aria-labelledby="signing">
            <h2 id="signing" className={type.typeH2}>
              <Locale.FoundersSign />
            </h2>
            <p>
              <Locale.FoundersSignNote />
            </p>
            <ul className={styles.lines}>
              {founders.map((founder) => (
                <li key={founder} className={styles.line}>
                  <span>{founder}</span>
                  <span className={styles.date}>
                    <Locale.SignedDate />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Titled>
    </PrintPage>
  )
}
