import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { checklistNow } from '@fairgarden/procedure/lib/checklist-page'
import { isOpen } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { viewerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from './_locales'

/** What `?error=` says, by its code. */
const ERRORS: Record<string, ReactNode> = {
  access_denied: <Locale.ErrorAccessDenied />,
  expired: <Locale.ErrorExpired />,
  sign_in_failed: <Locale.ErrorSignInFailed />,
}

/** What is in force and what is on its way; or, for someone not signed in, the way in. */
export default async function Home({ params, searchParams }: PageProps & { searchParams: Promise<{ error?: string }> }) {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, standing } = await viewerOf(tenant)
  const { error } = await searchParams
  const failed = error ? (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.ErrorTitle />}>
      {ERRORS[error] ?? <Locale.ErrorUnknown />}
    </Alert>
  ) : null

  if (!standing) {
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

  const { adoption, handbook, drafts, listed, writing } = await checklistNow(site.tenant, standing)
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
  const left = listed.some(({ standing }) => isOpen(standing))
  const checklist = (
    <Section title={<Locale.Checklist />}>
      <p>{adoption ? <Locale.ChecklistNote /> : writing ? <Locale.ChecklistWriting title={writing.title} /> : <Locale.StartLede />}</p>
      <Checklist listed={listed} />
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

  return (
    <Page
      title={<Locale.Overview />}
      lede={!adoption ? writing ? <Locale.OverviewLedeWriting /> : <Locale.OverviewLedeNew /> : organization.name ? <Locale.OverviewLede organization={organization.name} /> : <Locale.OverviewLedeUnnamed />}
    >
      {failed}
      {start}
      {left ? checklist : null}
      {adoption ? (
        <Section title={<Locale.NavInForce />}>
          <Note>
            <Locale.InForceSince number={adoption.number} date={localTo(organization, adoption.adoptedAt)} />
          </Note>
          <Rows>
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
            <Row level={3} href="/bylaws" title={<Locale.Bylaws />} meta={<Locale.CountArticles count={bylaws.articles.length} />} />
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
