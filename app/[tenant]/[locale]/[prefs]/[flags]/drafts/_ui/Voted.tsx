import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Motion, MotionFact, MotionFacts, MotionTally, MotionTallyRow, type MotionStatus } from '@fairgarden/design/content/motion'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { RecordedVote } from '@fairgarden/procedure/lib/drafts'
import type { Need } from '@fairgarden/procedure/lib/handbook/approval'
import type { DraftState, TakenBack } from '@fairgarden/procedure/lib/schema'
import { Stack } from '@fairgarden/procedure/lib/ui/Page'
import { fellShort, isUnsettled, votedDown } from './readiness'

/**
 * Where the minutes of a meeting are: a link, where that is an address, as the
 * meetings service has it, and otherwise whatever an officer wrote of it. An
 * officer can write anything there, so nothing but the web is linked to.
 */
export function Minutes({ minutes, of }: { minutes: string; /** The day of the meeting, where there is more than one that they could be of. */ of?: Date }) {
  if (!URL.canParse(minutes) || !/^https?:$/.test(new URL(minutes).protocol)) return minutes
  return (
    <TextLink href={minutes} rel="noreferrer">
      {of ? <LocaleDrafts.VoteTakenBackMinutes date={of} /> : <LocaleDrafts.ReadMinutes />}
    </TextLink>
  )
}

/** How it went, in a line: by its count, or as the chair announced it where nobody counted. Where nobody objected, that is how many were there, and of how many. */
export function VoteCount({ vote: { present, consent, inFavor, against, abstained, entitled } }: { vote: Pick<RecordedVote, 'inFavor' | 'against' | 'abstained' | 'entitled'> & { present?: number | null; consent?: boolean | null } }) {
  if (typeof present !== 'number') return <LocaleDrafts.NeedVoteCount inFavor={inFavor} against={against} abstained={abstained} />
  return consent ? <LocaleDrafts.NeedVoteConsent present={present} entitled={entitled} /> : <LocaleDrafts.NeedVoteAnnounced present={present} />
}

/** That a vote was none after all, by what the app that it was held in told of it since. */
export function WasTakenBack({ vote, app }: { vote: TakenBack; app: string }) {
  return <LocaleDrafts.VoteTakenBack date={new Date(`${vote.heldOn}T12:00:00Z`)} app={app} />
}

/** Why a vote of the members adopts nothing, by their own rules for that. */
export function WhyNot({ need: { ahead, lost, uncounted, because } }: { need: Extract<Need, { kind: 'members' }> }) {
  return (
    <>
      {ahead ? <LocaleDrafts.NeedMembersAhead /> : null} {lost ? <LocaleDrafts.NeedVoteLost /> : null} {uncounted ? <LocaleDrafts.NeedVoteUncounted /> : null} {because.join(' ')}
    </>
  )
}

/** What a vote came to, going by what the draft takes. In force, the draft went through, whatever has come to be asked since. */
const cameTo = (state: DraftState, needs: readonly Need[]): { status: MotionStatus; word: ReactNode } => {
  if (state === 'adopted') return { status: 'adopted', word: <LocaleDrafts.VoteAdopted /> }
  const asked = needs.filter(({ kind }) => kind === 'vote' || kind === 'members')
  if (asked.some(votedDown)) return { status: 'failed', word: <LocaleDrafts.VoteLost /> }
  if (asked.length > 0 && asked.every(({ met }) => met)) return { status: 'adopted', word: <LocaleDrafts.VotePassed /> }
  // Too few there, or too soon, or never counted; or nothing in it is for them to adopt.
  return { status: 'pending', word: asked.length === 0 || asked.some(fellShort) ? <LocaleDrafts.VoteNotCounted /> : <LocaleDrafts.VoteAhead /> }
}

/** How they voted on a draft at a meeting: what came of it, when it was, who wrote that down, where the minutes are, and each count beside the others. Where nobody counted, there is none to draw: it says what the chair announced. One that nobody had to hold, and that adopts nothing, says why, and what the draft takes instead. */
export function Voted({ state, vote, needs, voted: inVain, by }: { state: DraftState; vote: RecordedVote; needs: readonly Need[]; /** What it lacks, where the draft takes no vote of them: see `whatItTakes`. */ voted?: Extract<Need, { kind: 'members' }>; /** Whoever wrote it down, by name. */ by: string }) {
  const { heldOn, inFavor, against, abstained, entitled, present, minutes } = vote
  const { status, word } = cameTo(state, inVain ? [...needs, inVain] : needs)
  const voted = inFavor + against + abstained
  return (
    <Motion title={<LocaleDrafts.VoteMotion />} status={status} statusLabel={word}>
      <MotionFacts>
        <MotionFact label={<LocaleDrafts.VoteHeld />}>
          <time dateTime={heldOn}>
            <LocaleDrafts.VoteHeldOn date={new Date(`${heldOn}T12:00:00Z`)} />
          </time>
        </MotionFact>
        <MotionFact label={<LocaleDrafts.VoteWrittenBy />}>{by}</MotionFact>
        {minutes ? (
          <MotionFact label={<LocaleDrafts.VoteMinutesAt />}>
            <Minutes minutes={minutes} />
          </MotionFact>
        ) : null}
        {present === null ? null : (
          <MotionFact label={<LocaleDrafts.VoteHow />}>
            <VoteCount vote={vote} />
          </MotionFact>
        )}
      </MotionFacts>
      {present === null ? (
        <MotionTally total={voted} threshold={<LocaleDrafts.VoteTurnout voted={voted} entitled={entitled} />}>
          <MotionTallyRow label={<LocaleDrafts.VoteFor />} count={inFavor} />
          <MotionTallyRow label={<LocaleDrafts.VoteAgainst />} count={against} />
          <MotionTallyRow label={<LocaleDrafts.VoteAbstained />} count={abstained} />
        </MotionTally>
      ) : null}
      {inVain && !isUnsettled(inVain) && state !== 'adopted' ? (
        <p>
          <WhyNot need={inVain} /> <LocaleDrafts.VoteInVain />
        </p>
      ) : null}
    </Motion>
  )
}

/** Two votes of one day, neither of which counts until somebody has said which: how each went, who told of it, and where its minutes are. */
export function TwoVotes({ votes, children }: { votes: readonly { vote: RecordedVote; /** Whoever wrote it down, or the app that told it, by name. */ by: string; told: boolean }[]; /** The buttons that say which, for whoever can. */ children?: ReactNode }) {
  return (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.VoteTwo date={new Date(`${votes[0].vote.heldOn}T12:00:00Z`)} />}>
      <Stack>
        {votes.map(({ vote, by, told }) => (
          <p key={vote.recordedBy}>
            {told ? <LocaleDrafts.VoteTwoTold app={by} /> : <LocaleDrafts.VoteTwoByHand name={by} />} <VoteCount vote={vote} /> {vote.minutes ? <Minutes minutes={vote.minutes} /> : null}
          </p>
        ))}
        <p>
          <LocaleDrafts.VoteTwoAbout /> {children ? <LocaleDrafts.VoteTwoSay /> : <LocaleDrafts.VoteTwoOfficer />}
        </p>
        {children}
      </Stack>
    </Alert>
  )
}
