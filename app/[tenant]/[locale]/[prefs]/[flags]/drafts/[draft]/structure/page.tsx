import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { clashesIn } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { StructureEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/StructureEditor'
import { saveStructure } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { structureIn } from '@fairgarden/procedure/lib/forms/outline'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { onlyThere } from '@fairgarden/procedure/lib/handbook/repository'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Structure.text() }
}

/** The positions and committees there are, apart from anybody in them. */
export default async function StructurePage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/structure')
  const kept = [
    ...Object.values(handbook.committees).flatMap(({ id, name }) => (onlyThere(handbook, { kind: 'committees', id }) ? [name] : [])),
    ...Object.values(handbook.positions).flatMap(({ id, title }) => (onlyThere(handbook, { kind: 'positions', id }) ? [title] : [])),
  ]
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.Structure />} lede={<LocaleDrafts.StructureLede />}>
      {kept.length > 0 ? (
        <Note>
          <LocaleDrafts.RepositoryStructure titles={new Intl.ListFormat(place.locale).format(kept)} />
        </Note>
      ) : null}
      <StructureEditor handbook={handbook} clashes={clashesIn(handbook)} action={saveStructure.bind(null, place, draft.id)} seen={digestOf(structureIn(handbook))} />
    </Page>
  )
}
