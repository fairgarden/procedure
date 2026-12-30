import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { saveOutline } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { onlyThere, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { OutlineEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/OutlineEditor'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Outline.text() }
}

/** How the P&P is laid out, and which committee looks after each part. */
export default async function OutlinePage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/outline')
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.Outline />} lede={<LocaleDrafts.OutlineLede />}>
      {handbook.pnp.chapters.some(({ id }) => onlyThere(handbook, { kind: 'chapters', id })) ? (
        <Note>
          <LocaleDrafts.RepositoryChapters />
        </Note>
      ) : null}
      <OutlineEditor
        handbook={{ ...handbook, pnp: { ...handbook.pnp, chapters: handbook.pnp.chapters.filter(({ id }) => !isFixed(handbook, { kind: 'chapters', id })) } }}
        naming={!isFixed(handbook, 'organization')}
        changing={!isFixed(handbook, 'pnp/changes')}
        timeZones={Intl.supportedValuesOf('timeZone')}
        action={saveOutline.bind(null, place, draft.id)} seen={digestOf(handbook.pnp.chapters)} />
    </Page>
  )
}
