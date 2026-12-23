import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { settleInconsistency } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { baseHandbook } from '@fairgarden/procedure/lib/drafts'
import { inconsistenciesOf, settledSince } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { RepositoryNote } from '@fairgarden/procedure/lib/ui/InRepository'
import { InconsistencyDetails } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { Button } from '@fairgarden/design/actions/button'
import { Link } from '@fairgarden/procedure/lib/link'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.DraftInconsistencies.text() }
}

/**
 * Where a draft's documents disagree with themselves: each with its policies
 * to change, and to say it is settled once they agree. Under them, what the
 * draft has settled of what it started from, to put back if it is not.
 */
export default async function DraftInconsistenciesPage({ params }: { params: Promise<DraftParams> }) {
  const { place, draft, handbook } = await editorOf(params, '/inconsistencies')
  const open = inconsistenciesOf(handbook)
  const settled = settledSince(handbook, await baseHandbook(draft))
  return (
    <Page eyebrow={<BackToDraft draft={draft} />} title={<LocaleDrafts.DraftInconsistencies />} lede={<LocaleDrafts.DraftInconsistenciesLede />}>
      {open.length === 0 ? (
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
                  <OneButton action={settleInconsistency.bind(null, place, draft.id, inconsistency.id)} intent="reopen" small icon="restart_alt">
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
