import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { ItemBody } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ItemBody'
import { settleItem } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { askedFor, isOpen, itemIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { worksOn } from '@fairgarden/procedure/lib/people'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from '../../../_locales'

type Props = PageProps<{ item: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/**
 * One item, before there is a draft: whatever checks it off starts one. Or it
 * goes in one they are working on, where it belongs with the rest of that.
 */
export default async function NewForItemPage({ params, searchParams }: Props) {
  const { item: id } = await params
  const { site, place, standing: person } = await readerOf({ params, searchParams }, `/drafts/new/${encodeURIComponent(id)}`)
  const { handbook, drafts, listed, others, found } = await checklistNow(site, person)
  const item = itemIn(handbook, id) ?? notFound()
  const { standing, draft } = [...listed, ...others].find((other) => other.item.id === item.id)!
  // In force, with something in it that does not go with the rest: its questions are asked again.
  const again = found.findings.some((finding) => askedFor(handbook, 'policies', finding.in) === `checklist/${item.id}`)
  const theirs = drafts.filter((open) => worksOn(person, open)).slice(0, 5)

  return (
    <Page
      trail={[{ label: <Locale.Checklist />, href: '/checklist' }]}
      title={item.title}
      lede={item.asks}
    >
      {item.from ? (
        <Note>
          <LocaleDrafts.ChecklistAsked name={item.from.name} />
        </Note>
      ) : null}
      {draft ? (
        <Note>
          <Locale.CheckInDraft title={draft} />
        </Note>
      ) : null}
      {standing === 'drafting' || isOpen(standing) || again ? (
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
      <ItemBody site={site} handbook={handbook} item={item} place={place} action={person.drafts ? settleItem.bind(null, place, null, item.id) : undefined} />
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
