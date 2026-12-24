import type { TableOfContentsItem } from '@fairgarden/design/navigation/table-of-contents'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { headingsIn, type Heading } from '@fairgarden/procedure/lib/handbook/contents'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'

const NAMED: Record<NonNullable<Heading['named']>, () => Promise<string>> = {
  who: () => Locale.WhoDoesWhat.text(),
  affiliates: () => Locale.Affiliates.text(),
  'bylaws-change': () => Locale.HowBylawsChange.text(),
  'pnp-change': () => Locale.HowPnpChanges.text(),
}

/** A document's headings, each in the words it is listed by. */
export const contentsOf = async (handbook: Handbook, document: 'bylaws' | 'procedures'): Promise<{ items: TableOfContentsItem[]; label: string }> => {
  const part = document === 'bylaws' ? Locale.ArticleNumber : Locale.ChapterNumber
  const items = await Promise.all(
    headingsIn(handbook, document).map(async ({ id, level, title, named, number }) => {
      const called = named ? await NAMED[named]() : (title ?? '')
      return { id, level, title: [number && (level === 2 ? await part.text({ number: Number(number) }) : number), called].filter(Boolean).join(' ') }
    })
  )
  return { items, label: await Locale.Contents.text() }
}
