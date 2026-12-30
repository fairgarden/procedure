import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { noteFinding, settleInconsistency } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { countFound, foundInDraft } from '@fairgarden/procedure/lib/checklist-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { baseHandbook, progressOf } from '@fairgarden/procedure/lib/drafts'
import { keyOf } from '@fairgarden/procedure/lib/handbook/consistent'
import { inconsistenciesOf, settledSince } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { RepositoryNote } from '@fairgarden/procedure/lib/ui/InRepository'
import { ComparedSection, FoundList, InconsistencyDetails } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { Button } from '@fairgarden/design/actions/button'
import { Link } from '@fairgarden/procedure/lib/link'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.DraftInconsistencies.text() }
}

/**
 * Where a draft's documents disagree with themselves: each with its policies
 * to change, and to say it is settled once they agree. Under them, what the
 * draft has settled of what it started from, to put back if it is not.
 */
export default async function DraftInconsistenciesPage({ params, searchParams }: PageProps<DraftParams>) {
  const { site, place, draft, handbook } = await editorOf({ params, searchParams }, '/inconsistencies')
  const open = inconsistenciesOf(handbook)
  const settled = settledSince(handbook, await baseHandbook(draft))
  const found = await foundInDraft(site, handbook)
  // What a meeting decided that this draft carries out, where that goes against something in force. An inconsistency that somebody noted is listed as itself.
  const noted = new Set(open.map(({ question }) => question))
  const against = (await progressOf(draft)).needs.flatMap((need) => (need.kind === 'settled' ? need.against : [])).filter(({ says }) => !noted.has(says))
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.DraftInconsistencies />} lede={open.length === 0 && against.length + countFound(found) > 0 ? undefined : <LocaleDrafts.DraftInconsistenciesLede />}>
      {against.map(({ policy, title, says }) => (
        <Section key={policy} title={<LocaleDrafts.DecisionAgainst policy={title} />}>
          <p>{says}</p>
          <Note>
            <LocaleDrafts.DecisionAgainstNote />
          </Note>
          {Object.hasOwn(handbook.policies, policy) ? (
            <Stack row>
              <Button icon="edit" render={<Link href={`/drafts/${draft.id}/policies/${policy}`} />} nativeButton={false}>
                <LocaleDrafts.DecisionAgainstChange />
              </Button>
            </Stack>
          ) : null}
        </Section>
      ))}
      {open.length + against.length + countFound(found) === 0 ? (
        <>
          <Note>{settled.length > 0 ? <LocaleDrafts.InconsistenciesAllResolved /> : <Locale.InconsistenciesNone />}</Note>
          <Stack row>
            <Button variant="solid" icon="chevron_left" render={<Link href={`/drafts/${draft.id}`} />} nativeButton={false}>
              <LocaleDrafts.BackToDraftButton />
            </Button>
          </Stack>
        </>
      ) : null}
      {open.map((inconsistency) => (
        <InconsistencyDetails key={inconsistency.id} inconsistency={inconsistency} handbook={handbook} hrefOf={(id) => `/drafts/${draft.id}/policies/${id}`}>
          {isFixed(handbook, { kind: 'inconsistencies', id: inconsistency.id }) ? (
            <RepositoryNote handbook={handbook} />
          ) : (
            <OneButton action={settleInconsistency.bind(null, place, draft.id, inconsistency.id)} intent="settle" icon="check">
              <LocaleDrafts.InconsistencySettle />
            </OneButton>
          )}
        </InconsistencyDetails>
      ))}
      {countFound(found) > 0 ? (
        <Section title={<Locale.DisagreementsTitle />}>
          <Note>
            <LocaleDrafts.FoundNote />
          </Note>
          <FoundList
            found={found}
            handbook={handbook}
            draft={draft.id}
            note={(finding) => (
              <OneButton action={noteFinding.bind(null, place, draft.id, keyOf(finding))} intent="note" small>
                <LocaleDrafts.FoundNoteForLater />
              </OneButton>
            )}
          />
        </Section>
      ) : null}
      <ComparedSection found={found} handbook={handbook} />
      {settled.length > 0 ? (
        <Section title={<LocaleDrafts.InconsistenciesSettledHere count={settled.length} />}>
          <Note>
            <LocaleDrafts.InconsistenciesSettledNote />
          </Note>
          <Items>
            {settled.map((inconsistency) => (
              <Item
                key={inconsistency.id}
                title={inconsistency.title}
                action={
                  <OneButton action={settleInconsistency.bind(null, place, draft.id, inconsistency.id)} intent="reopen" small icon="undo">
                    <LocaleDrafts.InconsistencyReopen />
                  </OneButton>
                }
              >
                {inconsistency.question}
              </Item>
            ))}
          </Items>
        </Section>
      ) : null}
      <Section title={<LocaleDrafts.InconsistenciesFind />}>
        <Note>
          <LocaleDrafts.InconsistenciesFindNote />
        </Note>
        <Stack row>
          <Button render={<Link href={`/drafts/${draft.id}/agent/review`} />} nativeButton={false}>
            <LocaleDrafts.InconsistenciesFindStart />
          </Button>
        </Stack>
      </Section>
    </Page>
  )
}
