import type { ReactNode } from 'react'
import { Motion, MotionFact, MotionFacts } from '@fairgarden/design/content/motion'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { DecisionSpec } from '@fairgarden/procedure/lib/decision-spec'
import { asVote, type Carried, type Decision } from '@fairgarden/procedure/lib/drafts'
import { canDecide, decidingName } from '@fairgarden/procedure/lib/handbook/bodies'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { titleOf, type Since } from '@fairgarden/procedure/lib/in-turn'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Otherwise } from '@fairgarden/procedure/lib/ui/Otherwise'
import { Note, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Settled } from '@fairgarden/procedure/lib/ui/Settled'
import { Minutes, VoteCount } from './Voted'

const WAYS: Record<DecisionSpec['vote']['method'], ReactNode> = {
  consent: <LocaleDrafts.WayConsent />,
  voice: <LocaleDrafts.WayVoice />,
  hands: <LocaleDrafts.WayHands />,
  standing: <LocaleDrafts.WayStanding />,
  counted: <LocaleDrafts.WayCounted />,
  'roll-call': <LocaleDrafts.WayRollCall />,
  ballot: <LocaleDrafts.WayBallot />,
}

/** A day by itself, with no time to it. */
const asDay = (day: string): Date => new Date(`${day}T12:00:00Z`)

/** More of a motion than this is folded away: what there is to do is under it. */
const LONG = 600

/** What of it the draft carries out. */
function CarriesOut({ applies, inForce, written, corrects }: { applies: DecisionSpec['applies']; inForce: Handbook; written: boolean; corrects: boolean }) {
  if (corrects && !(applies.kind === 'draft' && applies.version === undefined)) return <LocaleDrafts.DecidedCorrects />
  if (applies.kind === 'draft') return applies.version !== undefined ? <LocaleDrafts.DecidedDraftWords /> : written ? <LocaleDrafts.DecidedDraft /> : <LocaleDrafts.DecidedToWrite />
  // Something decided once is in no document: only one from before those were kept in Meetings has a draft.
  if (applies.kind !== 'setting') return null
  const [id] = applies.setting.split('/')
  const policy = Object.hasOwn(inForce.policies, id) ? inForce.policies[id] : undefined
  return (
    <>
      <LocaleDrafts.DecidedSetting /> {policy ? <Link href={`/policies/${id}`}>{policy.title}</Link> : null}
    </>
  )
}

function Decided({ spec, corrects, handbook, inForce, written, begin, isOver = false }: { /** The draft says something else, which is said under this, or it was given up: this is not what it does. */ isOver?: boolean; spec: DecisionSpec; /** It is in force, and this puts it right. */ corrects: boolean; handbook: Handbook; inForce: Handbook; written: boolean; begin?: ReactNode }) {
  const { motion, body, heldOn, minutes, vote, applies, corrected, effectiveOn } = spec
  const { method, adopted, inFavor } = vote
  // With no name of its own it goes by its words, which are not said twice.
  const words = !motion.title && !('name' in applies && applies.kind !== 'draft') && motion.text.length <= 200 && !motion.text.includes('\n') ? undefined : motion.text
  return (
    <Motion title={words === undefined ? motion.text.replace(/\.$/, '') : titleOf(spec)} status={adopted ? 'adopted' : 'failed'} statusLabel={adopted ? <LocaleDrafts.VoteAdopted /> : <LocaleDrafts.VoteLost />}>
      {words === undefined ? null : words.length > LONG ? (
        <Folded title={<LocaleDrafts.DecidedWords />}>
          <Prose>{words}</Prose>
        </Folded>
      ) : (
        <div>
          <Prose>{words}</Prose>
        </div>
      )}
      <MotionFacts>
        <MotionFact label={<LocaleDrafts.DecidedBy />}>{canDecide(handbook, body) ? capitalize(decidingName(handbook, body)) : body}</MotionFact>
        <MotionFact label={<LocaleDrafts.VoteHeld />}>
          <time dateTime={heldOn}>
            <LocaleDrafts.VoteHeldOn date={new Date(`${heldOn}T12:00:00Z`)} />
          </time>
        </MotionFact>
        {motion.movedBy ? <MotionFact label={<LocaleDrafts.DecidedMovedBy />}>{motion.movedBy}</MotionFact> : null}
        <MotionFact label={<LocaleDrafts.VoteHow />}>
          {WAYS[method]}{' '}
          {inFavor !== undefined || adopted ? <VoteCount vote={asVote(vote)} /> : null}
        </MotionFact>
        {effectiveOn ? (
          <MotionFact label={<LocaleDrafts.DecidedFrom />}>
            <time dateTime={effectiveOn}>
              <LocaleDrafts.VoteHeldOn date={new Date(`${effectiveOn}T12:00:00Z`)} />
            </time>
          </MotionFact>
        ) : null}
        <MotionFact label={<LocaleDrafts.VoteMinutesAt />}>
          <Minutes minutes={minutes} />
        </MotionFact>
        {corrected ? (
          <MotionFact label={<LocaleDrafts.DecidedCorrected />}>
            <time dateTime={corrected.heldOn}>
              <LocaleDrafts.VoteHeldOn date={new Date(`${corrected.heldOn}T12:00:00Z`)} />
            </time>
            . {WAYS[corrected.vote.method]} {corrected.vote.inFavor !== undefined || corrected.vote.adopted ? <VoteCount vote={asVote(corrected.vote)} /> : null} <Minutes minutes={corrected.minutes} />
          </MotionFact>
        ) : null}
      </MotionFacts>
      {isOver ? null : (
        <p>
          <CarriesOut applies={applies} inForce={inForce} written={written} corrects={corrects} /> {begin ? <LocaleDrafts.DecidedWriteAbout /> : null}
        </p>
      )}
      {begin}
    </Motion>
  )
}

/** What the draft says is not what was decided, or is that and more: both, beside each other, and how to put it right. */
function NotAsDecided({ held, spec: { corrected }, says, adopted, over, putBack }: { held: NonNullable<Carried['held']>; spec: DecisionSpec; says: Handbook; adopted: boolean; over?: 'given-up' | 'kept'; putBack?: ReactNode }) {
  // Given up, it says nothing to anybody by now; and where that is for what is in force, only that is beside what was decided.
  if (over) return over === 'kept' ? <Otherwise held={held} says={says} label={<LocaleDrafts.KeptInForce />} marks={<LocaleDrafts.DecidedMarksKept />} /> : null
  const sides = <Otherwise held={held} says={says} label={adopted ? <Locale.AsAdopted /> : <LocaleDrafts.After />} marks={adopted ? <Locale.OtherwiseMarks /> : <LocaleDrafts.DecidedMarks />} adopted={adopted} />
  if (held.is && held.otherwise.length === 0) return adopted || !held.besides ? null : <Note><LocaleDrafts.DecidedBesides /></Note>
  if (held.is) {
    return (
      <>
        <p>
          <Locale.OtherwiseKept />
        </p>
        {sides}
      </>
    )
  }
  return (
    <Alert
      status={adopted ? 'info' : 'warning'}
      statusLabel={adopted ? <Locale.StatusInformation /> : <Locale.StatusWarning />}
      title={adopted ? <LocaleDrafts.DecidedAdoptedOtherwise /> : corrected ? <LocaleDrafts.DecidedOtherwiseApproved /> : <LocaleDrafts.DecidedOtherwise />}
    >
      <Stack>
        <p>{adopted ? <LocaleDrafts.DecidedAdoptedOtherwiseAbout /> : !held.decided && !held.day ? <LocaleDrafts.DecidedOtherwiseWords /> : corrected ? <LocaleDrafts.DecidedOtherwiseApprovedAbout /> : <LocaleDrafts.DecidedOtherwiseAbout />}</p>
        {sides}
        {held.decided || held.day ? putBack : null}
      </Stack>
    </Alert>
  )
}

/**
 * What meetings decided that a draft carries out, each in the words it was
 * adopted in: over what the draft says, for somebody to hold the one to the
 * other. Where that is known word for word, it is held to it here.
 */
export function WhatWasDecided({
  decisions,
  handbook,
  says,
  inForce,
  written,
  adopted = false,
  over,
  begin,
  putBack,
}: {
  decisions: readonly Carried[]
  /** The draft's own, which can have a body that is not in force yet. */
  handbook: Handbook
  /** The documents that each was held to. */
  says: Handbook
  inForce: Handbook
  /** Whether the draft changes anything yet, saved as a version or not. */
  written: boolean
  /** It is in force. */
  adopted?: boolean
  /** It is no longer to be adopted: somebody gave it up, or kept all that is in force over it. */
  over?: 'given-up' | 'kept'
  /** How to begin one that is still to be written. */
  begin?: (decision: Decision) => ReactNode
  /** How to put back what was decided. */
  putBack?: (decision: Decision) => ReactNode
}) {
  return decisions.map((decision) => {
    const { uid, spec, was, held } = decision
    const toWrite = !written && spec.applies.kind === 'draft' && spec.applies.version === undefined
    return (
      <Settled key={uid} apart name={uid} now={held?.is === false ? 'otherwise' : 'as-decided'}>
        <Decided spec={spec} corrects={was.length > 0} handbook={handbook} inForce={inForce} written={written} begin={toWrite ? begin?.(decision) : undefined} isOver={over !== undefined || held?.is === false} />
        {held ? <NotAsDecided held={held} spec={spec} says={says} adopted={adopted} over={over} putBack={putBack?.(decision)} /> : null}
      </Settled>
    )
  })
}

/** What later meetings decided about the same thing, each in the words it was adopted in: no draft of theirs is this one. */
export function DecidedSince({ decisions, handbook, inForce }: { decisions: readonly Decision[]; handbook: Handbook; inForce: Handbook }) {
  return decisions.map(({ uid, spec }) => <Decided key={uid} spec={spec} corrects={false} handbook={handbook} inForce={inForce} written={false} isOver />)
}

/** The same in a line each, beside the button that adopts it: its day, what it goes by, and its minutes. */
export function SinceInShort({ decisions }: { decisions: readonly Since[] }) {
  return decisions.map(({ uid, spec, by }) => (
    <p key={uid}>
      {by === 'day' ? <LocaleDrafts.SinceInForce from={asDay(spec.effectiveOn!)} date={asDay(spec.heldOn)} title={titleOf(spec)} /> : <LocaleDrafts.SinceOn date={asDay(spec.heldOn)} title={titleOf(spec)} />} <Minutes minutes={spec.minutes} />
    </p>
  ))
}
