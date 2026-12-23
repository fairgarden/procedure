import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { BringIn, Paste } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/InheritForms'
import { bringIn, pasteBylaws } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { Link } from '@fairgarden/procedure/lib/link'
import { RepositoryNote } from '@fairgarden/procedure/lib/ui/InRepository'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Inherit.text() }
}

/** How much of the documents is an origin's: said in words, so that somebody who brought a file in sees that it came. */
const cameFrom = async (handbook: Handbook, id: string, locale: string | undefined): Promise<string | undefined> => {
  const theirs = <T extends { from?: string }>(things: readonly T[]) => things.filter(({ from }) => from === id).length
  const [articles, chapters, procedures, policies] = [theirs(handbook.bylaws.articles), theirs(handbook.pnp.chapters), theirs(Object.values(handbook.procedures)), theirs(Object.values(handbook.policies))]
  const counted = await Promise.all([
    articles > 0 ? Locale.CountArticles.text({ count: articles }) : undefined,
    chapters > 0 ? LocaleDrafts.CountChapters.text({ count: chapters }) : undefined,
    procedures > 0 ? Locale.CountProcedures.text({ count: procedures }) : undefined,
    policies > 0 ? Locale.CountPolicies.text({ count: policies }) : undefined,
  ])
  const said = counted.flatMap((each) => each ?? [])
  return said.length > 0 ? new Intl.ListFormat(locale).format(said) : undefined
}

/** Rules that were there first: bylaws on paper, a previous group's, or a parent organization's. */
export default async function InheritPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/inherit')
  const origins = await Promise.all(Object.values(handbook.origins).map(async (origin) => ({ ...origin, came: await cameFrom(handbook, origin.id, place.locale) })))
  const action = bringIn.bind(null, place, draft.id)
  // Beside what is in force, where something is and this draft is not the same as it: as its own page offers it.
  const changes = draft.base !== null && (draft.working !== null || draft.head !== draft.base)
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.Inherit />} lede={<LocaleDrafts.InheritLede />}>
      {origins.length > 0 ? (
        <Section title={<LocaleDrafts.Inherited />}>
          {origins.map(({ id, name, kind, version, came }) => (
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
              {came ? (
                <p>
                  <LocaleDrafts.InheritedCame things={came} />
                </p>
              ) : null}
              {isFixed(handbook, { kind: 'origins', id }) ? null : kind === 'parent' ? (
                <OneButton action={action} intent={`stop:${id}`} destructive quiet icon="close" confirm={{ title: <LocaleDrafts.StopFollowingAsk name={name} />, about: <LocaleDrafts.StopFollowingAbout />, yes: <LocaleDrafts.StopFollowing />, no: <LocaleDrafts.StopFollowingLeave /> }}>
                  <LocaleDrafts.StopFollowing />
                </OneButton>
              ) : null}
              {isFixed(handbook, { kind: 'origins', id }) ? <RepositoryNote handbook={handbook} /> : null}
            </Stack>
          ))}
          {changes ? (
            <Stack row>
              <Button icon="difference" render={<Link href={`/drafts/${draft.id}/changes`} />} nativeButton={false}>
                <LocaleDrafts.SeeChanges />
              </Button>
            </Stack>
          ) : null}
        </Section>
      ) : null}
      {/* The way most groups have theirs first: on paper. */}
      <Section title={<LocaleDrafts.Paste />}>
        <Note>
          <LocaleDrafts.PasteNote />
        </Note>
        <Paste action={pasteBylaws.bind(null, place, draft.id)} />
      </Section>
      <Section title={<LocaleDrafts.InheritAgent />}>
        <p>
          <LocaleDrafts.InheritAgentNote />
        </p>
        <Stack row>
          <Button icon="smart_toy" render={<Link href={`/drafts/${draft.id}/agent/import`} />} nativeButton={false}>
            <LocaleDrafts.InheritAgentUse />
          </Button>
        </Stack>
      </Section>
      <Section title={<LocaleDrafts.InheritFile />}>
        <Note>
          <LocaleDrafts.InheritFileAbout />
        </Note>
        {/* Afresh once something has come in. */}
        <BringIn key={origins.map(({ id, version }) => `${id}${version}`).join()} action={action} />
        <Note>
          <LocaleDrafts.InheritAgainNote />
        </Note>
      </Section>
    </Page>
  )
}
