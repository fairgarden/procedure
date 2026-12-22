import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { canPromote, draftsOf, inForce } from '@fairgarden/procedure/lib/drafts'
import { knownIn, type KnownGroups } from '@fairgarden/procedure/lib/groups'
import { blankCandidates, candidatesIn, oursIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Organization } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { namesOf, adHocGroupsOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import type { Draft } from '@fairgarden/procedure/lib/schema'
import { StartDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/StartDraft'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { GroupName, groupsIn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts } from './_locales'
import { startDraft } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Drafts.text() }
}

function DraftRows({ drafts, names, known, organization }: { drafts: Draft[]; names: Map<string, string>; known: KnownGroups; organization: Organization }) {
  return (
    <Rows>
      {drafts.map((draft) => (
        <Row
          key={draft.id}
          href={`/drafts/${draft.id}`}
          title={draft.title}
          meta={
            <>
              <DraftState state={draft.state} /> <LocaleDrafts.ByAuthor name={names.get(draft.author) ?? draft.author} /> ·{' '}
              {draft.groups.map((group) => (
                <span key={group}>
                  <GroupName group={group} known={known} /> ·{' '}
                </span>
              ))}
              <LocaleDrafts.Updated date={localTo(organization, draft.updatedAt)} />
            </>
          }
        >
          {draft.summary}
        </Row>
      ))}
    </Rows>
  )
}

/** Every draft, and the way to start one. */
export default async function DraftsPage({ params }: PageProps) {
  const { site, place, standing } = await readerOf(params, '/drafts')
  const [underway, finished, { adoption, handbook }, adHoc] = await Promise.all([
    draftsOf(site.tenant),
    draftsOf(site.tenant, ['adopted', 'closed']),
    inForce(site.tenant),
    adHocGroupsOf(site.tenant),
  ])
  const names = await namesOf(site.tenant, [...underway, ...finished].map(({ author }) => author), await Locale.Unnamed.text())
  names.set(BY_REPOSITORY, await LocaleDrafts.AnUpdate.text())
  const known = knownIn(handbook, adHoc)

  return (
    <Page title={<LocaleDrafts.Drafts />} lede={<LocaleDrafts.DraftsLede />}>
      {underway.length > 0 ? (
        <DraftRows drafts={underway} names={names} known={known} organization={handbook.organization} />
      ) : (
        <Note>
          {finished.length > 0 ? <Locale.NoDrafts /> : <LocaleDrafts.NoDrafts />}
        </Note>
      )}
      {canPromote() ? (
        <Stack row>
          <Button render={<Link href="/drafts/promote" />} nativeButton={false}>
            <LocaleDrafts.Promote />
          </Button>
        </Stack>
      ) : null}
      {/* Before there is anything, this is the quick way in: the form under it is for one thing at a time. */}
      {!adoption && underway.length === 0 && standing.drafts ? (
        <Section title={<Locale.FirstTitle />}>
          <p>
            <Locale.FirstAbout />
          </p>
          <Stack row>
            <Button variant="solid" render={<Link href="/drafts/start" />} nativeButton={false}>
              <Locale.FirstStart />
            </Button>
            <Button render={<Link href="/drafts/start/existing" />} nativeButton={false}>
              <Locale.FirstHave />
            </Button>
          </Stack>
        </Section>
      ) : null}
      <Section title={<LocaleDrafts.NewDraft />}>
        {standing.drafts ? (
          <StartDraft
            action={startDraft.bind(null, place)}
            ours={oursIn(handbook)}
            candidates={candidatesIn(handbook)}
            blanks={blankCandidates()}
            groups={groupsIn(known).map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))}
          />
        ) : (
          <Note>
            <LocaleDrafts.CannotDraft />
          </Note>
        )}
      </Section>
      {finished.length > 0 ? (
        <Section title={<LocaleDrafts.DraftsFinished />}>
          <DraftRows drafts={finished} names={names} known={known} organization={handbook.organization} />
        </Section>
      ) : null}
    </Page>
  )
}
