import { Fragment, type ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { BOARD, committeeRef, groupName, type KnownGroups } from '@fairgarden/procedure/lib/groups'
import { BOARD_APPROVES, LEAD_APPROVES, type Need } from '@fairgarden/procedure/lib/handbook/approval'
import { leadOf } from '@fairgarden/procedure/lib/handbook/bodies'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { possessive, votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { capitalize, listInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import type { Organization } from '@fairgarden/procedure/lib/handbook/model'
import type { TakenBack } from '@fairgarden/procedure/lib/schema'
import { Link } from '@fairgarden/procedure/lib/link'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { groupInSentence } from './Groups'
import { VoteCount, WasTakenBack, WhyNot } from './Voted'
import { fellShort, isUnsettled, type Row, type Waiting } from './readiness'
import styles from './readiness.module.css'

/** What the rows go by to name things: the groups there are, the people, and the organization's own calendar. */
export interface Naming {
  known: KnownGroups
  names: ReadonlyMap<string, string>
  organization: Organization
  /** The parts of the documents that somebody looks after, by whose approval is asked for them: said where a meeting has decided it, and they are asked all the same. */
  after?: ReadonlyMap<string, readonly string[]>
  /** The vote there was, where that was none after all, and the app that told so. */
  takenBack?: { vote: TakenBack; app: string }
}

/** The places on a draft's page a row leads to, those that are there. */
export type Places = Partial<Record<'things' | 'errors' | 'behind' | 'words' | 'checks' | 'needed' | 'vote' | 'decided', string>> & {
  /** Where what it goes against is settled: a page of its own, for whoever can change the draft. */
  against?: string
}

/** A place further down the page, or in another of its tabs: see `DraftTabs`. */
export function Leads({ to, children }: { to: string | undefined; children: ReactNode }) {
  return to ? <TextLink href={`#${to}`}>{children}</TextLink> : children
}

/**
 * The box beside a row, and what it says to somebody who hears it. Empty, it
 * is either beside something still to come, or `inTheWay`: beside what is
 * wrong, which “not yet” would turn around.
 */
const boxOf = (met: boolean, inTheWay = false) => ({ standing: met ? ('settled' as const) : ('open' as const), said: met ? <LocaleDrafts.RowInOrder /> : inTheWay ? <LocaleDrafts.RowInTheWay /> : undefined })

type Asked = Extract<Row, { kind: 'need' }>['need']

const approving = ({ from }: Extract<Need, { kind: 'approvals' }>, { known, organization }: Naming) =>
  groupInSentence(from === LEAD_APPROVES ? leadOf(organization) : from === BOARD_APPROVES ? BOARD : committeeRef(from), known)

/** What the bylaws’ own words make of a vote, beside the numbers: what is in the way, and what is still to be told. */
function ByTheirWords({ need: { because, unsaid, byTheNumbers }, policy }: { need: Extract<Need, { kind: 'vote' }>; policy: string }) {
  const Refused = byTheNumbers ? LocaleDrafts.NeedVoteWordsOnly : LocaleDrafts.NeedVoteWords
  return (
    <>
      {because.length > 0 ? <Refused policy={policy} says={because.join(' ')} /> : null} {unsaid.length > 0 ? <LocaleDrafts.NeedVoteUnsaid policy={policy} says={unsaid.join(' ')} /> : null}
    </>
  )
}

/** One thing adopting it takes, in a line, and what there is of it so far. How a vote went is further down, where it is counted. */
async function NeedRow({ need, naming, places }: { need: Asked; naming: Naming; places: Places }) {
  const { known, names, organization } = naming
  if (need.kind === 'approvals') {
    const { from, needed, given, insteadOf, alone, vacant, met } = need
    const theirs = naming.after?.get(from) ?? []
    // How many there are, and what there is to say of that, apart from each other.
    const said = [
      given.length > 0 ? given.map((person) => names.get(person) ?? person).join(', ') : vacant ? null : <LocaleDrafts.NeedApprovalsGiven given={0} needed={needed} />,
      vacant ? <LocaleDrafts.NeedVacant group={await approving(need, naming)} /> : null,
      insteadOf ? <LocaleDrafts.NeedInsteadOf committee={listInEnglish(insteadOf.map((id) => groupName(committeeRef(id), known) ?? id), 'and')} /> : null,
      alone ? <LocaleDrafts.NeedAlone /> : null,
      theirs.length > 0 ? <LocaleDrafts.NeedApprovalsWhy what={listInEnglish(theirs.map((title) => `“${title}”`), 'and')} count={theirs.length} group={await approving(need, naming)} needed={needed} /> : null,
      // What the members adopt at a meeting takes it no more, so this is before that. The board's own is no matter for them.
      met || from === BOARD_APPROVES ? null : <LocaleDrafts.NeedApprovalsBefore group={capitalize(await approving(need, naming))} voters={possessive(votersOf(organization).many)} />,
    ].filter((each) => each !== null)
    return (
      <Item title={<Leads to={given.length > 0 ? places.words : undefined}><LocaleDrafts.NeedApprovals needed={needed} group={await approving(need, naming)} /></Leads>} {...(met || given.length === 0 ? boxOf(met) : { standing: 'started' as const })}>
        {said.map((each, index) => (
          <Fragment key={index}>
            {index > 0 ? ' · ' : null}
            {each}
          </Fragment>
        ))}
      </Item>
    )
  }
  const box = boxOf(need.met)
  if (need.kind === 'settled') {
    const title = <LocaleDrafts.NeedSettled />
    return (
      <Item title={places.against ? <TextLink render={<Link href={places.against} />}>{title}</TextLink> : title} {...box}>
        {need.against.map(({ policy, title: named, says }) => (
          <Fragment key={policy}>
            <LocaleDrafts.NeedSettledBy policy={named} says={says} />{' '}
          </Fragment>
        ))}
      </Item>
    )
  }
  if (need.kind === 'notice') {
    return (
      <Item title={<LocaleDrafts.NeedNotice days={need.days} />} {...box}>
        {need.waived ? <LocaleDrafts.NeedNoticeWaived /> : need.until ? <LocaleDrafts.NeedNoticeUntil date={localTo(organization, need.until)} /> : need.couldNot ? <LocaleDrafts.NeedNoticeUntold /> : need.letters > 0 ? <LocaleDrafts.NeedNoticeLetters count={need.letters} /> : need.onItsWay ? <LocaleDrafts.NeedNoticeOnItsWay /> : <LocaleDrafts.NeedNoticeStarts />}
      </Item>
    )
  }
  if (need.kind === 'effective') {
    return (
      <Item title={<LocaleDrafts.NeedEffective />} {...box}>
        <LocaleDrafts.NeedEffectiveOn date={new Date(`${need.on}T12:00:00Z`)} />
      </Item>
    )
  }
  if (need.kind === 'corrected') {
    const { heldOn, vote, met, ahead, passed, uncounted, because, same, beyond } = need
    return (
      <Item title={<Leads to={same && beyond.length === 0 ? undefined : places.decided}><LocaleDrafts.NeedCorrected /></Leads>} {...boxOf(met, !ahead)}>
        <LocaleDrafts.NeedCorrectedOn date={new Date(`${heldOn}T12:00:00Z`)} /> <VoteCount vote={vote} /> {ahead ? <LocaleDrafts.NeedMembersAhead /> : null}{' '}
        {passed ? null : uncounted ? <LocaleDrafts.NeedVoteUncounted /> : vote.consent ? <LocaleDrafts.NeedCorrectedFew /> : <LocaleDrafts.NeedCorrectedLost />} {because.join(' ')} {passed && need.alsoAsk.length > 0 ? <LocaleDrafts.NeedCorrectedAlso /> : null} {same ? null : <LocaleDrafts.NeedCorrectedOtherwise />}{' '}
        {beyond.length > 0 ? <LocaleDrafts.NeedCorrectedBeyond what={listInEnglish(beyond.map((title) => `“${title}”`), 'and')} /> : null}
      </Item>
    )
  }
  if (need.kind === 'consent') {
    return (
      <Item title={<Leads to={places.vote}><LocaleDrafts.NeedConsent by={capitalize(need.by)} /></Leads>} {...box}>
        {need.on ? <LocaleDrafts.NeedConsentOn date={new Date(`${need.on}T12:00:00Z`)} /> : <LocaleDrafts.NeedConsentNone />}
      </Item>
    )
  }
  const { vote } = need
  return (
    <Item title={<Leads to={places.vote}>{need.kind === 'members' ? <LocaleDrafts.NeedMembers /> : <LocaleDrafts.NeedVote />}</Leads>} {...boxOf(need.met, fellShort(need) || isUnsettled(need))}>
      {isUnsettled(need) ? <LocaleDrafts.NeedVoteUnsettled /> : vote ? <VoteCount vote={vote} /> : naming.takenBack ? <WasTakenBack {...naming.takenBack} /> : <LocaleDrafts.NeedVoteNone />}{' '}
      {!vote || isUnsettled(need) ? null : need.kind === 'members' ? (
        <WhyNot need={need} />
      ) : need.ahead ? (
        <LocaleDrafts.NeedMembersAhead />
      ) : (
        <>
          {need.lost && !need.byTheNumbers ? <LocaleDrafts.NeedVoteLost /> : null} {need.uncounted ? <LocaleDrafts.NeedVoteUncounted /> : null} {need.quorate ? null : <LocaleDrafts.NeedVoteInquorate />} {need.afterNotice ? null : <LocaleDrafts.NeedVoteEarly />}{' '}
          {need.by ? <ByTheirWords need={need} policy={need.by.title} /> : null}
        </>
      )}
    </Item>
  )
}

const CHECKED = { passed: LocaleDrafts.ChecksPassed, failed: LocaleDrafts.ChecksFailed, stale: LocaleDrafts.RowChecksStale }

function RowItem({ row, naming, places, asking }: { row: Row; naming: Naming; places: Places; /** Who asked for changes, by name. */ asking: readonly string[] }) {
  if (row.kind === 'need') return <NeedRow need={row.need} naming={naming} places={places} />
  // The site is still to be updated: what else there is a line for, and is not met, is wrong with it.
  const box = boxOf(row.met, row.kind !== 'in-force')
  if (row.kind === 'things') return <Item title={row.count > 0 ? <Leads to={places.things}><LocaleDrafts.RowThings count={row.count} /></Leads> : <LocaleDrafts.NeedsNothing />} {...box} />
  if (row.kind === 'errors') return <Item title={<Leads to={row.met ? undefined : places.errors}><LocaleDrafts.RowErrors count={row.count} /></Leads>} {...box} />
  if (row.kind === 'behind') {
    return (
      <Item title={<Leads to={row.met ? undefined : places.behind}>{row.met ? <LocaleDrafts.RowUpToDate /> : <LocaleDrafts.RowBehind />}</Leads>} {...box}>
        {row.conflicts > 0 ? <LocaleDrafts.RowConflicts count={row.conflicts} /> : row.met ? undefined : <LocaleDrafts.RowBehindAbout />}
      </Item>
    )
  }
  if (row.kind === 'words') {
    return (
      <Item title={<Leads to={places.words}><LocaleDrafts.RowWords people={row.people} asking={row.asking} /></Leads>} {...box}>
        {asking.length > 0 ? <LocaleDrafts.NeedObjections names={asking.map((person) => naming.names.get(person) ?? person).join(', ')} /> : undefined}
      </Item>
    )
  }
  if (row.kind === 'checks') {
    const Said = CHECKED[row.said]
    return <Item title={<Leads to={places.checks}><Said /></Leads>} {...box} />
  }
  if (row.kind === 'agreed') return <Item title={<LocaleDrafts.RowAgreed />} {...box} />
  if (row.kind === 'in-force') return <Item title={<LocaleDrafts.RowInForce />} {...box} />
  if (row.kind === 'unsent') return <Item title={<LocaleDrafts.RowUnsent />} {...box} />
  return <Item title={<Leads to={places.needed}><LocaleDrafts.RowNeeded count={row.count} /></Leads>} {...box} />
}

/** Whom it waits for, where there is nothing for whoever is looking to do. */
export async function Waits({ waits, naming, writer, toRepository, officer }: { waits: Waiting; naming: Naming; /** Who started it, by name. */ writer: string; /** What it changes is kept with the files the site is built from. */ toRepository: boolean; /** Whoever is looking is one, and can see that somebody is put on what nobody is on. */ officer: boolean }) {
  if (waits.for !== 'need') {
    if (waits.for === 'officer') return toRepository ? <LocaleDrafts.ReviewReadyRepository /> : <LocaleDrafts.ReviewReady />
    if (waits.for === 'settle-votes') return <LocaleDrafts.WaitsSettleVotes />
    if (waits.for === 'vote-over') return <LocaleDrafts.WaitsVoteOver />
    if (waits.for === 'vote') return <LocaleDrafts.WaitsVoteAgain name={writer} />
    if (waits.for === 'writer') return <LocaleDrafts.WaitsWriter name={writer} />
    return waits.for === 'checks' ? <LocaleDrafts.WaitsChecks /> : <LocaleDrafts.WaitsNothing />
  }
  const { need } = waits
  if (need.kind === 'approvals') {
    const group = await approving(need, naming)
    if (!need.vacant) return <LocaleDrafts.WaitsApproval group={group} />
    return (
      <>
        <LocaleDrafts.WaitsVacant group={group} />{' '}
        {officer ? (
          <TextLink render={<Link href="/structure#names" />}>
            <Locale.KnownAsTitle />
          </TextLink>
        ) : null}
      </>
    )
  }
  if (need.kind === 'settled') return <LocaleDrafts.WaitsSettled />
  if (need.kind === 'corrected') return <LocaleDrafts.WaitsCorrected />
  if (need.kind === 'notice') return need.until ? <LocaleDrafts.WaitsNotice date={localTo(naming.organization, need.until)} /> : need.couldNot ? <LocaleDrafts.WaitsNoticeUntold /> : need.letters > 0 ? <LocaleDrafts.WaitsNoticeLetters count={need.letters} /> : need.onItsWay ? <LocaleDrafts.WaitsNoticeOnItsWay /> : <LocaleDrafts.WaitsNothing />
  if (need.kind === 'effective') return <LocaleDrafts.WaitsDay date={new Date(`${need.on}T12:00:00Z`)} />
  if (need.kind === 'consent') return <LocaleDrafts.WaitsConsent by={capitalize(need.by)} />
  return <LocaleDrafts.WaitsMeeting />
}

/**
 * The first thing on a draft's page: whether it can go forward, what is in
 * the way, a line for each, and the one thing to do about it. What a line is
 * about is further down, or in another tab, and the line leads there.
 */
export function Readiness({
  title,
  rows,
  naming,
  places,
  asking = [],
  also,
  children,
}: {
  title?: ReactNode
  rows: readonly Row[]
  naming: Naming
  places: Places
  asking?: readonly string[]
  /** What is worth a look and in nobody's way, each a link. */
  also?: readonly ReactNode[]
  /** What to do next, and the button that does it. */
  children?: ReactNode
}) {
  return (
    <section className={styles.ready}>
      {title ? <h2 className={type.typeSubhead}>{title}</h2> : null}
      {rows.length > 0 ? (
        <div className={styles.rows}>
          <Items>
            {rows.map((row, index) => (
              <RowItem key={index} row={row} naming={naming} places={places} asking={asking} />
            ))}
          </Items>
        </div>
      ) : null}
      {children}
      {also && also.length > 0 ? (
        <p className={styles.also}>
          <LocaleDrafts.WorthALook />{' '}
          {also.map((each, index) => (
            <span key={index}>
              {index > 0 ? ' · ' : null}
              {each}
            </span>
          ))}
        </p>
      ) : null}
    </section>
  )
}
