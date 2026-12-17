import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { ItemBody } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ItemBody'
import { settleItem } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { listedIn } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { itemIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'

type Props = { params: Promise<DraftParams & { item: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** One item of a draft's checklist. */
export default async function ItemPage({ params }: Props) {
  const { item: id } = await params
  const { place, draft, handbook } = await editorOf(params, `/checklist/${encodeURIComponent(id)}`)
  const item = itemIn(handbook, id) ?? notFound()
  const listed = listedIn(handbook, draft.id)
  const index = listed.findIndex((other) => other.item.id === item.id)
  // On from here, and round again to one that was passed over.
  const next = [...listed.slice(index + 1), ...listed.slice(0, index)].find(({ standing }) => standing === 'open')

  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={item.title} lede={item.asks}>
      {item.from ? (
        <Note>
          <Locale.ChecklistAsked name={item.from.name} />
        </Note>
      ) : null}
      <ItemBody
        handbook={handbook}
        item={item}
        draft={draft.id}
        action={settleItem.bind(null, place, draft.id, item.id)}
        next={next && { title: next.item.title, href: next.href }}
      />
    </Page>
  )
}
