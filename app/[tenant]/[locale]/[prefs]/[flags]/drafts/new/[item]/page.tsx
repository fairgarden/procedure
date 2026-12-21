import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { ItemBody } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ItemBody'
import { settleItem } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { isOpen, itemIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { Link } from '@fairgarden/procedure/lib/link'
import { worksOn } from '@fairgarden/procedure/lib/people'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../../../_locales'

type Props = { params: Promise<Awaited<PageProps['params']> & { item: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/**
 * One item, before there is a draft: whatever checks it off starts one. Or it
 * goes in one they are working on, where it belongs with the rest of that.
 */
export default async function NewForItemPage({ params }: Props) {
  const { item: id } = await params
  const { site, place, standing: person } = await readerOf(params, `/drafts/new/${encodeURIComponent(id)}`)
  const { handbook, drafts, listed, others } = await checklistNow(site.tenant, person)
  const item = itemIn(handbook, id) ?? notFound()
  const { standing, draft } = [...listed, ...others].find((other) => other.item.id === item.id)!
  const theirs = drafts.filter((open) => worksOn(person, open)).slice(0, 5)

  return (
    <Page
      eyebrow={
        <Link href="/checklist">
          <Locale.Checklist />
        </Link>
      }
      title={item.title}
      lede={item.asks}
    >
      {item.from ? (
        <Note>
          <Locale.ChecklistAsked name={item.from.name} />
        </Note>
      ) : null}
      {draft ? (
        <Note>
          <Locale.CheckInDraft title={draft} />
        </Note>
      ) : null}
      {standing === 'drafting' || isOpen(standing) ? (
        person.drafts ? (
          <Note>
            <LocaleDrafts.ItemStartsDraft />
          </Note>
        ) : (
          <Note>
            <Locale.StartReadingNote />
          </Note>
        )
      ) : null}
      <ItemBody handbook={handbook} item={item} action={person.drafts ? settleItem.bind(null, place, null, item.id) : undefined} />
      {theirs.length > 0 ? (
        <Section title={<LocaleDrafts.ItemInDraft />}>
          <Items>
            {theirs.map(({ id: open, title }) => (
              <Item key={open} href={`/drafts/${open}/checklist/${item.id}`} title={title} />
            ))}
          </Items>
        </Section>
      ) : null}
    </Page>
  )
}
