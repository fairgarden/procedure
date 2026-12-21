import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { SpecList, SpecListItem } from '@fairgarden/design/data/spec-list'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { draftHandbook, findDraft, historyOf, isFinished, progressOf } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { committeeRef, type KnownGroups, knownIn } from '@fairgarden/procedure/lib/groups'
import { leadOf } from '@fairgarden/procedure/lib/handbook/bodies'
import { LEAD_APPROVES, type Need } from '@fairgarden/procedure/lib/handbook/approval'
import { listedIn } from '@fairgarden/procedure/lib/checklist-page'
import { candidatesIn, isOpen } from '@fairgarden/procedure/lib/handbook/checklist'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook, Organization } from '@fairgarden/procedure/lib/handbook/model'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { inconsistenciesOf, settledSince } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { suggest } from '@fairgarden/procedure/lib/handbook/suggest'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { namesOf, adHocGroupsOf } from '@fairgarden/procedure/lib/people'
import { Checks } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Checks'
import { DraftDetails } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftDetails'
import { CatchUp, NewProcedure, ReviewForm, SaveVersion, VoteForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Problems } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Problems'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { GroupName, groupInSentence, groupsIn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Fold, Folded, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Checklist } from '@fairgarden/procedure/lib/ui/Checklist'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import { countOf, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { keptIn } from '@fairgarden/procedure/lib/kept'
import { LocaleDrafts } from '../_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { catchUp, moveDraft, saveDetails, saveReview, saveScope, saveVersion, saveVote, writeProcedure } from '../actions'
import { settlingOf } from './settling'
import styles from './draft.module.css'

type Props = { params: Promise<DraftParams> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, draft } = await params
  const { tenant: site } = await siteOf(tenant)
  return { title: (await findDraft(site, draft))?.title }
}

/** One thing adopting it takes, and whether it has it. */
async function NeedItem({ need, known, names, organization }: { need: Need; known: KnownGroups; names: Map<string, string>; organization: Organization }) {
  const called = (people: string[]) => people.map((person) => names.get(person) ?? person).join(', ')
  let label
  let detail
  if (need.kind === 'approvals') {
    const group = await groupInSentence(need.from === LEAD_APPROVES ? leadOf(organization) : committeeRef(need.from), known)
    label = <LocaleDraft.NeedApprovals needed={need.needed} group={group} />
    detail = (
      <>
        {need.given.length > 0 ? called(need.given) : <LocaleDraft.NeedApprovalsGiven given={0} needed={need.needed} />}
        {need.alone ? (
          <>
            {' '}
            <LocaleDraft.NeedAlone />
          </>
        ) : null}
      </>
    )
  } else if (need.kind === 'no_objections') {
    label = <LocaleDraft.NeedObjections names={called(need.by)} />
  } else if (need.kind === 'notice') {
    label = <LocaleDraft.NeedNotice days={need.days} />
    detail = need.waived ? <LocaleDraft.NeedNoticeWaived /> : need.until ? <LocaleDraft.NeedNoticeUntil date={localTo(organization, need.until)} /> : <LocaleDraft.NeedNoticeStarts />
  } else if (need.kind === 'effective') {
    label = <LocaleDraft.NeedEffective />
    detail = <LocaleDraft.NeedEffectiveOn date={new Date(`${need.on}T12:00:00Z`)} />
  } else {
    const { vote } = need
    label = <LocaleDraft.NeedVote />
    detail = vote ? (
      <>
        <LocaleDraft.NeedVoteResult for={vote.inFavor} against={vote.against} abstained={vote.abstained} entitled={vote.entitled} />{' '}
        {need.passed ? null : <LocaleDraft.NeedVoteLost />} {need.quorate ? null : <LocaleDraft.NeedVoteInquorate />}{' '}
        {need.afterNotice ? null : <LocaleDraft.NeedVoteEarly />}
      </>
    ) : (
      <LocaleDraft.NeedVoteNone />
    )
  }
  return (
    <SpecListItem label={label}>
      {need.met ? (
        <Badge status="success">
          <LocaleDraft.Met />
        </Badge>
      ) : (
        <Badge variant="static">
          <LocaleDraft.NotMet />
        </Badge>
      )}{' '}
      {detail}
    </SpecListItem>
  )
}

/** What is written so far, to open and change. */
async function Written({ draft, handbook }: { draft: string; handbook: Handbook }) {
  const at = `/drafts/${draft}`
  const [procedures, policies] = [Object.values(handbook.procedures), Object.values(handbook.policies)]
  return (
    <>
      <Stack tight>
        <h3 className={type.typeSubhead}>
          <LocaleDraft.WriteProcedures />
        </h3>
        {procedures.length > 0 ? (
          <Items>
            {procedures.map(({ id, title }) => (
              <Item key={id} href={`${at}/procedures/${id}`} title={title || id} />
            ))}
          </Items>
        ) : (
          <Note>
            <LocaleDraft.NoProceduresYet />
          </Note>
        )}
      </Stack>
      <Stack tight>
        <h3 className={type.typeSubhead}>
          <LocaleDraft.WritePolicies />
        </h3>
        {policies.length > 0 ? (
          <Items>
            {policies.map(({ id, title }) => (
              <Item key={id} href={`${at}/policies/${id}`} title={title || id} />
            ))}
          </Items>
        ) : (
          <Note>
            <LocaleDraft.NoPoliciesYet />
          </Note>
        )}
      </Stack>
    </>
  )
}

/** Every way to write without questions, for whoever wants one. */
async function ByHand({ draft, handbook, place }: { draft: string; handbook: Handbook; place: Place }) {
  const at = `/drafts/${draft}`
  return (
    <>
      <Items>
        <Item href={`${at}/bylaws`} title={<LocaleDraft.EditBylaws />}>
          <LocaleDraft.EditBylawsNote />
        </Item>
        <Item href={`${at}/outline`} title={<LocaleDraft.EditOutline />}>
          <LocaleDraft.EditOutlineNote />
        </Item>
        <Item href={`${at}/structure`} title={<LocaleDraft.EditStructure />}>
          <LocaleDraft.EditStructureNote />
        </Item>
        <Item href={`${at}/inherit`} title={<LocaleDraft.BringIn />}>
          <LocaleDraft.BringInNote />
        </Item>
        <Item href={`${at}/local`} title={<LocaleDraft.EditLocal />}>
          <LocaleDraft.EditLocalNote />
        </Item>
      </Items>
      <Stack tight>
        <h3 className={type.typeSubhead}>
          <LocaleDraft.NewProcedure />
        </h3>
        <Note>
          <LocaleDraft.WriteProceduresNote />
        </Note>
        <NewProcedure
          action={writeProcedure.bind(null, place, draft, await LocaleDraft.FirstChapter.text())}
          chapters={handbook.pnp.chapters.filter(({ id }) => !holderOf(handbook, { kind: 'chapters', id })).map(({ id, title }, index) => ({ value: id, label: title || String(index + 1) }))}
        />
      </Stack>
    </>
  )
}

const REVIEWED = {
  approve: LocaleDraft.SaidApprove,
  changes: LocaleDraft.SaidChanges,
  comment: LocaleDraft.SaidComment,
}

/**
 * A draft: what it is for, what is in it, and how far it has got. Read by
 * anyone signed in; written on by whoever it was started by, and the groups
 * working on it.
 */
export default async function DraftPage({ params }: Props) {
  const { site, place, standing, draft, editable } = await draftOf(params)
  const [handbook, progress, history, adHoc, kept] = await Promise.all([
    draftHandbook(draft),
    progressOf(draft),
    historyOf(draft),
    adHocGroupsOf(site.tenant),
    keptIn(site.tenant),
  ])
  // What it was written from that has been improved since, for whoever is writing it.
  const improved = editable && draft.state === 'open' ? countOf(updatesIn(handbook, kept)) : 0
  // Where its documents disagree with themselves, and what of that it has settled of what is in force.
  const disagreeing = editable && draft.state === 'open' ? inconsistenciesOf(handbook).length : 0
  const settledHere = editable && draft.state === 'open' ? settledSince(handbook, progress.current).length : 0
  const { checks, conflicts, needs, reviews, vote, changed, touched } = progress
  const names = await namesOf(site.tenant, [
    draft.author,
    ...history.flatMap(({ author, contributors }) => [author, ...contributors]),
    ...reviews.map(({ person }) => person),
    ...(draft.scopeBy ? [draft.scopeBy] : []),
  ], await Locale.Unnamed.text())
  // The draft's own, for a blank slate: there is none in force to go by.
  const organization = progress.inForce ? progress.current.organization : handbook.organization
  const nameOf = (sub: string) => names.get(sub) ?? sub
  // As the draft would have them too: a committee it makes can be given work in it.
  const known = knownIn({ ...handbook, committees: { ...progress.current.committees, ...handbook.committees } }, adHoc)
  const finished = isFinished(draft)
  const behind = !finished && draft.base !== (progress.inForce?.commit ?? null)
  const options = groupsIn(known).map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))
  const mine = draft.groups.filter((group) => standing.groups.includes(group))
  const saved = draft.head !== null && draft.head !== draft.base
  const move = moveDraft.bind(null, place, draft.id, await LocaleDraft.VersionSent.text())
  const inSentence = new Map(await Promise.all(draft.groups.concat(history.flatMap(({ group }) => group ?? [])).map(async (group) => [group, await groupInSentence(group, known)] as const)))

  // What is wrong with it as it is now, rather than when it was last saved.
  const errors = finished || !editable ? [] : problemsIn(handbook).filter(({ level }) => level === 'error')
  const written = saved || draft.working !== null
  // What it settles and is not in force yet is still being drafted.
  const listed = listedIn(handbook, draft.id, progress.current)
  const open = listed.find(({ standing }) => standing !== 'drafting' && isOpen(standing))
  // Until something is written, and for a title that says something: otherwise it would be the list again.
  const offered = candidatesIn(handbook)
  const fitting = !written && suggest(draft.title, offered, offered.length).length < offered.length ? suggest(draft.title, offered, 3) : []
  // Something has been adopted since, or they did not pass: there is something to do about it, so it is in view.
  const checking = saved && !draft.working && !finished && (!checks || !checks.passed)
  const said = (
    <>
      {checks ? (
        <Checks report={checks.report} handbook={progress.merged} draft={editable ? draft.id : undefined} />
      ) : (
        <Note>{saved ? <LocaleDraft.ChecksStale /> : <LocaleDraft.ChecksNone />}</Note>
      )}
      {saved && !finished && standing.drafts && !checks ? (
        <OneButton action={move} intent="check">
          <LocaleDraft.RunChecks />
        </OneButton>
      ) : null}
    </>
  )
  // Somebody who has approved it has done their part.
  const approved = reviews.findLast(({ person, verdict, commit }) => person === standing.sub && verdict !== 'comment' && commit === draft.head)?.verdict === 'approve'
  const review = draft.head ? (
    <ReviewForm
      key={reviews.length}
      action={saveReview.bind(null, place, draft.id)}
      seen={draft.head}
      mayApprove={standing.leads || standing.committees.length > 0}
    />
  ) : null
  // To the next thing on the list: the one thing to do while there is nothing yet, and one of two after that.
  const goOn =
    editable && open ? (
      <Button variant={written ? undefined : 'solid'} render={<Link href={open.href} />} nativeButton={false}>
        {written ? <LocaleDraft.GoOnWith title={open.item.title} /> : <LocaleDraft.StartWithItem title={open.item.title} />}
      </Button>
    ) : null
  // Among the ways to write, for somebody who is writing; and to read, for anybody else.
  const agent = (
    <Button render={<Link href={`/drafts/${draft.id}/agent`} />} nativeButton={false}>
      <LocaleDrafts.UseAgent />
    </Button>
  )
  const reading = (
    <>
      <Button render={<Link href={`/print/all?draft=${draft.id}`} />} nativeButton={false}>
        <LocaleDraft.ReadDraft />
      </Button>
      {/* Before anything is in force, all of it is new. */}
      {progress.inForce ? (
        <Button render={<Link href={`/drafts/${draft.id}/changes`} />} nativeButton={false}>
          <LocaleDraft.SeeChanges />
        </Button>
      ) : null}
      {editable && draft.state === 'open' ? null : agent}
    </>
  )

  return (
    <Page
      eyebrow={<LocaleDraft.Draft />}
      title={draft.title}
      lede={
        <>
          <DraftState state={draft.state} /> <LocaleDrafts.ByAuthor name={nameOf(draft.author)} />
        </>
      }
    >
      {draft.state === 'adopted' ? (
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleDraft.AdoptedTitle />}>
          <LocaleDraft.AdoptedNote />
        </Alert>
      ) : null}
      {draft.state === 'closed' ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDraft.ClosedTitle />} />
      ) : null}
      <Prose>{draft.summary ?? undefined}</Prose>
      {draft.groups.length > 0 ? (
        <Note>
          <LocaleDraft.WorkedOnBy />:{' '}
          {draft.groups.map((group, index) => (
            <span key={group}>
              {index > 0 ? ', ' : null}
              <GroupName group={group} known={known} />
            </span>
          ))}
        </Note>
      ) : null}
      {behind ? (
        <Section title={<LocaleDraft.BehindTitle />}>
          <Note>
            <LocaleDraft.BehindNote />
          </Note>
          {conflicts.length > 0 ? (
            <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDraft.SettleTitle />}>
              <LocaleDraft.SettleNote />
            </Alert>
          ) : null}
          {editable ? (
            <CatchUp action={catchUp.bind(null, place, draft.id)} conflicts={settlingOf(conflicts, progress.merged, progress.current)} />
          ) : null}
        </Section>
      ) : null}

      {improved > 0 ? (
        <Section title={<LocaleDraft.UpdatesWaiting count={improved} />}>
          <Note>
            <LocaleDraft.UpdatesWaitingNote />
          </Note>
          <Stack row>
            <Button render={<Link href={`/drafts/${draft.id}/updates`} />} nativeButton={false}>
              <LocaleDraft.UpdatesSee />
            </Button>
          </Stack>
        </Section>
      ) : null}

      {disagreeing > 0 || settledHere > 0 ? (
        <Section title={disagreeing > 0 ? <LocaleDraft.InconsistenciesWaiting count={disagreeing} /> : <LocaleDraft.InconsistenciesSettledHere count={settledHere} />}>
          <Note>{disagreeing > 0 ? <LocaleDraft.InconsistenciesWaitingNote /> : <LocaleDraft.InconsistenciesSettledNote />}</Note>
          <Stack row>
            <Button render={<Link href={`/drafts/${draft.id}/inconsistencies`} />} nativeButton={false}>
              <LocaleDraft.InconsistenciesSee />
            </Button>
          </Stack>
        </Section>
      ) : null}

      {draft.state === 'open' ? (
        <Section title={editable ? <LocaleDraft.Next /> : undefined}>
          {!editable ? (
            <p>
              <LocaleDraft.BeingWritten name={nameOf(draft.author)} />
            </p>
          ) : errors.length > 0 ? (
            <>
              <p>
                <LocaleDraft.NextFix />
              </p>
              <Problems problems={errors} handbook={handbook} draft={draft.id} />
            </>
          ) : (
            <p>{!written ? <LocaleDraft.NextNothing /> : open ? <LocaleDraft.NextMore /> : <LocaleDraft.NextDone />}</p>
          )}
          {editable && written && errors.length === 0 && !behind ? (
            <OneButton
              action={move}
              intent="review"
              solid
              beside={
                <>
                  {goOn}
                  {reading}
                </>
              }
            >
              <LocaleDraft.AskForReview />
            </OneButton>
          ) : (
            <Stack row>
              {goOn}
              {written || !editable ? reading : null}
            </Stack>
          )}
          {checking ? said : null}
        </Section>
      ) : null}

      {finished ? <Stack row>{reading}</Stack> : null}

      {editable && draft.state === 'open' ? (
        <Section title={<Locale.Checklist />}>
          {/* What its title is about comes first; and then the list. */}
          {fitting.length > 0 ? (
            <Stack tight>
              <h3 className={type.typeSubhead}>
                <LocaleDraft.ForThisDraft title={draft.title} />
              </h3>
              <Items>
                {fitting.map(({ start, title: named, about }) => (
                  <Item key={start} href={start.startsWith('item:') ? `/drafts/${draft.id}/checklist/${start.slice('item:'.length)}` : `/drafts/${draft.id}/starters/${start.slice('starter:'.length)}`} title={named}>
                    {about}
                  </Item>
                ))}
              </Items>
            </Stack>
          ) : null}
          <Checklist listed={listed} />
          <Stack row>
            <Button render={<Link href={`/drafts/${draft.id}/starters`} />} nativeButton={false}>
              <LocaleDraft.SomethingElse />
            </Button>
            <Button render={<Link href={`/drafts/${draft.id}/checklist`} />} nativeButton={false}>
              <LocaleDraft.ChecklistAll />
            </Button>
            {agent}
          </Stack>
        </Section>
      ) : null}

      {draft.state === 'review' ? (
        <Section title={<LocaleDraft.Review />}>
          <p>{progress.ready ? <LocaleDraft.ReviewReady /> : <LocaleDraft.ReviewNote />}</p>
          {progress.ready && standing.officer ? (
            <OneButton action={move} intent="adopt" solid beside={reading}>
              <LocaleDraft.Adopt />
            </OneButton>
          ) : (
            <Stack row>{reading}</Stack>
          )}
          {draft.working && editable ? (
            <Stack tight>
              <p>
                <LocaleDraft.ChangedSinceSent />
              </p>
              <OneButton action={move} intent="review" solid>
                <LocaleDraft.SendChanges />
              </OneButton>
            </Stack>
          ) : null}
          {checking ? said : null}
          {needs.length > 0 && changed.length > 0 ? (
            <SpecList>
              {needs.map((need, index) => (
                <NeedItem key={index} need={need} known={known} names={names} organization={organization} />
              ))}
            </SpecList>
          ) : (
            <Note>
              <LocaleDraft.NeedsNothing />
            </Note>
          )}
          {draft.state === 'review' && draft.head ? (
            <>
              {touched.bylaws && draft.priorAt && draft.announcedCommit === draft.head ? (
                draft.scopeBy ? (
                  <Note>
                    <LocaleDraft.ScopeRuled name={nameOf(draft.scopeBy)} date={localTo(organization, draft.priorAt)} />
                  </Note>
                ) : (
                  <Section title={<LocaleDraft.Scope />}>
                    <p>
                      <LocaleDraft.ScopeNote date={localTo(organization, draft.priorAt)} />
                    </p>
                    <Stack row>
                      <Button render={<Link href={`/drafts/${draft.id}/changes?since=announced`} />} nativeButton={false}>
                        <LocaleDraft.ScopeSee />
                      </Button>
                    </Stack>
                    {standing.officer ? (
                      <OneButton action={saveScope.bind(null, place, draft.id, draft.head)} intent="within">
                        <LocaleDraft.ScopeWithin />
                      </OneButton>
                    ) : null}
                  </Section>
                )
              ) : null}
              {standing.officer && touched.bylaws ? (
                <Folded title={<LocaleDraft.RecordVote />}>
                  <VoteForm action={saveVote.bind(null, place, draft.id)} seen={draft.head} vote={vote ?? null} />
                </Folded>
              ) : null}
              {standing.drafts && approved ? <Folded title={<LocaleDraft.ReviewAgain />}>{review}</Folded> : null}
              {standing.drafts && !approved ? <Section title={<LocaleDraft.YourReview />}>{review}</Section> : null}
              {editable ? (
                <OneButton action={move} intent="reopen">
                  <LocaleDraft.TakeBack />
                </OneButton>
              ) : null}
            </>
          ) : null}
        </Section>
      ) : null}

      {reviews.length > 0 ? (
        <Stack>
          {reviews.map(({ id, person, verdict, body, commit }) => {
            const Said = REVIEWED[verdict]
            return (
              <div key={id}>
                <p>
                  <strong>
                    <Said name={nameOf(person)} />
                  </strong>{' '}
                  {commit === draft.head ? null : <LocaleDraft.OnEarlierVersion />}
                </p>
                <Prose>{body ?? undefined}</Prose>
              </div>
            )
          })}
        </Stack>
      ) : null}

      <Folds>
        {editable ? (
          <Fold value="written" title={<LocaleDraft.SoFar />} note={<LocaleDraft.SoFarNote procedures={Object.keys(handbook.procedures).length} policies={Object.keys(handbook.policies).length} />}>
            <Written draft={draft.id} handbook={handbook} />
          </Fold>
        ) : null}
        {editable ? (
          <Fold value="by-hand" title={<LocaleDraft.ByHand />} note={<LocaleDraft.ByHandNote />}>
            <ByHand draft={draft.id} handbook={handbook} place={place} />
          </Fold>
        ) : null}
        <Fold value="versions" title={<LocaleDraft.SavedVersions />} note={<LocaleDraft.SavedVersionsNote />}>
          {draft.working && editable ? (
            <Stack tight>
              <h3 className={type.typeSubhead}>
                <LocaleDraft.UnsavedTitle />
              </h3>
              <Note>
                <LocaleDraft.UnsavedNote />
              </Note>
              <SaveVersion
                action={saveVersion.bind(null, place, draft.id)}
                groups={mine.map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))}
              />
            </Stack>
          ) : null}
          {history.length > 0 ? (
            <ol className={styles.history}>
              {history.map(({ id, author, contributors, group, message, parents, createdAt }) => {
                const others = contributors.filter((person) => person !== author).map(nameOf)
                const named = group ? inSentence.get(group) : undefined
                return (
                  <li key={id}>
                    <p>{parents.length > 1 ? <LocaleDraft.CaughtUp /> : message}</p>
                    <Note>
                      {named ? (
                        <LocaleDraft.SavedByFor name={nameOf(author)} group={named} date={localTo(organization, createdAt)} />
                      ) : (
                        <LocaleDraft.SavedBy name={nameOf(author)} date={localTo(organization, createdAt)} />
                      )}
                      {others.length > 0 ? (
                        <>
                          {'. '}
                          <LocaleDraft.WithOthers names={others.join(', ')} />
                        </>
                      ) : null}
                    </Note>
                  </li>
                )
              })}
            </ol>
          ) : (
            <Note>
              <LocaleDraft.NoVersionsYet />
            </Note>
          )}

          {checking ? null : said}
        </Fold>
        {editable ? (
          <Fold value="about" title={<LocaleDraft.EditDetails />} note={<LocaleDraft.EditDetailsNote />}>
            <DraftDetails action={saveDetails.bind(null, place, draft.id)} groups={options} submit={<LocaleDraft.SaveDetails />} draft={draft} />
            {draft.author === standing.sub || standing.officer ? (
              <OneButton action={move} intent="close" destructive>
                <LocaleDraft.GiveUp />
              </OneButton>
            ) : null}
          </Fold>
        ) : null}
      </Folds>
    </Page>
  )
}
