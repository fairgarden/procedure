import { MILESTONES } from '@fairgarden/procedure/lib/handbook/milestones'
import { milestoneTitle } from '@fairgarden/procedure/lib/ui/Milestones'
import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { LocalEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/LocalEditor'
import { saveLocal } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { REPLACEABLE } from '@fairgarden/procedure/lib/handbook/checklist'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Local.text() }
}

/** The checklist an organization gives the groups that follow it. */
export default async function LocalPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/local')
  // Its own rules first, since those are what it knows; a parent's are not its to pass on.
  const own = (['procedures', 'policies'] as const).flatMap((kind) =>
    Object.values(handbook[kind])
      .filter(({ id }) => !isFixed(handbook, { kind, id }))
      .map(({ id, title }) => ({ value: `${kind === 'procedures' ? 'procedure' : 'policy'}:${id}`, title }))
  )
  const examples = await Promise.all([
    ...own.map(async ({ value, title }) => ({ value, label: await LocaleDrafts.LocalExampleOurs.text({ title }) })),
    ...STARTERS.map(async ({ id, title }) => ({ value: `starter:${id}`, label: await LocaleDrafts.LocalExampleLibrary.text({ title }) })),
  ])
  // When a group comes to need each: by itself, with the rest of what is asked, a little after it starts.
  const milestones = [{ value: '', label: await LocaleDrafts.LocalMilestoneAsked.text() }, ...(await Promise.all(MILESTONES.map(async (id) => ({ value: id, label: await milestoneTitle(id, []) }))))]
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.Local />} lede={<LocaleDrafts.LocalLede />}>
      {isFixed(handbook, 'checklist/local') ? (
        <>
          <Note>
            <LocaleDrafts.RepositoryLocal />
          </Note>
          <Items>
            {handbook.checklist?.local?.map(({ id, title, asks }) => (
              <Item key={id} title={title}>
                {asks}
              </Item>
            ))}
          </Items>
        </>
      ) : (
        <LocalEditor local={handbook.checklist?.local ?? []} examples={examples} milestones={milestones} instead={REPLACEABLE.map(({ id, title }) => ({ value: id, label: title }))} action={saveLocal.bind(null, place, draft.id)} seen={digestOf(handbook.checklist?.local ?? [])} />
      )}
    </Page>
  )
}
