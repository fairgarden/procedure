import type { Metadata } from 'next'
import type from '@fairgarden/design/utils/type.module.css'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { BringIn, Paste } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/InheritForms'
import { bringIn, pasteBylaws } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { Link } from '@fairgarden/procedure/lib/link'
import { RepositoryNote } from '@fairgarden/procedure/lib/ui/InRepository'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Inherit.text() }
}

/** Rules that were there first: a previous group's, a parent organization's, or bylaws on paper. */
export default async function InheritPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/inherit')
  const origins = Object.values(handbook.origins)
  const action = bringIn.bind(null, place, draft.id)
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.Inherit />} lede={<LocaleDrafts.InheritLede />}>
      {origins.length > 0 ? (
        <Section title={<LocaleDrafts.Inherited />}>
          {origins.map(({ id, name, kind, version }) => (
            <Stack tight key={id}>
              <h3 className={type.typeSubhead}>{name}</h3>
              <Note>
                {kind === 'previous' ? (
                  <LocaleDrafts.InheritedPrevious />
                ) : version ? (
                  <LocaleDrafts.InheritedParent version={version} />
                ) : (
                  <LocaleDrafts.InheritedParentUnnumbered />
                )}
              </Note>
              {isFixed(handbook, { kind: 'origins', id }) ? (
                <RepositoryNote handbook={handbook} />
              ) : kind === 'parent' ? (
                <OneButton action={action} intent={`stop:${id}`} destructive quiet icon="close">
                  <LocaleDrafts.StopFollowing />
                </OneButton>
              ) : null}
            </Stack>
          ))}
        </Section>
      ) : null}
      <Section title={<LocaleDrafts.InheritFile />}>
        {/* Afresh once something has come in. */}
        <BringIn key={origins.map(({ id, version }) => `${id}${version}`).join()} action={action} />
        <Note>
          <LocaleDrafts.InheritAgainNote />
        </Note>
      </Section>
      <Section title={<LocaleDrafts.Paste />}>
        <Note>
          <LocaleDrafts.PasteNote />
        </Note>
        <Paste action={pasteBylaws.bind(null, place, draft.id)} />
        <Note>
          <LocaleDrafts.PasteAgentNote />{' '}
          <Link href={`/drafts/${draft.id}/agent/import`}>
            <LocaleDrafts.AgentHaveLink />
          </Link>
        </Note>
      </Section>
    </Page>
  )
}
