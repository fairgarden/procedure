import { Fragment, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import { ActivityFeed, ActivityItem } from '@fairgarden/design/content/activity'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { mayComment, maySettle, partsOf, placesOf, threadsOf, waitingIn, type Thread } from '@fairgarden/procedure/lib/comments'
import { adoptionOfDraft, baseHandbook, draftHandbook, findDraft, historyOf, isFinished, progressOf, savedHandbook, type Review } from '@fairgarden/procedure/lib/drafts'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { settingsOf } from '@fairgarden/procedure/lib/draft-settings'
import { committeeRef, groupName, knownIn } from '@fairgarden/procedure/lib/groups'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import type { Need, Vote } from '@fairgarden/procedure/lib/handbook/approval'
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
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { suggest, suggestOurs } from '@fairgarden/procedure/lib/handbook/suggest'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { adHocGroupsOf, bodiesOn, namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import { pullOf } from '@fairgarden/procedure/lib/pulls'
import { signsFor } from '@fairgarden/procedure/lib/signatures'
import { Referred } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Referred'
import { Checks } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Checks'
import { ReadByShort } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadBy'
import { CatchUp, NewProcedure, ReviewForm, SaveVersion, VoteForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Problems, subjectOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Problems'
import { contentsOf, type Held } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/contents'
import { ContentsTree, type Node } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ContentsTree'
import { InHistory, WhatChanges, type Saying } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Comments'
import { DraftPanel, DraftTabList, DraftTabs, type DraftTab } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftTabs'
import { Leads, Readiness, Waits, type Places } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Readiness'
import { agreedRows, nextOf, rowsOf, wordsOn, type Known, type Step } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/readiness'
import { tabsOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/tabs'
import { DRAFTS } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { GroupName, groupInSentence } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { Fold, Folded, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { KeepUnposted } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Unposted'
import { PanelColumn } from '@fairgarden/procedure/lib/ui/PanelColumn'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { ChangeBadge, CHANGES } from '@fairgarden/procedure/lib/ui/ChangeBadge'
import { changedInWords, changedTitle } from '@fairgarden/procedure/lib/ui/Changes'
import { MilestoneNow } from '@fairgarden/procedure/lib/ui/Checklist'
import { RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { ForKeepers } from '@fairgarden/procedure/lib/ui/OnItsWay'
import { countOf, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { asTheyAre, keptIn } from '@fairgarden/procedure/lib/kept'
import { viewerOf } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts } from '../_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { answerComment, catchUp, leaveComment, moveDraft, saveReview, saveScope, saveVersion, saveVote, sendAlso, settleComment, writeProcedure } from '../actions'
import { settlingOf } from './settling'
import styles from './draft.module.css'

type Props = { params: Promise<DraftParams> }

/** By its own title only for whoever may read it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, draft } = await params
  const { site, session } = await viewerOf(tenant)
  return { title: session && (await findDraft(site.tenant, draft))?.title }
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

/** How the members voted, counted, and the rules they decided by: what the line about it over the page has no room for. */
function VoteDetails({ needs, vote, inForce: { policies } }: { needs: readonly Need[]; vote: Vote | undefined; /** What it is held to. */ inForce: Handbook }) {
  const members = needs.find((need) => need.kind === 'members')
  return (
    <>
      {vote ? <Tally vote={vote} /> : null}
      {members && members.rules.length > 0 ? (
        <Note>
          <LocaleDraft.NeedMembersBy />{' '}
          {members.rules.map((id, index) => (
            <Fragment key={id}>
              {index > 0 ? ', ' : null}
              <Link href={`/policies/${id}`}>{policies[id].title}</Link>
            </Fragment>
          ))}
          {members.met && members.alsoAsk.length > 0 ? (
            <>
              . <LocaleDraft.NeedMembersAlso />
            </>
          ) : null}
        </Note>
      ) : null}
    </>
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

/** What is written so far, as the documents have it, to open and change: `before` is what was in force when it was started. */
function Written({ draft, handbook, before }: { draft: string; handbook: Handbook; before?: Handbook }) {
  const { bylaws, procedures, loose } = contentsOf(handbook, before)
  const node = ({ id, title, at, change, holds }: Held): Node => ({
    id,
    label: title || <LocaleDraft.SoFarUntitled />,
    href: at && `/drafts/${draft}/${at}`,
    end: change ? <ChangeBadge change={change} /> : undefined,
    holds: holds?.map(node),
  })
  const documents = [
    { id: 'bylaws', label: <Locale.Bylaws />, holds: bylaws.map(node) },
    { id: 'procedures', label: <Locale.PoliciesAndProcedures />, holds: procedures.map(node) },
    { id: 'loose', label: <LocaleDraft.SoFarLoose />, holds: loose.map(node) },
  ]
  return <ContentsTree nodes={documents.filter(({ holds }) => holds.length > 0)} />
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

const TABS = { overview: LocaleDraft.TabOverview, changes: LocaleDraft.TabChanges, history: LocaleDraft.TabHistory }

/** The same of a version that has been changed since: what was approved is not what is there now. */
const REVIEWED_EARLIER = {
  approve: LocaleDraft.DidApproveEarlier,
  changes: LocaleDraft.DidChangesEarlier,
  comment: LocaleDraft.DidCommentEarlier,
}

/** One thing in the list of what was said: a review, a comment on some lines, or that a version was sent. */
type Said = { at: Date } & ({ review: Review } | { thread: Thread } | { sent: true })

/**
 * A draft: whether it can go forward, first of all, and what is in it; and, a
 * tab away, all that it changes, with what people say about the lines of it;
 * what was said of it, and how it has changed. What is done to the draft
 * itself has a page of its own. Read by anyone signed in; written on by whoever it was started
 * by, and the groups working on it.
 */
export default async function DraftPage({ params }: Props) {
  const { site, place, standing, draft, editable } = await draftOf(params)
  // The documents it has, and the same with what its checklist goes by: only the first is what it changes.
  const own = await draftHandbook(draft)
  const [handbook, progress, history, adHoc, kept, pull, threads] = await Promise.all([
    asTheyAre(site, own),
    progressOf(draft),
    historyOf(draft),
    adHocGroupsOf(site.tenant),
    keptIn(site.tenant),
    pullOf(site.tenant, draft.id),
    threadsOf(draft),
  ])
  // All it changes, by its lines, and where among them is what somebody commented on.
  const parts = await partsOf(draft)
  const placed = placesOf(parts, threads)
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
    ...threads.flatMap(({ on, replies }) => [on.person, ...(on.settledBy ? [on.settledBy] : []), ...replies.map(({ person }) => person)]),
    ...(draft.scopeBy ? [draft.scopeBy] : []),
    ...draft.referrals.map(({ by }) => by),
  ], await Locale.Unnamed.text())
  names.set(BY_REPOSITORY, await LocaleDrafts.AnUpdate.text())
  // The draft's own, for a blank slate: there is none in force to go by.
  const organization = progress.inForce ? progress.current.organization : handbook.organization
  const nameOf = (sub: string) => names.get(sub) ?? sub
  // As the draft would have them too: a committee it makes can be given work in it.
  const known = knownIn({ ...handbook, committees: { ...progress.current.committees, ...handbook.committees } }, adHoc)
  const naming = { known, names, organization }
  const finished = isFinished(draft)
  // Where what it changes is kept, which is the one thing about it that is any different.
  const toRepository = goesToRepository(own)
  // What it goes by that is not there, and nobody has said may be.
  const needed = (draft.state !== 'adopted' && draft.state !== 'closed' && toRepository && pull?.needs) || []
  const behind = !finished && draft.base !== (progress.inForce?.commit ?? null)
  const mine = bodiesOn(draft).filter((group) => standing.groups.includes(group))
  // What they can do with the draft itself, which has a page of its own.
  const { settles } = await settingsOf(draft, standing, progress.current)
  const committeeName = (id: string) => groupName(committeeRef(id), known) ?? id
  const saved = draft.head !== null && draft.head !== draft.base
  const move = moveDraft.bind(null, place, draft.id, await LocaleDraft.VersionSent.text())
  const inSentence = new Map(await Promise.all(bodiesOn(draft).concat(history.flatMap(({ group }) => group ?? [])).map(async (group) => [group, await groupInSentence(group, known)] as const)))
  const at = `/drafts/${draft.id}`

  const when = (time: Date) => (
    <time dateTime={time.toISOString()}>
      <LocaleDraft.SaidWhen date={localTo(organization, time)} />
    </time>
  )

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
  // What it started from: what it changes is what differs from that.
  const base = await baseHandbook(draft)

  // In review, what somebody is asked to agree to is what was sent: what has been typed since is not theirs to see yet.
  const unsent = draft.state === 'review' && draft.working !== null
  const sentOwn = unsent ? await savedHandbook(draft) : own
  const sent = unsent ? await asTheyAre(site, sentOwn) : handbook
  const sentDrafted = unsent ? listedIn(sent, draft.id, progress.current).filter(({ standing }) => standing === 'drafting') : drafted
  // What it has in it: what it checks off, and whatever else it writes or changes, which no item on the list accounts for.
  const beside = changesBeside(base, sentOwn, sent, sentDrafted)
  // Changed back to what it was, it is one that nothing is written in yet, whatever versions of it are saved.
  const begun = written && drafted.length + beside.length > 0
  // After the first, a draft most often changes something there is already: that leads, and the list of what there could be is folded away.
  const later = Boolean(progress.inForce) && draft.kind !== 'checklist' && editable && draft.state === 'open'
  const ours = later && !begun ? oursIn(handbook) : []
  const quoted = ours.filter(({ title }) => draft.title === title || draft.title.includes(`“${title}”`)).slice(0, 1)
  const meant = quoted.length > 0 ? quoted : suggestOurs(draft.title, ours)
  const changing = later && (begun || meant.length > 0)
  // Until something is written, and for a title that says something: otherwise it would be the list again.
  const offered = candidatesIn(handbook)
  const fitting = !begun && suggest(draft.title, offered, offered.length).length < offered.length ? suggest(draft.title, offered, 3) : []
  // Whether it can go forward, and what whoever is looking can do about it.
  const facts: Known | undefined =
    draft.state === 'open' || draft.state === 'review'
      ? {
          state: draft.state,
          things: draft.state === 'review' ? changed.length : begun ? drafted.length + beside.length : 0,
          errors: errors.length,
          after: Boolean(progress.inForce),
          behind,
          conflicts: conflicts.length,
          needed: needed.length,
          unsaved: draft.working !== null,
          checks: !saved ? 'none' : !checks ? 'stale' : checks.passed ? 'passed' : 'failed',
          needs,
          ready: progress.ready,
          words: wordsOn(reviews, draft.head),
        }
      : undefined
  const next = facts && nextOf(facts, { sub: standing.sub, editable, officer: standing.officer, drafts: standing.drafts })
  const step = next && 'step' in next ? next.step : undefined
  const asking = facts?.words.filter(({ verdict }) => verdict === 'changes').map(({ person }) => person) ?? []

  // What the checks found, where it is in the way: it is said right under that it is. Otherwise it is with the versions they were run on.
  const failing = facts?.checks === 'failed' && conflicts.length === 0 && !(draft.state === 'open' && draft.working !== null)
  const checked = (
    <div id="checks">
      {checks ? (
        <Checks report={checks.report} handbook={progress.merged} draft={editable ? draft.id : undefined} />
      ) : (
        <Note>{saved ? <LocaleDraft.ChecksStale /> : <LocaleDraft.ChecksNone />}</Note>
      )}
    </div>
  )
  const runChecks = (solid: boolean, beside?: ReactNode) => (
    <OneButton action={move} intent="check" solid={solid} beside={beside}>
      <LocaleDraft.RunChecks />
    </OneButton>
  )
  // It is refused while something is in no saved version, so it is only there where it can be done.
  const catchesUp = behind && editable && step !== 'catch-up' && draft.working === null
  const catchingUp = catchesUp ? (
    <Section id="catch-up" title={conflicts.length > 0 ? <LocaleDraft.SettleTitle /> : <LocaleDraft.BehindTitle />}>
      <p>
        {conflicts.length > 0 ? <LocaleDraft.SettleNote /> : draft.state === 'review' ? <LocaleDraft.BehindInReview /> : <LocaleDraft.RowBehindAbout />}
        {conflicts.length > 0 && draft.state === 'review' ? (
          <>
            {' '}
            <LocaleDraft.SettleInReview />
          </>
        ) : null}
      </p>
      <CatchUp action={catchUp.bind(null, place, draft.id)} conflicts={settlingOf(conflicts, progress.merged, progress.current)} solid={step === 'settle'} />
    </Section>
  ) : null
  // The notice they had may still count, for a change that stays within what they were told.
  const rescoped = draft.state === 'review' && draft.head !== null && touched.bylaws && draft.priorAt !== null && draft.announcedCommit === draft.head
  const records = draft.state === 'review' && draft.head !== null && standing.officer && (touched.bylaws || touched.members)
  const voting = draft.state === 'review' && (records || vote !== undefined || needs.some((need) => need.kind === 'members' && need.rules.length > 0))
  const inside = draft.state === 'review' || (draft.state === 'open' && editable && begun)

  const places: Places = {
    things: inside ? 'in-this-draft' : undefined,
    errors: 'to-fix',
    behind: catchesUp ? 'catch-up' : undefined,
    words: 'said',
    checks: 'checks',
    needed: 'needs',
    vote: voting ? 'vote' : undefined,
  }

  const adoption = draft.state === 'adopted' ? await adoptionOfDraft(site.tenant, draft.id) : undefined
  // To read all of it: beside what there is to do next, or by itself where there is nothing. One that was adopted is read as the version it became.
  const reads = !adoption && (written || !editable)
  const reading = reads ? (
    <Button icon="visibility" render={<Link href={`/print/all?draft=${draft.id}`} />} nativeButton={false}>
      <LocaleDraft.ReadDraft />
    </Button>
  ) : undefined
  const readingAlone = reading ? <Stack row>{reading}</Stack> : null

  // To the next thing in its milestone: the one thing to do while there is nothing yet, and one of two after that.
  const goOn = changing ? (
    begun ? null : (
      <Button variant="solid" icon="edit" render={<Link href={`${at}/${meant[0].to}`} />} nativeButton={false}>
        <LocaleDraft.ChangeIt title={meant[0].title} />
      </Button>
    )
  ) : editable && open ? (
    <Button variant={begun ? undefined : 'solid'} icon={begun ? 'add' : 'arrow_forward'} render={<Link href={open.href} />} nativeButton={false}>
      {begun ? <LocaleDraft.GoOnWith title={open.item.title} /> : <LocaleDraft.StartWithItem title={open.item.title} />}
    </Button>
  ) : editable && !begun ? (
    // Everything in its milestone is settled: the whole list says what else there is.
    <Button variant="solid" icon="arrow_forward" render={<Link href={`${at}/checklist`} />} nativeButton={false}>
      <LocaleDraft.ChecklistAll />
    </Button>
  ) : null

  /** To a place further down, or in another tab. */
  const down = (to: string, label: ReactNode) => (
    <Stack row>
      <Button variant="solid" icon="arrow_forward" render={<a href={`#${to}`} />} nativeButton={false}>
        {label}
      </Button>
      {reading}
    </Stack>
  )
  const takingBack = (beside?: ReactNode) => (
    <OneButton
      action={move}
      intent="reopen"
      icon="undo"
      beside={beside}
      confirm={{ title: <LocaleDraft.TakeBackAsk />, about: <LocaleDraft.TakeBackAbout />, yes: <LocaleDraft.TakeBack />, no: <LocaleDraft.TakeBackLeave /> }}
    >
      <LocaleDraft.TakeBack />
    </OneButton>
  )
  const steps: Record<Step, () => ReactNode> = {
    start: () => (
      <>
        <p>{changing ? <LocaleDraft.NextChange /> : <LocaleDraft.NextNothing />}</p>
        <Stack row>
          {goOn}
          {reading}
        </Stack>
        {changing && meant.length > 1 ? (
          <Stack tight>
            <h3 className={type.typeSubhead}>
              <LocaleDraft.ChangeAlso />
            </h3>
            <Items>
              {meant.slice(1).map(({ start, title, about, to }) => (
                <Item key={start} href={`${at}/${to}`} title={title}>
                  {about}
                </Item>
              ))}
            </Items>
          </Stack>
        ) : null}
      </>
    ),
    fix: () => (
      <Stack row>
        <Button variant="solid" icon="arrow_forward" render={<Link href={subjectOf(errors[0], handbook, draft.id).href} />} nativeButton={false}>
          <LocaleDraft.NextFixFirst count={errors.length} />
        </Button>
        {reading}
      </Stack>
    ),
    save: () => (
      <>
        <p>
          <LocaleDraft.NextSave />
        </p>
        {down('versions', <LocaleDraft.NextSaveFirst />)}
      </>
    ),
    // The form for that is right under this, with its own button.
    settle: () => readingAlone,
    'catch-up': () => <CatchUp action={catchUp.bind(null, place, draft.id)} conflicts={[]} solid beside={reading} />,
    'see-checks': () => down('checks', <LocaleDraft.NextSeeChecks />),
    send: () => (
      <>
        <p>{changing ? <LocaleDraft.NextChanged /> : open ? <LocaleDraft.NextMore /> : <LocaleDraft.NextDone />}</p>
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
      </>
    ),
    'send-changes': () => (
      <OneButton action={move} intent="review" solid icon="send" beside={reading}>
        <LocaleDraft.SendChanges />
      </OneButton>
    ),
    answer: () => (
      <>
        <p>
          <LocaleDraft.NextAnswer />
        </p>
        {down('said', <LocaleDraft.NextAnswerGo />)}
      </>
    ),
    adopt: () => (
      <>
        <p>{toRepository ? <LocaleDraft.ReviewReadyOfficerRepository /> : <LocaleDraft.ReviewReadyOfficer />}</p>
        <OneButton
          action={move}
          intent="adopt"
          solid
          icon="check"
          beside={reading}
          confirm={{ title: <LocaleDraft.AdoptAsk title={draft.title} />, about: toRepository ? <LocaleDraft.AdoptAboutRepository /> : <LocaleDraft.AdoptAbout />, yes: <LocaleDraft.Adopt />, no: <LocaleDraft.AdoptNotYet /> }}
        >
          <LocaleDraft.Adopt />
        </OneButton>
      </>
    ),
    review: () => (
      <>
        <p>
          <LocaleDraft.NextReview />
        </p>
        {down('changes', <LocaleDraft.NextReviewGo />)}
      </>
    ),
    check: () => runChecks(true, reading),
    vote: () => (
      <>
        <p>
          <LocaleDraft.NextVote />
        </p>
        {down('vote', <LocaleDraft.NextVoteGo />)}
      </>
    ),
    'vote-again': () => (
      <>
        <p>
          <LocaleDraft.NextVoteAgain />
        </p>
        {down('vote', <LocaleDraft.NextVoteAgainGo />)}
        {editable ? (
          <>
            <p>
              <LocaleDraft.NextVoteAgainChange />
            </p>
            {takingBack()}
          </>
        ) : null}
      </>
    ),
    // Nothing is said of changing it: it was not voted down, and that would start their notice over.
    'vote-over': () => (
      <>
        <p>
          <LocaleDraft.NextVoteOver />
        </p>
        {down('vote', <LocaleDraft.NextVoteAgainGo />)}
      </>
    ),
    'change-again': () => (
      <>
        <p>
          <LocaleDraft.NextChangeAgain />
        </p>
        {takingBack(reading)}
      </>
    ),
    consent: () => (
      <>
        <p>
          <LocaleDraft.NextConsent by={consent ? capitalize(consent.by) : ''} />
        </p>
        {down('vote', <LocaleDraft.NextConsentGo />)}
      </>
    ),
    'take-back': () => (
      <>
        <p>
          <LocaleDraft.NextTakeBack />
        </p>
        {takingBack(reading)}
      </>
    ),
  }

  // Worth a look, and in nobody's way.
  const waiting = waitingIn(parts, threads, placed)
  const page = (to: string, label: ReactNode) => <TextLink key={to} render={<Link href={`${at}/${to}`} />}>{label}</TextLink>
  const also = [
    ...(disagreeing > 0 ? [page('inconsistencies', <LocaleDraft.InconsistenciesWaiting count={disagreeing} />)] : settledHere > 0 ? [page('inconsistencies', <LocaleDraft.InconsistenciesSettledHere count={settledHere} />)] : []),
    ...(improved > 0 ? [page('updates', <LocaleDraft.UpdatesWaiting count={improved} />)] : []),
    ...(catchesUp && conflicts.length === 0 && (draft.state === 'review' || step === 'start') ? [<Leads key="behind" to="catch-up"><LocaleDraft.AlsoBehind /></Leads>] : []),
    // Taken in only once what is there has been saved, which is where this leads.
    ...(behind && step === 'start' && draft.working !== null ? [<Leads key="behind" to="versions"><LocaleDraft.AlsoBehind /></Leads>] : []),
    ...(waiting.length > 0 ? [<Leads key="comments" to={`comment-${waiting[0].on.id}`}><LocaleDraft.CommentsWaiting count={waiting.length} /></Leads>] : []),
    ...(rescoped && !draft.scopeBy ? [<Leads key="scope" to="scope"><LocaleDraft.Scope /></Leads>] : []),
  ]

  const agreed = draft.state === 'approved'
  const stopped = needed.length > 0 || Boolean(pull?.problem)
  const readiness = facts ? (
    <Readiness
      title={
        draft.state === 'review' ? progress.ready ? <LocaleDraft.ReadyToAdopt /> : <LocaleDraft.NotReadyToAdopt /> : !editable ? undefined : step === 'start' ? <LocaleDraft.Next /> : step === 'send' ? <LocaleDraft.ReadyToSend /> : <LocaleDraft.NotReadyToSend />
      }
      // To somebody who only reads it, one that is being written is that, and what is wrong with it is not theirs to put right.
      rows={draft.state === 'open' && !editable ? [] : rowsOf(facts)}
      naming={naming}
      places={places}
      asking={asking}
      also={also}
    >
      {step ? (
        steps[step]()
      ) : next && 'waits' in next ? (
        <>
          <p>{draft.state === 'open' ? <LocaleDraft.BeingWritten name={nameOf(draft.author)} /> : <Waits waits={next.waits} naming={naming} writer={nameOf(draft.author)} toRepository={toRepository} officer={standing.officer} />}</p>
          {readingAlone}
        </>
      ) : null}
    </Readiness>
  ) : agreed ? (
    <Readiness title={stopped ? <Locale.OnItsWayStopped /> : <Locale.OnItsWay />} rows={agreedRows(needed.length)} naming={naming} places={places}>
      {needed.length > 0 ? null : <p>{pull?.problem ? <Locale.OnItsWayStoppedNote /> : <Locale.OnItsWayNote />}</p>}
      {standing.officer && !pull?.mergedAt ? (
        <OneButton icon="undo" action={move} intent="reopen">
          <LocaleDraft.TakeItBack />
        </OneButton>
      ) : null}
    </Readiness>
  ) : null

  // Somebody who has approved it has done their part.
  const approved = reviews.findLast(({ person, verdict, commit }) => person === standing.sub && verdict !== 'comment' && commit === draft.head)?.verdict === 'approve'
  const review = draft.head ? (
    <ReviewForm
      // Emptied by their own, and not by anybody else's that comes in while they write.
      key={reviews.filter(({ person }) => person === standing.sub).length}
      action={saveReview.bind(null, place, draft.id)}
      seen={draft.head}
      mayApprove={standing.leads || standing.committees.length > 0}
    />
  ) : null
  // At the end of all it changes, for somebody who has just read that.
  const reviewing = draft.state === 'review' && draft.head && standing.drafts ? (
    <Section id="your-review" title={approved ? undefined : <LocaleDraft.YourReview />}>
      {approved ? (
        <Folded title={<LocaleDraft.ReviewAgain />}>{review}</Folded>
      ) : (
        <>
          {standing.leads || standing.committees.length > 0 ? null : (
            <Note>
              <LocaleDraft.ReviewOnlyComment />
            </Note>
          )}
          {review}
        </>
      )}
    </Section>
  ) : null
  const founding = handbook.pnp.chapters.find(({ policies }) => policies.some((id) => foundersIn(handbook.policies[id]).length > 0))
  // An agreement it wrote, or changed, binds nobody until both have signed it. One that was waiting already is none of this draft's.
  const wrote = (id: string) => Object.hasOwn(own.policies, id) && (!Object.hasOwn(base.policies, id) || canonical(own.policies[id]) !== canonical(base.policies[id]))
  const signs = signsFor(progress.current, standing)
  const unsigned = adoption ? bindingsIn(progress.current).filter((binding) => wrote(binding.id) && (waitsFor(progress.current, binding, 'us') || waitsFor(progress.current, binding, 'them'))) : []

  // What else can be done with it as it is: for those it names to sign, where they meet to adopt it; and for whoever is reading it, to ask an agent of their own. Whoever is writing has that among the ways to add to it.
  const signing = reads && founding && !progress.current.pnp.chapters.some(({ id }) => id === founding.id) ? founding : undefined
  const asks = !adoption && !(editable && draft.state === 'open')
  const besides =
    signing || asks ? (
      <>
        {signing ? (
          <Button icon="print" render={<Link href={`/print/chapters/${signing.id}?draft=${draft.id}`} />} nativeButton={false}>
            <LocaleDraft.PrintToSign title={signing.title} />
          </Button>
        ) : null}
        {asks ? (
          <Button icon="smart_toy" variant="text" render={<Link href={`${at}/agent`} />} nativeButton={false}>
            <LocaleDraft.AskAgentAbout />
          </Button>
        ) : null}
      </>
    ) : undefined
  const besidesAlone = besides ? <Stack row>{besides}</Stack> : null

  // What it is about, in the words of whoever started it, and what else there is to know before reading it.
  const about = [
    draft.summary ? <Prose key="summary">{draft.summary}</Prose> : null,
    draft.via ? (
      <Note key="via">
        <LocaleDraft.WrittenIn app={draft.via.app} name={capitalize(draft.via.app)} />
      </Note>
    ) : null,
    toRepository && !finished ? <Note key="repository">{handbook.repository?.public ? <LocaleDraft.PublicDraft /> : <LocaleDraft.ProtectedDraft />}</Note> : null,
    // For somebody who can take it back, it is said with the way to do that, on the page of its settings.
    ...(settles
      ? []
      : draft.referrals.map(({ from, to, by, at: time }) => (
          <Note key={from}>
            <Referred from={committeeName(from)} to={committeeName(to)} name={nameOf(by)} date={localTo(organization, new Date(time))} decides={Boolean(progress.current.pnp.changes.referredDecide)} />
          </Note>
        ))),
  ].filter((each) => each !== null)

  // How much of it anyone who comes by will read: after what is in it, which is what that is about.
  const whoReads = written && !finished && !(toRepository && handbook.repository?.public) ? <WhoReads draft={draft.id} before={progress.current} handbook={sentOwn} /> : null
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
            {fitting.map(({ start, title: named, about: what }) => (
              <Item key={start} href={start.startsWith('item:') ? `${at}/checklist/${start.slice('item:'.length)}` : `${at}/starters/${start.slice('starter:'.length)}`} title={named}>
                {what}
              </Item>
            ))}
          </Items>
        </Stack>
      ) : null}
      {stage ? <MilestoneNow listed={listed} stage={stage} /> : null}
      {otherWays}
    </>
  )
  const holds = Object.keys(handbook.procedures).length + Object.keys(handbook.policies).length + handbook.bylaws.articles.length > 0

  // The draft: whether it can go forward, what that takes, and what is in it; or what came of it.
  const body = (
    <>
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
            {/* One of several that a single update of the site brought has no version of its own to go to: it is read as it was, with the button under this. */}
            {adoption ? (
              <Stack row>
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
                <Button icon="difference" render={<Link href={`/versions/${adoption.number}`} />} nativeButton={false}>
                  <LocaleDraft.AdoptedSee />
                </Button>
              </Stack>
            ) : null}
          </Stack>
        </Alert>
      ) : null}
      {draft.state === 'closed' ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDraft.ClosedTitle />} />
      ) : null}
      {readiness}
      {errors.length > 0 && facts ? (
        <Section plain id="to-fix">
          <Problems problems={errors} handbook={handbook} draft={draft.id} />
        </Section>
      ) : null}
      {step === 'settle' ? catchingUp : null}
      {failing ? <Section plain>{checked}</Section> : null}
      {needed.length > 0 ? (
        <Section id="needs">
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
        </Section>
      ) : null}

      {inside ? (
        <Section id="in-this-draft" title={draft.state === 'open' && changing && drafted.length === 0 ? <LocaleDraft.ChangedSoFar /> : <LocaleDraft.InThisDraft />}>
          {about.length > 0 ? <Stack tight>{about}</Stack> : null}
          {draft.state === 'open' && drafted.length > 0 ? (
            <Note>
              <LocaleDraft.InThisDraftNote />
            </Note>
          ) : null}
          {sentDrafted.length > 0 ? (
            <Items>
              {sentDrafted.map(({ item, href }) => (
                <Item key={item.id} href={draft.state === 'open' ? href : undefined} title={item.title} standing="drafting">
                  {item.asks}
                </Item>
              ))}
            </Items>
          ) : null}
          {/* Whatever else it writes or changes, in force or not: before anything is, all of it is new, and most of that is what the list above wrote. */}
          <ChangedSoFar draft={draft.id} changes={beside} before={base} handbook={sentOwn} linked={draft.state === 'open'} beside={sentDrafted.length > 0} />
          {besidesAlone}
        </Section>
      ) : (
        <>
          {about.length > 0 ? <Stack tight>{about}</Stack> : null}
          {/* Of one that is over, or on its way, there is only reading it left to do. */}
          {facts || !reading ? (
            besidesAlone
          ) : (
            <Stack row>
              {reading}
              {besides}
            </Stack>
          )}
        </>
      )}

      {editable && draft.state === 'open' && !changing ? <Section title={begun ? <LocaleDraft.AddToIt /> : <LocaleDraft.StartIt />}>{adding}</Section> : null}

      {whoReads}

      {voting ? (
        <Section id="vote" title={<LocaleDraft.TheVote />}>
          <VoteDetails needs={needs} vote={vote} inForce={progress.current} />
          {records && draft.head ? (
            <Folded title={<LocaleDraft.RecordVote />} open={step === 'vote' || step === 'vote-again' || step === 'vote-over' || step === 'consent'}>
              <VoteForm action={saveVote.bind(null, place, draft.id)} seen={draft.head} vote={vote ?? null} consent={consent && { by: consent.by, since: aYearAgo(handbook.organization) }} />
            </Folded>
          ) : null}
        </Section>
      ) : null}

      {rescoped && draft.head && draft.priorAt ? (
        <Section id="scope" title={<LocaleDraft.Scope />}>
          {draft.scopeBy ? (
            <Note>
              <LocaleDraft.ScopeRuled name={nameOf(draft.scopeBy)} date={localTo(organization, draft.priorAt)} />
            </Note>
          ) : (
            <>
              <p>
                <LocaleDraft.ScopeNote date={localTo(organization, draft.priorAt)} />
              </p>
              <Stack row>
                <Button icon="difference" render={<Link href={`${at}/changes?since=announced`} />} nativeButton={false}>
                  <LocaleDraft.ScopeSee />
                </Button>
              </Stack>
              {standing.officer ? (
                <OneButton action={saveScope.bind(null, place, draft.id, draft.head)} intent="within" icon="check">
                  <LocaleDraft.ScopeWithin />
                </OneButton>
              ) : null}
            </>
          )}
        </Section>
      ) : null}

      {step === 'settle' ? null : catchingUp}

      {editable ? (
        <Folds>
          {changing ? (
            <Fold value="adding" title={<LocaleDraft.AddMore />} note={<LocaleDraft.AddMoreNote />}>
              {adding}
            </Fold>
          ) : null}
          {holds ? (
            <Fold value="written" title={<LocaleDraft.SoFar />} note={<LocaleDraft.SoFarNote procedures={Object.keys(handbook.procedures).length} policies={Object.keys(handbook.policies).length} />}>
              <Written draft={draft.id} handbook={handbook} before={progress.inForce ? base : undefined} />
            </Fold>
          ) : null}
          <Fold value="by-hand" title={<LocaleDraft.ByHand />} note={<LocaleDraft.ByHandNote />}>
            <ByHand draft={draft.id} handbook={handbook} place={place} />
          </Fold>
        </Folds>
      ) : null}
    </>
  )

  // What people say about the lines of it: whoever may, may from the lines themselves.
  const comments = mayComment(standing, draft)
  const saying: Saying = {
    nameOf,
    when,
    answer: comments ? (comment) => answerComment.bind(null, place, draft.id, comment) : undefined,
    settle: ({ on }) => (maySettle(standing, draft, on) ? settleComment.bind(null, place, draft.id, on.id) : undefined),
  }
  const titles = new Map(await Promise.all(threads.map(async ({ on }) => [on.path, await changedInWords(on.path, on.lines.title)] as const)))
  const whatChanges = (
    <>
      {/* To anybody else, that there is more to come is said in the overview. */}
      {unsent && editable ? (
        <Note>
          <LocaleDraft.ChangesUnsent />
        </Note>
      ) : null}
      {parts.length > 0 ? (
        <WhatChanges at={`${at}/changes`} action={comments ? leaveComment.bind(null, place, draft.id) : undefined} parts={parts} threads={threads} places={placed} saying={saying} />
      ) : (
        <Note>
          <LocaleDraft.ChangesNothing />
        </Note>
      )}
      {reviewing}
    </>
  )

  // What was said of the version there is now, with when it was sent, which nobody is kept as having done; and apart from it, of those before.
  const all: Said[] = [...reviews.map((review) => ({ at: review.createdAt, review })), ...threads.map((thread) => ({ at: thread.on.createdAt, thread }))].toSorted((one, other) => other.at.getTime() - one.at.getTime())
  const versionOfIt = (one: Said) => ('review' in one ? one.review.commit : 'thread' in one ? one.thread.on.commit : draft.head)
  const [latest, earlier] = [all.filter((one) => versionOfIt(one) === draft.head), all.filter((one) => versionOfIt(one) !== draft.head)]
  const reviewAt = draft.reviewAt
  const listing = (said: readonly Said[], verbs: typeof REVIEWED) => (
    <ActivityFeed>
      {said.map((one) => {
        if ('thread' in one) {
          const { on } = one.thread
          return (
            <ActivityItem
              key={on.id}
              actor={nameOf(on.person)}
              time={when(one.at)}
              detail={<InHistory thread={one.thread} place={placed.get(on.id)} saying={saying} shows={parts.length > 0 || draft.state !== 'adopted'} />}
            >
              <LocaleDraft.DidCommentOn part={titles.get(on.path)!} /> {on.settledAt ? <Badge status="success"><LocaleDraft.CommentSettled /></Badge> : null}
            </ActivityItem>
          )
        }
        if ('review' in one) {
          const { id, person, body: words, verdict } = one.review
          const Did = verbs[verdict]
          return (
            <ActivityItem key={id} actor={nameOf(person)} time={when(one.at)} detail={words ? <Prose>{words}</Prose> : undefined}>
              <Did />
            </ActivityItem>
          )
        }
        return (
          <ActivityItem key="sent" time={when(one.at)}>
            <LocaleDraft.VersionSent />
          </ActivityItem>
        )
      })}
    </ActivityFeed>
  )
  const conversation =
    all.length > 0 ? (
      <Section id="said" title={<LocaleDraft.Said />}>
        {latest.length > 0 ? (
          listing(
            reviewAt ? [...latest, { at: reviewAt, sent: true as const }].toSorted((one, other) => other.at.getTime() - one.at.getTime()) : latest,
            REVIEWED
          )
        ) : (
          <Note>
            <LocaleDraft.SaidNoneYet />
          </Note>
        )}
        {earlier.length > 0 ? <Folded title={<LocaleDraft.SaidEarlier count={earlier.length} />}>{listing(earlier, REVIEWED_EARLIER)}</Folded> : null}
      </Section>
    ) : null
  const savesByHand = draft.working !== null && editable
  const versions = (
    <>
      {savesByHand ? (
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
            const with_ =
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
                    with_
                  ) : (
                    <>
                      <p>{message}</p>
                      {with_}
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
      {failing ? null : checked}
      {!failing && saved && !finished && standing.drafts && !checks && step !== 'check' ? runChecks(false) : null}
    </>
  )
  const keepers =
    pull && !pull.closedAt ? (
      <Fold value="keepers" title={<Locale.ForKeepers />} note={<LocaleDraft.ForKeepersNote />}>
        <ForKeepers pull={pull} />
      </Fold>
    ) : null

  const parted = tabsOf({ changes: parts.length, reviews: reviewing !== null, said: all.length, versions: history.length, unsaved: savesByHand, proposed: keepers !== null })
  const tabs: DraftTab[] = parted.map((value) => {
    const Label = TABS[value]
    return { value, label: <Label /> }
  })
  const tabbed = tabs.length > 1

  const whole = (
    <Page
      trail={[DRAFTS]}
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
          {draft.referrals.length > 0 ? <RecordHeaderFact label={<LocaleDraft.ReferredTo />}>{[...new Set(draft.referrals.map(({ to }) => committeeName(to)))].join(', ')}</RecordHeaderFact> : null}
          {draft.state === 'review' && draft.reviewAt ? <RecordHeaderFact label={<LocaleDraft.VersionSent />}>{when(draft.reviewAt)}</RecordHeaderFact> : null}
        </>
      }
      actions={
        settles ? (
          <Button size="sm" icon="settings" render={<Link href={`${at}/settings`} />} nativeButton={false}>
            <LocaleDraft.Settings />
          </Button>
        ) : undefined
      }
      tabs={tabbed ? <DraftTabList tabs={tabs} /> : undefined}
    >
      {tabbed ? (
        <>
          <DraftPanel value="overview" label={<LocaleDraft.TabOverview />}>
            {body}
          </DraftPanel>
          {parted.includes('changes') ? (
            <DraftPanel value="changes" label={<LocaleDraft.TabChanges />}>
              {whatChanges}
            </DraftPanel>
          ) : null}
          {parted.includes('history') ? (
            <DraftPanel value="history" label={<LocaleDraft.TabHistory />}>
              {conversation}
              <Section id="versions" title={<LocaleDraft.SavedVersions />}>
                <Note>
                  <LocaleDraft.SavedVersionsNote />
                </Note>
                {versions}
              </Section>
              {keepers ? <Folds>{keepers}</Folds> : null}
            </DraftPanel>
          ) : null}
        </>
      ) : (
        body
      )}
    </Page>
  )
  return (
    <KeepUnposted over={comments ? undefined : draft.state === 'approved' ? <Locale.ErrorOnItsWay /> : finished ? <Locale.ErrorFinished /> : <Locale.ErrorNotAllowed />}>
      {tabbed ? (
        <DraftTabs at={draft.state} tabs={tabs}>
          {whole}
        </DraftTabs>
      ) : (
        whole
      )}
      <PanelColumn />
    </KeepUnposted>
  )
}
