import { Fragment } from 'react'
import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import { ActivityFeed, ActivityItem } from '@fairgarden/design/content/activity'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { adoptionOfDraft, baseHandbook, draftHandbook, findDraft, historyOf, isFinished, progressOf, savedHandbook } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { BOARD, committeeRef, groupName, type KnownGroups, knownIn } from '@fairgarden/procedure/lib/groups'
import { capitalize, listInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { leadOf } from '@fairgarden/procedure/lib/handbook/bodies'
import { BOARD_APPROVES, LEAD_APPROVES, type Need, type Vote } from '@fairgarden/procedure/lib/handbook/approval'
import { leftIn, listedIn, stageOfDraft, stagesIn } from '@fairgarden/procedure/lib/checklist-page'
import { changesBeside } from '@fairgarden/procedure/lib/draft-contents'
import { canonical, type ChangeKind } from '@fairgarden/procedure/lib/handbook/files'
import { candidatesIn, oursIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { waitsFor } from '@fairgarden/procedure/lib/handbook/agreed'
import { bindingsIn } from '@fairgarden/procedure/lib/handbook/bindings'
import { aYearAgo, localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { readersBetween } from '@fairgarden/procedure/lib/handbook/readers'
import { goesToRepository, isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { inconsistenciesOf, settledSince } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { foundersIn } from '@fairgarden/procedure/lib/handbook/library/founding'
import { inOrder } from '@fairgarden/procedure/lib/handbook/placement'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { suggest, suggestOurs } from '@fairgarden/procedure/lib/handbook/suggest'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { adHocGroupsOf, bodiesOn, namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import { pullOf } from '@fairgarden/procedure/lib/pulls'
import { signsFor } from '@fairgarden/procedure/lib/signatures'
import { refersFor } from '@fairgarden/procedure/lib/referrals'
import { ReferForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Referring'
import { Checks } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Checks'
import { ReadByShort } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadBy'
import { DraftDetails } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftDetails'
import { CatchUp, NewProcedure, ReviewForm, SaveVersion, VoteForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Problems } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Problems'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { GroupName, groupInSentence, groupsIn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Fold, Folded, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { CHANGES, changedTitle } from '@fairgarden/procedure/lib/ui/Changes'
import { MilestoneNow } from '@fairgarden/procedure/lib/ui/Checklist'
import { RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { ForKeepers, OnItsWay } from '@fairgarden/procedure/lib/ui/OnItsWay'
import { siteOf } from '@fairgarden/procedure/lib/site-request'
import { countOf, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { asTheyAre, keptIn } from '@fairgarden/procedure/lib/kept'
import { LocaleDrafts } from '../_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { catchUp, moveDraft, referDraft, saveDetails, saveReview, saveScope, saveVersion, saveVote, sendAlso, writeProcedure } from '../actions'
import { settlingOf } from './settling'
import styles from './draft.module.css'

type Props = { params: Promise<DraftParams> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, draft } = await params
  const { tenant: site } = await siteOf(tenant)
  return { title: (await findDraft(site, draft))?.title }
}

/** How a vote went, as whoever wrote it down has it: each count beside the others, and how many there were who could have voted. */
function Tally({ vote: { inFavor, against, abstained, entitled } }: { vote: Vote }) {
  const voted = inFavor + against + abstained
  return (
    <MotionTally className={styles.tally} total={voted} threshold={<LocaleDraft.VoteTurnout voted={voted} entitled={entitled} />}>
      <MotionTallyRow label={<LocaleDraft.VoteFor />} count={inFavor} />
      <MotionTallyRow label={<LocaleDraft.VoteAgainst />} count={against} />
      <MotionTallyRow label={<LocaleDraft.VoteAbstained />} count={abstained} />
    </MotionTally>
  )
}

/** One thing adopting it takes, and whether it has it. */
async function NeedItem({ need, known, names, inForce: { organization, policies } }: { need: Need; known: KnownGroups; names: Map<string, string>; /** What it is held to. */ inForce: Handbook }) {
  const called = (people: string[]) => people.map((person) => names.get(person) ?? person).join(', ')
  let label
  let detail
  let tally
  if (need.kind === 'approvals') {
    const group = await groupInSentence(need.from === LEAD_APPROVES ? leadOf(organization) : need.from === BOARD_APPROVES ? BOARD : committeeRef(need.from), known)
    label = <LocaleDraft.NeedApprovals needed={need.needed} group={group} />
    detail = (
      <>
        {need.given.length > 0 ? called(need.given) : <LocaleDraft.NeedApprovalsGiven given={0} needed={need.needed} />}
        {need.insteadOf ? (
          <>
            {' '}
            <LocaleDraft.NeedInsteadOf committee={listInEnglish(need.insteadOf.map((id) => groupName(committeeRef(id), known) ?? id), 'and')} />
          </>
        ) : null}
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
  } else if (need.kind === 'consent') {
    label = <LocaleDraft.NeedConsent by={capitalize(need.by)} />
    detail = need.on ? <LocaleDraft.NeedConsentOn date={new Date(`${need.on}T12:00:00Z`)} /> : <LocaleDraft.NeedConsentNone />
  } else if (need.kind === 'members') {
    const { vote, because, lost, ahead, alsoAsk } = need
    label = <LocaleDraft.NeedMembers />
    tally = vote ? <Tally vote={vote} /> : undefined
    detail = vote && !ahead && !lost && because.length === 0 && need.rules.length === 0 ? undefined : (
      <>
        {vote ? null : <LocaleDraft.NeedVoteNone />}{' '}
        {ahead ? <LocaleDraft.NeedMembersAhead /> : null} {lost ? <LocaleDraft.NeedVoteLost /> : null} {because.join(' ')}{' '}
        {need.rules.length > 0 ? <LocaleDraft.NeedMembersBy /> : null}{' '}
        {need.rules.map((id, index) => (
          <Fragment key={id}>
            {index > 0 ? ', ' : null}
            <Link href={`/policies/${id}`}>{policies[id].title}</Link>
          </Fragment>
        ))}{' '}
        {need.met && alsoAsk.length > 0 ? <LocaleDraft.NeedMembersAlso /> : null}
      </>
    )
  } else {
    const { vote } = need
    label = <LocaleDraft.NeedVote />
    tally = vote ? <Tally vote={vote} /> : undefined
    detail = vote ? need.met ? undefined : (
      <>
        {need.passed ? null : <LocaleDraft.NeedVoteLost />} {need.quorate ? null : <LocaleDraft.NeedVoteInquorate />}{' '}
        {need.afterNotice ? null : <LocaleDraft.NeedVoteEarly />}
      </>
    ) : (
      <LocaleDraft.NeedVoteNone />
    )
  }
  return (
    <Item title={label} standing={need.met ? 'settled' : 'open'} action={tally}>
      {detail}
    </Item>
  )
}

/** How much of what a draft changes is for anyone who comes by, and which: said before it is adopted, since what somebody has read cannot be taken back. */
function WhoReads({ draft, before, handbook }: { draft: string; before: Handbook; handbook: Handbook }) {
  const { open, closed } = readersBetween(before, handbook)
  if (open.length + closed.length === 0) return null
  return (
    <Section title={<LocaleDraft.OpensTitle />}>
      {open.length > 0 ? (
        <>
          <p>
            <LocaleDraft.OpensCount count={open.length} />
          </p>
          <Folded title={<LocaleDraft.OpensWhich />}>
            <Items>
              {open.map(({ id, readers }) => (
                <Item key={id} href={`/drafts/${draft}/policies/${id}`} title={handbook.policies[id].title || id} meta={<ReadByShort readers={readers} />} />
              ))}
            </Items>
          </Folded>
        </>
      ) : null}
      {closed.length > 0 ? (
        <Stack tight>
          <p>
            <LocaleDraft.Closes />
          </p>
          <Items>
            {closed.map((id) => (
              <Item key={id} href={`/drafts/${draft}/policies/${id}`} title={handbook.policies[id].title || id} />
            ))}
          </Items>
        </Stack>
      ) : null}
    </Section>
  )
}

/** What is written so far, to open and change. */
function Written({ draft, handbook }: { draft: string; handbook: Handbook }) {
  const at = `/drafts/${draft}`
  const kinds = [
    { kind: 'procedures' as const, title: <LocaleDraft.WriteProcedures />, none: <LocaleDraft.NoProceduresYet />, things: inOrder(handbook, 'procedures') },
    { kind: 'policies' as const, title: <LocaleDraft.WritePolicies />, none: <LocaleDraft.NoPoliciesYet />, things: inOrder(handbook, 'policies') },
  ]
  return kinds.map(({ kind, title, none, things }) => (
    <Stack tight key={kind}>
      <h3 className={type.typeSubhead}>{title}</h3>
      {things.length > 0 ? (
        <Items>
          {things.map(({ id, title: named }) => (
            <Item key={id} href={`${at}/${kind}/${id}`} title={named || id} />
          ))}
        </Items>
      ) : (
        <Note>{none}</Note>
      )}
    </Stack>
  ))
}

/** Where a file of the documents is changed, for one that is not a policy or a procedure. */
const EDITORS: readonly (readonly [start: string, page: string])[] = [
  ['bylaws/', 'bylaws'],
  ['pnp/', 'outline'],
  ['checklist', 'checklist'],
  ['inconsistencies', 'inconsistencies'],
  ['origins/', 'inherit'],
  ['affiliations/', 'affiliates'],
  ['affiliates/', 'affiliates'],
  ['', 'structure'],
]

/** How many changes are listed before it is the page of them that says the rest. */
const LISTED = 12

/** What a draft changes of what is in force, each to go on with: all of it, or what is left of it `beside` what is listed over this. */
function ChangedSoFar({
  draft,
  changes,
  before,
  handbook,
  linked = true,
  beside = false,
}: {
  draft: string
  changes: readonly { path: string; change: ChangeKind }[]
  before: Handbook
  handbook: Handbook
  /** For whoever is writing it: each goes to where it is changed. */
  linked?: boolean
  /** Under a line of its own, and with nothing said where there is none. */
  beside?: boolean
}) {
  const at = new Map(oursIn(handbook).map(({ start, to }) => [start, to]))
  const hrefOf = (path: string): string | undefined => {
    const [, kind, id] = /^(policies|procedures)\/(.+)\.json$/.exec(path) ?? []
    if (kind) return at.get(`${kind}:${id}`)
    return EDITORS.find(([start]) => path.startsWith(start))![1]
  }
  if (changes.length === 0) {
    return beside ? null : (
      <Note>
        <LocaleDraft.ChangedNothing />
      </Note>
    )
  }
  return (
    <>
      {beside ? (
        <h3 className={type.typeSubhead}>
          <LocaleDraft.AlsoChanged />
        </h3>
      ) : null}
      <Items>
        {changes.slice(0, LISTED).map(({ path, change }) => {
          const to = change === 'removed' || !linked ? undefined : hrefOf(path)
          return <Item key={path} href={to && `/drafts/${draft}/${to}`} title={changedTitle(path, [handbook, before])} meta={CHANGES[change]} />
        })}
      </Items>
      {changes.length > LISTED ? (
        <Note>
          <LocaleDraft.ChangedMore count={changes.length - LISTED} />
        </Note>
      ) : null}
    </>
  )
}

/** Every way to write without questions, for whoever wants one: what most reach for first, and what only an organization with groups of its own needs folded away. */
async function ByHand({ draft, handbook, place }: { draft: string; handbook: Handbook; place: Place }) {
  const at = `/drafts/${draft}`
  return (
    <>
      <Stack tight>
        <h3 className={type.typeSubhead}>
          <LocaleDraft.NewProcedure />
        </h3>
        <Note>
          <LocaleDraft.WriteProceduresNote />
        </Note>
        <NewProcedure
          action={writeProcedure.bind(null, place, draft, await LocaleDraft.FirstChapter.text())}
          chapters={handbook.pnp.chapters.filter(({ id }) => !isFixed(handbook, { kind: 'chapters', id })).map(({ id, title }, index) => ({ value: id, label: title || String(index + 1) }))}
        />
      </Stack>
      <Items>
        <Item href={`${at}/bylaws`} title={<LocaleDraft.EditBylaws />}>
          <LocaleDraft.EditBylawsNote />
        </Item>
        <Item href={`${at}/structure`} title={<LocaleDraft.EditStructure />}>
          <LocaleDraft.EditStructureNote />
        </Item>
        <Item href={`${at}/outline`} title={<LocaleDraft.EditOutline />}>
          <LocaleDraft.EditOutlineNote />
        </Item>
      </Items>
      <Folded title={<LocaleDraft.ForGroupsOfYours />}>
        <Items>
          <Item href={`${at}/affiliates`} title={<LocaleDraft.EditAffiliates />}>
            <LocaleDraft.EditAffiliatesNote />
          </Item>
          <Item href={`${at}/local`} title={<LocaleDraft.EditLocal />}>
            <LocaleDraft.EditLocalNote />
          </Item>
        </Items>
      </Folded>
    </>
  )
}

const REVIEWED = {
  approve: LocaleDraft.DidApprove,
  changes: LocaleDraft.DidChanges,
  comment: LocaleDraft.DidComment,
}

/** The same of a version that has been changed since: what was approved is not what is there now. */
const REVIEWED_EARLIER = {
  approve: LocaleDraft.DidApproveEarlier,
  changes: LocaleDraft.DidChangesEarlier,
  comment: LocaleDraft.DidCommentEarlier,
}

/**
 * A draft: what it is for, what is in it, and how far it has got. Read by
 * anyone signed in; written on by whoever it was started by, and the groups
 * working on it.
 */
export default async function DraftPage({ params }: Props) {
  const { site, place, standing, draft, editable } = await draftOf(params)
  // The documents it has, and the same with what its checklist goes by: only the first is what it changes.
  const own = await draftHandbook(draft)
  const [handbook, progress, history, adHoc, kept, pull] = await Promise.all([
    asTheyAre(site, own),
    progressOf(draft),
    historyOf(draft),
    adHocGroupsOf(site.tenant),
    keptIn(site.tenant),
    pullOf(site.tenant, draft.id),
  ])
  // What it was written from that has been improved since, for whoever is writing it.
  const improved = editable && draft.state === 'open' ? countOf(updatesIn(handbook, kept)) : 0
  // Where its documents disagree with themselves, and what of that it has settled of what is in force.
  const disagreeing = editable && draft.state === 'open' ? inconsistenciesOf(handbook).length : 0
  const settledHere = editable && draft.state === 'open' ? settledSince(handbook, progress.current).length : 0
  const { checks, conflicts, needs, reviews, vote, changed, touched } = progress
  const consent = needs.find((need) => need.kind === 'consent')
  const names = await namesOf(site.tenant, [
    draft.author,
    ...history.flatMap(({ author, contributors }) => [author, ...contributors]),
    ...reviews.map(({ person }) => person),
    ...(draft.scopeBy ? [draft.scopeBy] : []),
    ...draft.referrals.map(({ by }) => by),
  ], await Locale.Unnamed.text())
  names.set(BY_REPOSITORY, await LocaleDrafts.AnUpdate.text())
  // The draft's own, for a blank slate: there is none in force to go by.
  const organization = progress.inForce ? progress.current.organization : handbook.organization
  const nameOf = (sub: string) => names.get(sub) ?? sub
  // As the draft would have them too: a committee it makes can be given work in it.
  const known = knownIn({ ...handbook, committees: { ...progress.current.committees, ...handbook.committees } }, adHoc)
  const finished = isFinished(draft)
  // Where what it changes is kept, which is the one thing about it that is any different.
  const toRepository = goesToRepository(own)
  // What it goes by that is not there, and nobody has said may be.
  const needed = (draft.state !== 'adopted' && draft.state !== 'closed' && toRepository && pull?.needs) || []
  const behind = !finished && draft.base !== (progress.inForce?.commit ?? null)
  const options = groupsIn(known).map((group) => ({ value: group, label: <GroupName group={group} known={known} /> }))
  const mine = bodiesOn(draft).filter((group) => standing.groups.includes(group))
  // What somebody's own committee can leave to another: of those in force, which is whose approval counts.
  const refers = await refersFor(site.tenant, progress.current, standing)
  const committeeName = (id: string) => groupName(committeeRef(id), known) ?? id
  const asOption = (id: string) => ({ value: id, label: committeeName(id) })
  const referring = refers.filter((id) => !draft.referrals.some(({ from }) => from === id))
  const elsewhere = Object.keys(progress.current.committees).filter((id) => referring.length > 1 || id !== referring[0])
  const saved = draft.head !== null && draft.head !== draft.base
  const move = moveDraft.bind(null, place, draft.id, await LocaleDraft.VersionSent.text())
  const inSentence = new Map(await Promise.all(bodiesOn(draft).concat(history.flatMap(({ group }) => group ?? [])).map(async (group) => [group, await groupInSentence(group, known)] as const)))

  const when = (at: Date) => (
    <time dateTime={at.toISOString()}>
      <LocaleDraft.SaidWhen date={localTo(organization, at)} />
    </time>
  )
  // What was said of it, and when it was sent to be: nobody is kept as who did that. Changes sent while it is in review leave that time as it is, since notice runs from it.
  const trail = [...reviews.map((review) => ({ at: review.createdAt, review })), ...(draft.reviewAt ? [{ at: draft.reviewAt, review: undefined }] : [])].toSorted((one, other) => other.at.getTime() - one.at.getTime())

  // What is wrong with it as it is now, rather than when it was last saved.
  const errors = finished || !editable ? [] : problemsIn(own).filter(({ level }) => level === 'error')
  const written = saved || draft.working !== null
  // What it settles and is not in force yet is still being drafted.
  const listed = listedIn(handbook, draft.id, progress.current)
  // One milestone at most: what is left of the one it is about, and not of everything there is.
  const stage = stagesIn(listed, stageOfDraft(listed)).find(({ state }) => state === 'now')
  const open = stage ? leftIn(stage.things)[0] : undefined
  // What it writes of the list, which is not in force yet.
  const drafted = listed.filter(({ standing }) => standing === 'drafting')
  // After the first, a draft most often changes something there is already: that leads, and the list of what there could be is folded away.
  const later = Boolean(progress.inForce) && draft.kind !== 'checklist' && editable && draft.state === 'open'
  const ours = later && !written ? oursIn(handbook) : []
  const quoted = ours.filter(({ title }) => draft.title === title || draft.title.includes(`“${title}”`)).slice(0, 1)
  const meant = quoted.length > 0 ? quoted : suggestOurs(draft.title, ours)
  const changing = later && (written || meant.length > 0)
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
  // To the next thing in its milestone: the one thing to do while there is nothing yet, and one of two after that.
  const goOn = changing ? (
    written ? null : (
      <Button variant="solid" icon="edit" render={<Link href={`/drafts/${draft.id}/${meant[0].to}`} />} nativeButton={false}>
        <LocaleDraft.ChangeIt title={meant[0].title} />
      </Button>
    )
  ) : editable && open ? (
      <Button variant={written ? undefined : 'solid'} icon={written ? 'add' : 'arrow_forward'} render={<Link href={open.href} />} nativeButton={false}>
        {written ? <LocaleDraft.GoOnWith title={open.item.title} /> : <LocaleDraft.StartWithItem title={open.item.title} />}
      </Button>
    ) : null
  const founding = handbook.pnp.chapters.find(({ policies }) => policies.some((id) => foundersIn(handbook.policies[id]).length > 0))
  // What it started from: what it changes is what differs from that.
  const base = await baseHandbook(draft)
  const adoption = draft.state === 'adopted' ? await adoptionOfDraft(site.tenant, draft.id) : undefined
  // An agreement it wrote, or changed, binds nobody until both have signed it. One that was waiting already is none of this draft's.
  const wrote = (id: string) => Object.hasOwn(own.policies, id) && (!Object.hasOwn(base.policies, id) || canonical(own.policies[id]) !== canonical(base.policies[id]))
  const signs = signsFor(progress.current, standing)
  const unsigned = adoption ? bindingsIn(progress.current).filter((binding) => wrote(binding.id) && (waitsFor(progress.current, binding, 'us') || waitsFor(progress.current, binding, 'them'))) : []
  // To read all of it, and what it changes: for whoever is writing, and for whoever is asked what they think.
  const reading = (
    <>
      <Button icon="visibility" render={<Link href={`/print/all?draft=${draft.id}`} />} nativeButton={false}>
        <LocaleDraft.ReadDraft />
      </Button>
      {/* For those it names to sign, where they meet to adopt it. */}
      {founding && !progress.current.pnp.chapters.some(({ id }) => id === founding.id) ? (
        <Button icon="print" render={<Link href={`/print/chapters/${founding.id}?draft=${draft.id}`} />} nativeButton={false}>
          <LocaleDraft.PrintToSign title={founding.title} />
        </Button>
      ) : null}
      {/* Before anything is in force, all of it is new; and once it is in force itself, nothing of it is. What is typed and not saved yet is a change as much as what is. */}
      {progress.inForce && draft.state !== 'adopted' && (written || changed.length > 0) ? (
        <Button icon="difference" render={<Link href={`/drafts/${draft.id}/changes`} />} nativeButton={false}>
          <LocaleDraft.SeeChanges />
        </Button>
      ) : null}
      {/* For whoever is reading it: to ask an agent of their own about it. Whoever is writing has it among the ways to add to it. */}
      {editable && draft.state === 'open' ? null : (
        <Button icon="smart_toy" variant="text" render={<Link href={`/drafts/${draft.id}/agent`} />} nativeButton={false}>
          <LocaleDraft.AskAgentAbout />
        </Button>
      )}
    </>
  )
  // In review, what somebody is asked to agree to is what was sent: what has been typed since is not theirs to see yet.
  const unsent = draft.state === 'review' && draft.working !== null
  const sentOwn = unsent ? await savedHandbook(draft) : own
  const sent = unsent ? await asTheyAre(site, sentOwn) : handbook
  const sentDrafted = unsent ? listedIn(sent, draft.id, progress.current).filter(({ standing }) => standing === 'drafting') : drafted
  // What it has in it: what it checks off, and whatever else it writes or changes, which no item on the list accounts for.
  const inside = (linked: boolean) => {
    const [checked, documents, shown] = linked ? [drafted, own, handbook] : [sentDrafted, sentOwn, sent]
    return (
      <>
        {checked.length > 0 ? (
          <Items>
            {checked.map(({ item, href }) => (
              <Item key={item.id} href={linked ? href : undefined} title={item.title} standing="drafting">
                {item.asks}
              </Item>
            ))}
          </Items>
        ) : null}
        {/* Whatever else it writes or changes, in force or not: before anything is, all of it is new, and most of that is what the list above wrote. */}
        <ChangedSoFar draft={draft.id} changes={changesBeside(base, documents, shown, checked)} before={base} handbook={documents} linked={linked} beside={checked.length > 0} />
      </>
    )
  }
  // How much of it anyone who comes by will read: after what is in it, which is what that is about.
  const whoReads = written && !finished && !(toRepository && handbook.repository?.public) ? <WhoReads draft={draft.id} before={progress.current} handbook={sentOwn} /> : null
  const at = `/drafts/${draft.id}`
  // Every other way to add to it, each with what it is: three buttons in a row said too little.
  const otherWays = (
    <Stack tight>
      <h3 className={type.typeSubhead}>
        <LocaleDraft.OtherWays />
      </h3>
      <Items>
        <Item href={`${at}/checklist`} title={<LocaleDraft.ChecklistAll />}>
          <LocaleDraft.ChecklistAllNote />
        </Item>
        <Item href={`${at}/starters`} title={<LocaleDraft.SomethingElse />}>
          <LocaleDraft.SomethingElseNote />
        </Item>
        <Item href={`${at}/inherit`} title={<LocaleDraft.BringIn />}>
          <LocaleDraft.BringInNote />
        </Item>
        <Item href={`${at}/agent`} title={<LocaleDraft.UseAgentItem />}>
          <LocaleDraft.UseAgentNote />
        </Item>
      </Items>
    </Stack>
  )

  const adding = (
    <>
      {/* What its title is about comes first; and then the list. */}
      {fitting.length > 0 ? (
        <Stack tight>
          <h3 className={type.typeSubhead}>
            <LocaleDraft.ForThisDraft title={draft.title} />
          </h3>
          <Items>
            {fitting.map(({ start, title: named, about }) => (
              <Item key={start} href={start.startsWith('item:') ? `${at}/checklist/${start.slice('item:'.length)}` : `${at}/starters/${start.slice('starter:'.length)}`} title={named}>
                {about}
              </Item>
            ))}
          </Items>
        </Stack>
      ) : null}
      {stage ? <MilestoneNow listed={listed} stage={stage} /> : null}
      {otherWays}
    </>
  )

  return (
    <Page
      eyebrow={<LocaleDraft.Draft />}
      title={draft.title}
      status={
        <>
          <DraftState state={draft.state} /> {toRepository ? <RepositoryBadge handbook={handbook} /> : null}
        </>
      }
      facts={
        <>
          <RecordHeaderFact label={<LocaleDraft.StartedBy />}>{nameOf(draft.author)}</RecordHeaderFact>
          {draft.groups.length > 0 ? (
            <RecordHeaderFact label={<LocaleDraft.WorkedOnBy />}>
              {draft.groups.map((group, index) => (
                <span key={group}>
                  {index > 0 ? ', ' : null}
                  <GroupName group={group} known={known} />
                </span>
              ))}
            </RecordHeaderFact>
          ) : null}
          {draft.state === 'review' && draft.reviewAt ? <RecordHeaderFact label={<LocaleDraft.VersionSent />}>{when(draft.reviewAt)}</RecordHeaderFact> : null}
        </>
      }
    >
      {draft.state === 'adopted' ? (
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleDraft.AdoptedTitle />}>
          <Stack>
            <p>
              {adoption ? (
                adoption.number === progress.inForce?.number ? (
                  <LocaleDraft.AdoptedAs number={adoption.number} date={localTo(organization, adoption.adoptedAt)} />
                ) : (
                  <LocaleDraft.AdoptedWas number={adoption.number} date={localTo(organization, adoption.adoptedAt)} />
                )
              ) : (
                <LocaleDraft.AdoptedNote />
              )}{' '}
              {unsigned.length > 0 ? <LocaleDraft.AdoptedUnsigned count={unsigned.length} /> : null}
            </p>
            {/* One of several that a single update of the site brought has no version of its own to go to: it is read as it was. */}
            <Stack row>
              {adoption ? null : reading}
              {unsigned.map((binding) =>
                signs && waitsFor(progress.current, binding, 'us') ? (
                  <Button key={binding.id} variant="solid" icon="edit" render={<Link href={`/policies/${binding.id}`} />} nativeButton={false}>
                    <LocaleDraft.AdoptedSign title={binding.title} />
                  </Button>
                ) : (
                  <Button key={binding.id} icon="arrow_forward" render={<Link href={`/policies/${binding.id}`} />} nativeButton={false}>
                    <LocaleDraft.AdoptedSeeAgreement title={binding.title} />
                  </Button>
                )
              )}
              {adoption ? (
                <Button icon="difference" render={<Link href={`/versions/${adoption.number}`} />} nativeButton={false}>
                  <LocaleDraft.AdoptedSee />
                </Button>
              ) : null}
            </Stack>
          </Stack>
        </Alert>
      ) : null}
      {needed.length > 0 ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDraft.NeedsTitle />}>
          <Stack>
            <p>
              <LocaleDraft.NeedsNote /> {handbook.repository?.public ? <LocaleDraft.NeedsPublic /> : <LocaleDraft.NeedsProtected />}
            </p>
            <Items>
              {needed.slice(0, 12).map(({ key, title }) => (
                <Item key={key} title={title} />
              ))}
              {needed.length > 12 ? <Item title={<LocaleDraft.NeedsMore count={needed.length - 12} />} /> : null}
            </Items>
            <p>
              {standing.officer ? null : (
                <>
                  <LocaleDraft.NeedsOfficer />{' '}
                </>
              )}
              <LocaleDraft.NeedsOrElse />
            </p>
            {standing.officer ? (
              <OneButton action={sendAlso.bind(null, place, draft.id, needed.map(({ key }) => key))} intent="also">
                <LocaleDraft.NeedsSend />
              </OneButton>
            ) : null}
            {standing.officer && draft.state === 'approved' ? (
              <OneButton icon="undo" action={move} intent="reopen">
                <LocaleDraft.TakeItBack />
              </OneButton>
            ) : null}
          </Stack>
        </Alert>
      ) : null}
      {draft.state === 'approved' && needed.length === 0 ? (
        <OnItsWay pull={pull}>
          {standing.officer && !pull?.mergedAt ? (
            <OneButton icon="undo" action={move} intent="reopen">
              <LocaleDraft.TakeItBack />
            </OneButton>
          ) : null}
        </OnItsWay>
      ) : null}
      {draft.state === 'closed' ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDraft.ClosedTitle />} />
      ) : null}
      <Prose>{draft.summary ?? undefined}</Prose>
      {draft.via ? (
        <Note>
          <LocaleDraft.WrittenIn app={draft.via.app} name={capitalize(draft.via.app)} />
        </Note>
      ) : null}
      {toRepository && !finished ? (
        <Note>
          {handbook.repository?.public ? <LocaleDraft.PublicDraft /> : <LocaleDraft.ProtectedDraft />}
        </Note>
      ) : null}
      {draft.referrals.map(({ from, to, by, at }) => (
        <Stack key={from} tight>
          <Note>
            <LocaleDraft.Referred from={committeeName(from)} to={committeeName(to)} name={nameOf(by)} date={localTo(organization, new Date(at))} />{' '}
            {progress.current.pnp.changes.referredDecide ? <LocaleDraft.ReferredDecides /> : <LocaleDraft.ReferredComesBack from={committeeName(from)} />}
          </Note>
          {!finished && refers.includes(from) ? (
            <OneButton action={referDraft.bind(null, place, draft.id)} intent={`back:${from}`} icon="undo">
              <LocaleDraft.ReferTakeBack />
            </OneButton>
          ) : null}
        </Stack>
      ))}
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
            <p>{changing ? written ? <LocaleDraft.NextChanged /> : <LocaleDraft.NextChange /> : !written ? <LocaleDraft.NextNothing /> : open ? <LocaleDraft.NextMore /> : <LocaleDraft.NextDone />}</p>
          )}
          {editable && written && errors.length === 0 && !behind ? (
            <OneButton
              action={move}
              intent="review"
              solid
              icon="send"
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
          {changing && meant.length > 1 ? (
            <Stack tight>
              <h3 className={type.typeSubhead}>
                <LocaleDraft.ChangeAlso />
              </h3>
              <Items>
                {meant.slice(1).map(({ start, title, about, to }) => (
                  <Item key={start} href={`/drafts/${draft.id}/${to}`} title={title}>
                    {about}
                  </Item>
                ))}
              </Items>
            </Stack>
          ) : null}
          {checking ? said : null}
        </Section>
      ) : null}

      {draft.state === 'open' && editable && written ? (
        <Section title={changing && drafted.length === 0 ? <LocaleDraft.ChangedSoFar /> : <LocaleDraft.InThisDraft />}>
          {drafted.length > 0 ? (
            <Note>
              <LocaleDraft.InThisDraftNote />
            </Note>
          ) : null}
          {inside(true)}
        </Section>
      ) : null}

      {draft.state === 'closed' || draft.state === 'approved' ? <Stack row>{reading}</Stack> : null}

      {editable && draft.state === 'open' && !changing ? <Section title={written ? <LocaleDraft.AddToIt /> : <LocaleDraft.StartIt />}>{adding}</Section> : null}

      {draft.state === 'review' ? null : whoReads}

      {draft.state === 'review' ? (
        <>
          <Section title={<LocaleDraft.Review />}>
            <p>{progress.ready ? standing.officer ? toRepository ? <LocaleDraft.ReviewReadyOfficerRepository /> : <LocaleDraft.ReviewReadyOfficer /> : <LocaleDraft.ReviewReady /> : <LocaleDraft.ReviewNote />}</p>
            {needs.length > 0 && changed.length > 0 ? (
              <Items>
                {needs.map((need, index) => (
                  <NeedItem key={index} need={need} known={known} names={names} inForce={{ ...progress.current, organization }} />
                ))}
              </Items>
            ) : (
              <Note>
                <LocaleDraft.NeedsNothing />
              </Note>
            )}
            {progress.ready && standing.officer ? (
              <OneButton
                action={move}
                intent="adopt"
                solid
                icon="check"
                confirm={{ title: <LocaleDraft.AdoptAsk title={draft.title} />, about: toRepository ? <LocaleDraft.AdoptAboutRepository /> : <LocaleDraft.AdoptAbout />, yes: <LocaleDraft.Adopt />, no: <LocaleDraft.AdoptNotYet /> }}
              >
                <LocaleDraft.Adopt />
              </OneButton>
            ) : null}
            {draft.working && editable ? (
              <Stack tight>
                <p>
                  <LocaleDraft.ChangedSinceSent />
                </p>
                <OneButton action={move} intent="review" solid icon="send">
                  <LocaleDraft.SendChanges />
                </OneButton>
              </Stack>
            ) : null}
            {checking ? said : null}
            {draft.head && touched.bylaws && draft.priorAt && draft.announcedCommit === draft.head ? (
              draft.scopeBy ? (
                <Note>
                  <LocaleDraft.ScopeRuled name={nameOf(draft.scopeBy)} date={localTo(organization, draft.priorAt)} />
                </Note>
              ) : (
                <Stack tight>
                  <h3 className={type.typeSubhead}>
                    <LocaleDraft.Scope />
                  </h3>
                  <p>
                    <LocaleDraft.ScopeNote date={localTo(organization, draft.priorAt)} />
                  </p>
                  <Stack row>
                    <Button icon="difference" render={<Link href={`/drafts/${draft.id}/changes?since=announced`} />} nativeButton={false}>
                      <LocaleDraft.ScopeSee />
                    </Button>
                  </Stack>
                  {standing.officer ? (
                    <OneButton action={saveScope.bind(null, place, draft.id, draft.head)} intent="within" icon="check">
                      <LocaleDraft.ScopeWithin />
                    </OneButton>
                  ) : null}
                </Stack>
              )
            ) : null}
            {draft.head && standing.officer && (touched.bylaws || touched.members) ? (
              <Folded title={<LocaleDraft.RecordVote />}>
                <VoteForm action={saveVote.bind(null, place, draft.id)} seen={draft.head} vote={vote ?? null} consent={consent && { by: consent.by, since: aYearAgo(handbook.organization) }} />
              </Folded>
            ) : null}
          </Section>
          {/* What somebody is asked to agree to, before they are asked. */}
          <Section title={<LocaleDraft.InThisDraft />}>
            {inside(false)}
            <Stack row>{reading}</Stack>
          </Section>
          {whoReads}
          {draft.head && standing.drafts ? (
            approved ? (
              <Section>
                <Folded title={<LocaleDraft.ReviewAgain />}>{review}</Folded>
              </Section>
            ) : (
              <Section title={<LocaleDraft.YourReview />}>
                {standing.leads || standing.committees.length > 0 ? null : (
                  <Note>
                    <LocaleDraft.ReviewOnlyComment />
                  </Note>
                )}
                {review}
              </Section>
            )
          ) : null}
        </>
      ) : null}

      {reviews.length > 0 ? (
        <Section title={<LocaleDraft.Said />}>
          <ActivityFeed>
            {trail.map(({ at: said, review: one }) => {
              if (!one) {
                return (
                  <ActivityItem key="sent" time={when(said)}>
                    <LocaleDraft.VersionSent />
                  </ActivityItem>
                )
              }
              const Did = (one.commit === draft.head ? REVIEWED : REVIEWED_EARLIER)[one.verdict]
              return (
                <ActivityItem key={one.id} actor={nameOf(one.person)} time={when(said)} detail={one.body ? <Prose>{one.body}</Prose> : undefined}>
                  <Did />
                </ActivityItem>
              )
            })}
          </ActivityFeed>
        </Section>
      ) : null}

      <Folds>
        {changing ? (
          <Fold value="adding" title={<LocaleDraft.AddMore />} note={<LocaleDraft.AddMoreNote />}>
            {adding}
          </Fold>
        ) : null}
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
            <ActivityFeed>
              {history.map(({ id, author, contributors, group, message, parents, createdAt }) => {
                const others = contributors.filter((person) => person !== author).map(nameOf)
                const named = group ? inSentence.get(group) : undefined
                const caughtUp = parents.length > 1
                const beside =
                  others.length > 0 ? (
                    <Note>
                      <LocaleDraft.WithOthers names={others.join(', ')} />
                    </Note>
                  ) : null
                return (
                  <ActivityItem
                    key={id}
                    actor={nameOf(author)}
                    time={when(createdAt)}
                    detail={
                      caughtUp ? (
                        beside
                      ) : (
                        <>
                          <p>{message}</p>
                          {beside}
                        </>
                      )
                    }
                  >
                    {caughtUp ? <LocaleDraft.DidCatchUp /> : named ? <LocaleDraft.DidSaveFor group={named} /> : <LocaleDraft.DidSave />}
                  </ActivityItem>
                )
              })}
            </ActivityFeed>
          ) : (
            <Note>
              <LocaleDraft.NoVersionsYet />
            </Note>
          )}

          {checking ? null : said}
        </Fold>
        {editable && referring.length > 0 && elsewhere.length > 0 ? (
          <Fold value="refer" title={<LocaleDraft.Refer />} note={<LocaleDraft.ReferNote />}>
            <Note>{progress.current.pnp.changes.referredDecide ? <LocaleDraft.ReferAboutDecides /> : <LocaleDraft.ReferAbout />}</Note>
            <ReferForm key={draft.referrals.length} action={referDraft.bind(null, place, draft.id)} from={referring.map(asOption)} to={elsewhere.map(asOption)} />
          </Fold>
        ) : null}
        {editable && draft.state === 'review' ? (
          <Fold value="take-back" title={<LocaleDraft.TakeBackFold />} note={<LocaleDraft.TakeBackNote />}>
            <p>
              <LocaleDraft.TakeBackAbout />
            </p>
            <OneButton
              action={move}
              intent="reopen"
              icon="undo"
              confirm={{ title: <LocaleDraft.TakeBackAsk />, about: <LocaleDraft.TakeBackAbout />, yes: <LocaleDraft.TakeBack />, no: <LocaleDraft.TakeBackLeave /> }}
            >
              <LocaleDraft.TakeBack />
            </OneButton>
          </Fold>
        ) : null}
        {editable ? (
          <Fold value="about" title={<LocaleDraft.EditDetails />} note={<LocaleDraft.EditDetailsNote />}>
            <DraftDetails action={saveDetails.bind(null, place, draft.id)} groups={options} submit={<LocaleDraft.SaveDetails />} draft={draft} />
            {draft.author === standing.sub || standing.officer ? (
              <OneButton
                action={move}
                intent="close"
                destructive
                icon="close"
                confirm={{ title: <LocaleDraft.GiveUpAsk title={draft.title} />, about: <LocaleDraft.GiveUpAbout />, yes: <LocaleDraft.GiveUp />, no: <LocaleDraft.GiveUpKeep /> }}
              >
                <LocaleDraft.GiveUp />
              </OneButton>
            ) : null}
          </Fold>
        ) : null}
        {/* Said over the page already, where that is what it is waiting for. */}
        {pull && !pull.closedAt && !(draft.state === 'approved' && pull.problem) ? (
          <Fold value="keepers" title={<Locale.ForKeepers />} note={<LocaleDraft.ForKeepersNote />}>
            <ForKeepers pull={pull} />
          </Fold>
        ) : null}
      </Folds>
    </Page>
  )
}
