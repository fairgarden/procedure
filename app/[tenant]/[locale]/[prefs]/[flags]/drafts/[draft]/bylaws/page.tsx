import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { saveBylaws } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { inOrder } from '@fairgarden/procedure/lib/handbook/placement'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { onlyThere, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { BylawsEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BylawsEditor'
import { BylawsDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { Reads } from '@fairgarden/procedure/lib/ui/Reads'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.EditBylawsTitle.text() }
}

/** Writing the bylaws, with how they will read beside them. */
export default async function BylawsEditorPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/bylaws')
  const ours = handbook.bylaws.articles.filter(({ id }) => !isFixed(handbook, { kind: 'articles', id }))
  return (
    <Page wide trail={trailOf(draft)} title={<LocaleDrafts.EditBylawsTitle />} lede={<LocaleDrafts.EditBylawsLede />}>
      {Object.values(handbook.origins)
        .filter(({ kind, holds }) => kind === 'parent' && holds)
        .map(({ id, name }) => (
          <Note key={id}>
            <LocaleDrafts.HeldArticles name={name} />
          </Note>
        ))}
      {handbook.bylaws.articles.some(({ id }) => onlyThere(handbook, { kind: 'articles', id })) ? (
        <Note>
          <LocaleDrafts.RepositoryArticles />
        </Note>
      ) : null}
      <Reads title={<LocaleDrafts.HowItReads />} reads={<BylawsDocument handbook={handbook} />}>
        <BylawsEditor
          bylaws={{ ...handbook.bylaws, articles: ours }}
          after={handbook.bylaws.articles.length - ours.length}
          changing={!isFixed(handbook, 'bylaws/changes')}
          policies={inOrder(handbook, 'policies').map(({ id, title, kind }) => ({ id, title, kind }))}
          prompts={Object.fromEntries(checklistOf(handbook).map(({ id, prompts }) => [id, prompts.join(' ')]))}
          draft={draft.id}
          action={saveBylaws.bind(null, place, draft.id)}
          seen={digestOf(handbook.bylaws.articles)}
        />
      </Reads>
    </Page>
  )
}
