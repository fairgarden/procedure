import { redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { checklistNow, countFound } from '@fairgarden/procedure/lib/checklist-page'
import { changesUnderway, dayCame, progressOf, type Draft } from '@fairgarden/procedure/lib/drafts'
import { isOpen } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { leftToNobody } from '@fairgarden/procedure/lib/handbook/left-to'
import { colorsOfNobody, saidOtherwise } from '@fairgarden/procedure/lib/handbook/name-tags'
import { changedInFile, testsToChange } from '@fairgarden/procedure/lib/handbook/pages'
import { titledAlike } from '@fairgarden/procedure/lib/handbook/positions'
import { onDues, type OnDues } from '@fairgarden/procedure/lib/handbook/structure'
import { signInHref, withQuery, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { tellVotesOn } from '@fairgarden/procedure/lib/meeting-decisions'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { ColorOtherwise } from '@fairgarden/procedure/lib/ui/ColorOtherwise'
import { FoundList, InconsistencyList } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import { KeepAll, SuggestionList } from '@fairgarden/procedure/lib/ui/Suggestions'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { ChecklistAbout } from '@fairgarden/procedure/lib/ui/ChecklistOthers'
import { UpkeepList } from '@fairgarden/procedure/lib/ui/Upkeep'
import { worthLookingOver } from '@fairgarden/procedure/lib/upkeep'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { ToSign, WaitingNotice } from '@fairgarden/procedure/lib/ui/Waiting'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { MembersOnly } from '@fairgarden/procedure/lib/ui/MembersOnly'
import { NotSignedIn, SignInFailed } from '@fairgarden/procedure/lib/ui/SignInFailed'
import { viewerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { Locale } from './_locales'
import { ItsDay } from './drafts/_ui/ItsDay'

/** As many drafts in review as are looked at for whether one waits for whoever is reading, with those whose day has come before the others: more than that at once, and the page of drafts has them. */
const WAITING = 10

/** What each of those waits for. */
const WAITS = { 'to-adopt': Locale.WaitingToAdopt, 'to-review': Locale.WaitingToReview, 'for-more': Locale.WaitingForMore }

/** As many as are in view of a list of things to look over; the rest are a press away. */
const FEW = 3

/** Why a policy does not go with how the dues are paid, and what to do about it where it is changed: in a draft, or in the `file` that the repository has it in, and the tests beside that. */
function DuesOne({ code, what = '', own, file, tests }: Pick<OnDues, 'code' | 'what' | 'own'> & { file?: string; tests?: string }) {
  const beside = file ? (
    <>
      {tests ? <Locale.DuesThereTests tests={tests} /> : null} <Locale.DuesThereWords />
    </>
  ) : null
  switch (code) {
    case 'dues-paid-otherwise':
      return (
        <>
          <Locale.DuesOtherwise what={what} /> {file ? <Locale.DuesOtherwiseThere file={file} /> : null} {beside}
        </>
      )
    case 'dues-collected-otherwise':
      return (
        <>
          <Locale.DuesCollectedOtherwise what={what} /> {file ? <Locale.DuesCollectedThere file={file} what={what} /> : own ? <Locale.DuesCollectedOwn /> : <Locale.DuesCollectedAgain />} {beside}
        </>
      )
    default:
      return (
        <>
          {code === 'dues-whole-to-vote' ? what ? <Locale.DuesToVoteSent what={what} /> : <Locale.DuesToVote /> : what ? <Locale.DuesToStandSent what={what} /> : <Locale.DuesToStand />}{' '}
          {file ? <Locale.DuesWholeThere file={file} /> : own ? <Locale.DuesOwn /> : <Locale.DuesAgain />} {beside}
        </>
      )
  }
}

/** What is in force and what is on its way; or, for somebody who is no member, how to be one; or, for one who could not sign in, why. */
export default async function Home({ params, searchParams }: PageProps & { searchParams: Promise<{ error?: string }> }) {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, session, standing, outsider } = await viewerOf(tenant)
  const { error, ...query } = await searchParams
  const failed = <SignInFailed error={error} />

  if (outsider) {
    return (
      <MembersOnly site={site} place={place} sub={outsider.sub} who={outsider.email ?? outsider.name ?? null}>
        {failed}
      </MembersOnly>
    )
  }

  if (!session || !standing) {
    // Only where it did not work are they here for longer: this never sends anybody on by itself.
    if (!error) redirect(signInHref(place, withQuery('/', query)))
    return <NotSignedIn site={site} place={place} error={error} />
  }

  const { adoption, handbook, drafts, listed, inconsistencies, found, suggestions, writing, about } = await checklistNow(site, standing)
  const followed = await followedBy(site)
  const due = adoption && standing.drafts ? await worthLookingOver(site.tenant, handbook) : []
  const changing = due.length > 0 ? await changesUnderway(site.tenant) : new Map<string, never[]>()
  const { organization, bylaws, procedures, policies } = handbook

  // What waits for this person: a draft that others sent, which still takes an approval that is theirs to give; and, for an officer, one that has everything it takes, or whose day has come, whatever it still takes.
  // Not the first draft of a group with nothing yet: that one leads the page already.
  const dayOfIts = (draft: Draft) => dayCame(draft, organization)?.on ?? '9999'
  const sent = standing.drafts
    ? drafts
        .filter(({ id, state }) => state === 'review' && id !== writing?.id)
        .toSorted((one, other) => dayOfIts(one).localeCompare(dayOfIts(other)))
        .slice(0, WAITING)
    : []
  const waiting = (
    await Promise.all(
      sent.map(async (draft) => {
        const isDue = standing.officer && dayCame(draft, organization) !== undefined
        // A vote that they decided it by counts from that day, and is told by nobody else then.
        if (isDue) await tellVotesOn(site.tenant, draft.id)
        const { ready, reviews, needs, changed } = await progressOf(draft)
        const said = reviews.some(({ person, verdict, commit }) => person === standing.sub && verdict !== 'comment' && commit === draft.head)
        const toAdopt = ready && standing.officer
        // A vote of the members, or the days of notice, wait for nobody in particular; and an approval, only for those whose own counts.
        const asked = needs.some((need) => need.kind === 'approvals' && !need.met && need.by.includes(standing.sub))
        const toReview = !ready && !said && asked
        // With nothing left in it, there is nothing of it to put into force.
        return toAdopt || toReview || (isDue && changed.length > 0) ? [{ draft, waits: toAdopt ? ('to-adopt' as const) : toReview ? ('to-review' as const) : ('for-more' as const) }] : []
      })
    )
  ).flat()
  // What they can do themselves, before what only waits for something.
  const first = waiting.find(({ waits }) => waits !== 'for-more') ?? waiting.at(0)

  // A group with nothing yet has one thing to do, and not twenty-five.
  const start =
    adoption || !standing.drafts ? null : writing ? (
      <Section title={writing.title}>
        <p>{writing.state === 'review' ? <Locale.FirstInReview /> : <Locale.FirstUnderway />}</p>
        <Stack row>
          <Button variant="solid" size="lg" icon="arrow_forward" render={<Link href={`/drafts/${writing.id}`} />} nativeButton={false}>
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
          <Button variant="solid" size="lg" icon="arrow_forward" render={<Link href="/drafts/start" />} nativeButton={false}>
            <Locale.FirstStart />
          </Button>
          <Button size="lg" icon="upload" render={<Link href="/drafts/start/existing" />} nativeButton={false}>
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
          {/* Past the list: what others have written, while there is one draft to put it in; and a draft about anything at all, once there is something in force. */}
          {writing ? (
            <Button icon="search" render={<Link href={`/drafts/${writing.id}/starters`} />} nativeButton={false}>
              <Locale.StartExamples />
            </Button>
          ) : (
            <Button icon="add" render={<Link href="/drafts" />} nativeButton={false}>
              <Locale.StartOther />
            </Button>
          )}
          <Button render={<Link href="/checklist" />} nativeButton={false}>
            <Locale.ChecklistSeeAll />
          </Button>
        </Stack>
      ) : (
        <Note>
          <Locale.StartReadingNote />
        </Note>
      )}
    </Section>
  )

  // Where the documents disagree with themselves: something to settle, so beside what there is to do. What somebody noted, and what the checks found.
  const byComparing = countFound(found)
  const toResolve = inconsistencies.length + byComparing
  const disagreeing =
    toResolve > 0 ? (
      <Section title={<Locale.InconsistenciesCount count={toResolve} />}>
        {inconsistencies.length > 0 ? (
          <>
            <p>
              <Locale.InconsistenciesAbout />
            </p>
            <InconsistencyList listed={inconsistencies} />
          </>
        ) : null}
        {byComparing > 0 ? (
          <Stack tight>
            <h3 className={type.typeSubhead}>
              <Locale.DisagreementsTitle />
            </h3>
            <p>
              <Locale.DisagreementsNote />
            </p>
            <FoundList found={found} handbook={handbook} draft={writing?.id} />
          </Stack>
        ) : null}
        <Stack row>
          <Button render={<Link href={writing ? `/drafts/${writing.id}/inconsistencies` : '/inconsistencies'} />} nativeButton={false}>
            <Locale.InconsistenciesSeeAll />
          </Button>
        </Stack>
      </Section>
    ) : null

  // Somebody that an app would let do something, who is nobody here, or not any more.
  const nobody = adoption && standing.drafts ? leftToNobody(handbook) : []
  const unnamed =
    nobody.length > 0 ? (
      <Section title={<Locale.NobodyTitle />}>
        <p>
          <Locale.NobodyAbout />
        </p>
        <Items>
          {nobody.map(({ policy, what }) => (
            <Item key={`${policy}: ${what}`} href={writing ? `/drafts/${writing.id}/policies/${policy}` : `/policies/${policy}`} title={handbook.policies[policy].title}>
              <Locale.NobodyOne what={what} />
            </Item>
          ))}
        </Items>
      </Section>
    ) : null

  // And somebody who was to have a color.
  const colorless = adoption && standing.drafts ? colorsOfNobody(handbook) : []
  const tagless =
    colorless.length > 0 ? (
      <Section title={<Locale.TagsTitle />}>
        <p>
          <Locale.TagsAbout />
        </p>
        <Items>
          {colorless.map(({ policy, what, color }) => (
            <Item key={`${color}: ${what}`} href={writing ? `/drafts/${writing.id}/policies/${policy}` : `/policies/${policy}`} title={handbook.policies[policy].title}>
              <Locale.TagsOne what={what} color={color} />
            </Item>
          ))}
        </Items>
      </Section>
    ) : null

  // And a color that the words say, and nobody's tag is printed in.
  const recolored = adoption && standing.drafts ? saidOtherwise(handbook) : []
  const miscolored =
    recolored.length > 0 ? (
      <Section title={<Locale.TagsOtherwiseTitle />}>
        <p>
          <Locale.TagsOtherwiseAbout />
        </p>
        <Items>
          {recolored.map(({ policy, said, color, what }) => (
            <Item key={`${said} ${color} ${what}`} href={writing ? `/drafts/${writing.id}/policies/${policy}` : `/policies/${policy}`} title={handbook.policies[policy].title}>
              <ColorOtherwise said={said} color={color} what={what} />
            </Item>
          ))}
        </Items>
      </Section>
    ) : null

  // A role is known by its name alone, so whoever has one is each position called that.
  const alike = adoption && standing.drafts ? titledAlike(handbook) : []
  const sharing =
    alike.length > 0 ? (
      <Section title={<Locale.AlikeTitle />}>
        <p>
          <Locale.AlikeAbout />
        </p>
        <Items>
          {alike.map(([{ id, title }]) => (
            <Item key={id} href={writing ? `/drafts/${writing.id}/structure` : '/structure'} title={title} />
          ))}
        </Items>
      </Section>
    ) : null

  // How the dues are paid, and what does not go by it: somebody who pays in parts could be kept from voting all year.
  const dues = adoption && standing.drafts ? onDues(handbook).map((one) => ({ ...one, file: changedInFile(handbook, one.policy), tests: testsToChange(handbook, one.policy) })) : []
  const paying =
    dues.length > 0 ? (
      <Section title={<Locale.DuesTitle />}>
        <p>
          <Locale.DuesAbout /> {dues.some(({ file }) => !file) ? <Locale.DuesInDraft /> : null}
        </p>
        <Items>
          {dues.map(({ policy, code, what, own, file, tests }) => (
            <Item key={code} href={writing && !file ? `/drafts/${writing.id}/policies/${policy}` : `/policies/${policy}`} title={handbook.policies[policy].title}>
              <DuesOne code={code} what={what} own={own} file={file} tests={tests} />
            </Item>
          ))}
        </Items>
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
      {first ? (
        <Section title={<Locale.WaitingForYou />}>
          <Rows>
            {waiting.map(({ draft, waits }) => {
              const Waits = WAITS[waits]
              return (
                <Row
                  key={draft.id}
                  level={3}
                  href={`/drafts/${draft.id}`}
                  title={draft.title}
                  meta={
                    <>
                      <ItsDay draft={draft} organization={organization} />
                      <Waits />
                    </>
                  }
                />
              )
            })}
          </Rows>
          <Stack row>
            <Button variant="solid" icon="arrow_forward" render={<Link href={`/drafts/${first.draft.id}`} />} nativeButton={false}>
              {first.waits === 'to-adopt' ? <Locale.WaitingAdopt title={first.draft.title} /> : first.waits === 'to-review' ? <Locale.WaitingReview title={first.draft.title} /> : <Locale.WaitingMore title={first.draft.title} />}
            </Button>
          </Stack>
        </Section>
      ) : null}
      {start}
      {left ? checklist : null}
      {due.length > 0 ? (
        <Section title={<Locale.UpkeepListTitle />}>
          <p>
            <Locale.UpkeepListAbout />
          </p>
          <UpkeepList confirms={!standing.advisor} due={due.slice(0, FEW)} place={place} handbook={handbook} changing={changing} />
          {due.length > FEW ? (
            <Folded title={<Locale.UpkeepMore count={due.length - FEW} />}>
              <UpkeepList confirms={!standing.advisor} due={due.slice(FEW)} place={place} handbook={handbook} changing={changing} />
            </Folded>
          ) : null}
        </Section>
      ) : null}
      {disagreeing}
      {unnamed}
      {tagless}
      {miscolored}
      {sharing}
      {paying}
      {suggesting}
      {adoption ? (
        <Section title={<Locale.NavInForce />}>
          <Note>
            <Locale.InForceSince number={adoption.number} date={localTo(organization, adoption.adoptedAt)} />
          </Note>
          <Rows>
            <Row level={3} href="/bylaws" title={<Locale.Bylaws />} meta={bylaws.articles.length > 0 ? <Locale.CountArticles count={bylaws.articles.length} /> : <Locale.NotWrittenYet />} />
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
              meta={toResolve > 0 ? <Locale.InconsistenciesCount count={toResolve} /> : <Locale.InconsistenciesRowNone />}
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
            <Button icon="arrow_forward" iconPosition="end" render={<Link href="/drafts" />} nativeButton={false}>
              <Locale.AllDrafts />
            </Button>
          </Stack>
        </Section>
      ) : null}
    </Page>
  )
}
