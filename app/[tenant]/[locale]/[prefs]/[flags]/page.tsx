import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { isOpen } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { ClashList } from '@fairgarden/procedure/lib/ui/Clashes'
import { DisagreementList, InconsistencyList } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { KeepAll, SuggestionList } from '@fairgarden/procedure/lib/ui/Suggestions'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { ChecklistAbout } from '@fairgarden/procedure/lib/ui/ChecklistOthers'
import { UpkeepList } from '@fairgarden/procedure/lib/ui/Upkeep'
import { worthLookingOver } from '@fairgarden/procedure/lib/upkeep'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { ToSign, WaitingNotice } from '@fairgarden/procedure/lib/ui/Waiting'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { MembersOnly } from '@fairgarden/procedure/lib/ui/MembersOnly'
import { viewerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from './_locales'

/** What `?error=` says, by its code. */
const ERRORS: Record<string, ReactNode> = {
  access_denied: <Locale.ErrorAccessDenied />,
  expired: <Locale.ErrorExpired />,
  sign_in_failed: <Locale.ErrorSignInFailed />,
}

/** As many as are in view of a list of things to look over; the rest are a press away. */
const FEW = 3

/** What is in force and what is on its way; or, for someone not signed in, the way in; or, for someone who is no member, how to be one. */
export default async function Home({ params, searchParams }: PageProps & { searchParams: Promise<{ error?: string }> }) {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, session, standing, outsider } = await viewerOf(tenant)
  const { error } = await searchParams
  const failed = error ? (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.ErrorTitle />}>
      {ERRORS[error] ?? <Locale.ErrorUnknown />}
    </Alert>
  ) : null

  if (outsider) {
    return (
      <MembersOnly site={site} place={place} who={outsider.email ?? outsider.name}>
        {failed}
      </MembersOnly>
    )
  }

  if (!session || !standing) {
    return (
      <Page title={<Locale.Welcome />} lede={<Locale.WelcomeLede />}>
        {failed}
        <Stack row>
          <Button variant="solid" size="lg" render={<a href={signInHref(place, '/')} />} nativeButton={false}>
            <Locale.SignIn />
          </Button>
        </Stack>
      </Page>
    )
  }

  const { adoption, handbook, drafts, listed, inconsistencies, disagreements, clashes, suggestions, writing, about } = await checklistNow(site, standing)
  const followed = await followedBy(site)
  const due = adoption && standing.drafts ? await worthLookingOver(site.tenant, handbook) : []
  const { organization, bylaws, procedures, policies } = handbook

  // A group with nothing yet has one thing to do, and not twenty-five.
  const start =
    adoption || !standing.drafts ? null : writing ? (
      <Section title={writing.title}>
        <p>{writing.state === 'review' ? <Locale.FirstInReview /> : <Locale.FirstUnderway />}</p>
        <Stack row>
          <Button variant="solid" size="lg" render={<Link href={`/drafts/${writing.id}`} />} nativeButton={false}>
            {writing.state === 'review' ? <Locale.FirstSee /> : <Locale.FirstGoOn />}
          </Button>
        </Stack>
      </Section>
    ) : (
      <Section title={<Locale.FirstTitle />}>
        <p>
          <Locale.FirstAbout />
        </p>
        <Stack row>
          <Button variant="solid" size="lg" render={<Link href="/drafts/start" />} nativeButton={false}>
            <Locale.FirstStart />
          </Button>
          <Button size="lg" render={<Link href="/drafts/start/existing" />} nativeButton={false}>
            <Locale.FirstHave />
          </Button>
        </Stack>
      </Section>
    )

  // What there is to do leads; once there is nothing, what is in force does.
  const left = listed.some(({ standing }) => standing !== 'drafting' && isOpen(standing))
  const checklist = (
    <Section title={<Locale.Checklist />}>
      <p>{adoption ? <Locale.ChecklistNote /> : writing ? <Locale.ChecklistWriting title={writing.title} /> : <Locale.StartLede />}</p>
      <Checklist listed={listed} />
      {/* Asked once: what is on the list goes by it, and what is not is on the list's own page. */}
      {about || !standing.drafts || (!adoption && !writing) ? null : <ChecklistAbout about={about} place={place} />}
      {standing.drafts ? (
        <Stack row>
          <Button render={<Link href={writing ? `/drafts/${writing.id}/starters` : '/drafts'} />} nativeButton={false}>
            <Locale.StartOther />
          </Button>
        </Stack>
      ) : (
        <Note>
          <Locale.StartReadingNote />
        </Note>
      )}
    </Section>
  )

  // Where the documents disagree with themselves: something to settle, so beside what there is to do.
  const disagreeing =
    inconsistencies.length + disagreements.length > 0 ? (
      <Section title={<Locale.InconsistenciesCount count={inconsistencies.length + disagreements.length} />}>
        <p>
          <Locale.InconsistenciesAbout />
        </p>
        {inconsistencies.length > 0 ? <InconsistencyList listed={inconsistencies} /> : null}
        {disagreements.length > 0 ? <DisagreementList disagreements={disagreements} handbook={handbook} hrefOf={(id) => `/policies/${id}`} /> : null}
        <Stack row>
          <Button render={<Link href={writing ? `/drafts/${writing.id}/inconsistencies` : '/inconsistencies'} />} nativeButton={false}>
            <Locale.InconsistenciesSeeAll />
          </Button>
        </Stack>
      </Section>
    ) : null

  // A regular meeting that some of the people at it have to be at another during, or on the same evening as.
  const clashing =
    clashes.length > 0 ? (
      <Section title={<Locale.ClashesTitle count={clashes.length} />}>
        <p>
          <Locale.ClashesAbout />
        </p>
        <ClashList clashes={clashes} href={({ ours }) => (writing ? `/drafts/${writing.id}/policies/${ours.policy}` : `/policies/${ours.policy}`)} />
      </Section>
    ) : null

  // What would be easier to keep up to date in the P&P: a few at a time, for whoever can move them, and each to keep where it is.
  const SUGGESTED = 3
  const suggesting =
    standing.drafts && suggestions.length > 0 && (adoption || writing) ? (
      <Section title={<Locale.SuggestionsTitle />}>
        <p>
          <Locale.SuggestionsAbout />
        </p>
        <SuggestionList suggestions={suggestions.slice(0, SUGGESTED)} place={place} draft={writing?.id ?? null} />
        <KeepAll
          place={place}
          draft={writing?.id ?? null}
          beside={
            suggestions.length > SUGGESTED ? (
              <Button render={<Link href="/suggestions" />} nativeButton={false}>
                <Locale.SuggestionsSeeAll count={suggestions.length} />
              </Button>
            ) : undefined
          }
        />
      </Section>
    ) : null

  return (
    <Page
      title={<Locale.Overview />}
      lede={!adoption ? writing ? <Locale.OverviewLedeWriting /> : <Locale.OverviewLedeNew /> : organization.name ? <Locale.OverviewLede organization={organization.name} /> : <Locale.OverviewLedeUnnamed />}
    >
      {failed}
      {standing.advisor ? (
        <Note>
          <Locale.YouAdvise />
        </Note>
      ) : null}
      {standing.drafts ? followed.organizations.map((parent) => <WaitingNotice key={parent.id} parent={parent} organization={organization} now={new Date()} />) : null}
      <ToSign handbook={handbook} followed={followed} session={session} standing={standing} place={place} />
      {start}
      {left ? checklist : null}
      {due.length > 0 ? (
        <Section title={<Locale.UpkeepListTitle />}>
          <p>
            <Locale.UpkeepListAbout />
          </p>
          <UpkeepList confirms={!standing.advisor} due={due.slice(0, FEW)} place={place} handbook={handbook} />
          {due.length > FEW ? (
            <Folded title={<Locale.UpkeepMore count={due.length - FEW} />}>
              <UpkeepList confirms={!standing.advisor} due={due.slice(FEW)} place={place} handbook={handbook} />
            </Folded>
          ) : null}
        </Section>
      ) : null}
      {disagreeing}
      {clashing}
      {suggesting}
      {adoption ? (
        <Section title={<Locale.NavInForce />}>
          <Note>
            <Locale.InForceSince number={adoption.number} date={localTo(organization, adoption.adoptedAt)} />
          </Note>
          <Rows>
            <Row level={3} href="/bylaws" title={<Locale.Bylaws />} meta={<Locale.CountArticles count={bylaws.articles.length} />} />
            <Row
              level={3}
              href="/procedures"
              title={<Locale.PoliciesAndProcedures />}
              meta={
                <>
                  <Locale.CountProcedures count={Object.keys(procedures).length} /> ·{' '}
                  <Locale.CountPolicies count={Object.keys(policies).length} />
                </>
              }
            />
            {followed.organizations.map(({ id, name, handbook: theirs }) => (
              <Row
                key={id}
                level={3}
                href={`/parents/${id}/${theirs.pnp.chapters.length > 0 ? 'procedures' : 'bylaws'}`}
                title={theirs.pnp.chapters.length > 0 ? <Locale.PoliciesAndProceduresOf organization={name} /> : <Locale.BylawsOf organization={name} />}
                meta={<Locale.AppliesHere />}
              />
            ))}
            <Row
              level={3}
              href="/inconsistencies"
              title={<Locale.InconsistenciesRow />}
              meta={inconsistencies.length + disagreements.length > 0 ? <Locale.InconsistenciesCount count={inconsistencies.length + disagreements.length} /> : <Locale.InconsistenciesRowNone />}
            />
          </Rows>
        </Section>
      ) : null}
      {left ? null : checklist}
      {/* The one they are on is at the top already. */}
      {drafts.length > (writing ? 1 : 0) || adoption ? (
        <Section title={<Locale.DraftsUnderway />}>
          {drafts.length > 0 ? (
            <Rows>
              {drafts.slice(0, 5).map((draft) => (
                <Row key={draft.id} href={`/drafts/${draft.id}`} title={draft.title} meta={<DraftState state={draft.state} />} />
              ))}
            </Rows>
          ) : (
            <Note>
              <Locale.NoDrafts />
            </Note>
          )}
          <Stack row>
            <Button render={<Link href="/drafts" />} nativeButton={false}>
              <Locale.AllDrafts />
            </Button>
          </Stack>
        </Section>
      ) : null}
    </Page>
  )
}
