import { LocaleDrafts as LocaleStart } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { ItemBody } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ItemBody'
import { settleItem } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { listedIn } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { baseHandbook } from '@fairgarden/procedure/lib/drafts'
import { itemIn, untouched } from '@fairgarden/procedure/lib/handbook/checklist'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<DraftParams & { item: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Checklist.text() }
}

/** One item of a draft's checklist. */
export default async function ItemPage({ params, searchParams }: Props) {
  const { item: id } = await params
  const { site, place, draft, handbook } = await editorOf({ params, searchParams }, `/checklist/${encodeURIComponent(id)}`)
  const item = itemIn(handbook, id) ?? notFound()
  // Untouched so far of what is in force: they are here to change it, rather than to see it done.
  const toChange = untouched(handbook, await baseHandbook(draft), item)
  // The rest of its milestone, and no further: a draft takes on one at most.
  const listed = listedIn(handbook, draft.id).filter((other) => other.item.milestone === item.milestone)
  const index = listed.findIndex((other) => other.item.id === item.id)
  // On from here, and round again to one that was passed over. Not from one they came to change: that is all there was to do.
  const goesOn = draft.base === null || draft.kind === 'checklist'
  const next = goesOn && [...listed.slice(index + 1), ...listed.slice(0, index)].find(({ standing }) => standing === 'open')

  return (
    <Page trail={trailOf(draft, { label: <Locale.Checklist />, href: `/drafts/${draft.id}/checklist` })} title={item.title} lede={item.asks}>
      {item.from ? (
        <Note>
          <LocaleStart.ChecklistAsked name={item.from.name} />
        </Note>
      ) : null}
      <ItemBody
        site={site}
        handbook={handbook}
        item={item}
        place={place}
        draft={draft.id}
        toChange={toChange}
        action={settleItem.bind(null, place, draft.id, item.id)}
        next={next ? { title: next.item.title, href: next.href } : undefined}
      />
    </Page>
  )
}
