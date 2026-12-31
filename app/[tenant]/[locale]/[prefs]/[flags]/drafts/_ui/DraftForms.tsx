'use client'

import type { ReactNode } from 'react'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { useText } from '@fairgarden/localization/locale'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { settleField } from '@fairgarden/procedure/lib/forms/settle'
import { EditorForm, IntentButton, SaveButton, useAnswer } from '@fairgarden/procedure/lib/ui/EditorForm'
import { KeptForm } from '@fairgarden/procedure/lib/ui/KeptAnswer'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { PolicyLines } from '@fairgarden/procedure/lib/ui/PolicyLines'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** The forms on a draft's page. Each is small enough that what it posts can be read here. */

export function SaveVersion({ action, groups }: { action: EditorAction; groups: readonly { value: string; label: ReactNode }[] }) {
  return (
    <EditorForm action={action}>
      <TextField name="message" label={<LocaleDrafts.VersionNote />} most={MOST.note} />
      {groups.length > 0 ? (
        <RadioField
          name="group"
          label={<LocaleDrafts.VersionFor />}
          items={[{ value: 'me', label: <LocaleDrafts.VersionForMe /> }, ...groups]}
          defaultValue={groups[0].value}
        />
      ) : null}
      <SaveButton>
        <LocaleDrafts.SaveVersion />
      </SaveButton>
      <div>
        <IntentButton icon="restart_alt" intent="discard" variant="text">
          <LocaleDrafts.Discard />
        </IntentButton>
      </div>
    </EditorForm>
  )
}

export function NewProcedure({ action, chapters }: { action: EditorAction; chapters: readonly { value: string; label: string }[] }) {
  const example = useText(LocaleDrafts.NewProcedureExample)
  return (
    <EditorForm action={action}>
      <div className={styles.columns}>
        <TextField name="title" label={<LocaleDrafts.NewProcedureTitle />} example={example} most={MOST.title} />
        {chapters.length > 1 ? (
          <SelectField name="chapter" label={<LocaleDrafts.InChapter />} items={chapters} defaultValue={chapters[0].value} />
        ) : null}
      </div>
      <SaveButton>
        <LocaleDrafts.AddProcedure />
      </SaveButton>
    </EditorForm>
  )
}

export function ReviewForm({ seen, mayApprove }: { seen: string; mayApprove: boolean }) {
  return (
    <KeptForm asks={['approve', 'changes', 'comment']} fields={{ seen }}>
      <ReviewBody mayApprove={mayApprove} />
      <div className={styles.buttons}>
        {mayApprove ? (
          <>
            {/* None of the three is the one to press: which it is, is what they are asked. */}
            <IntentButton intent="approve" size="md" icon="check">
              <LocaleDrafts.Approve />
            </IntentButton>
            <IntentButton intent="changes" size="md" icon="edit">
              <LocaleDrafts.AskForChanges />
            </IntentButton>
          </>
        ) : null}
        <IntentButton intent="comment" size="md">
          <LocaleDrafts.Comment />
        </IntentButton>
      </div>
    </KeptForm>
  )
}

/** With what they wrote, where that was refused: without JavaScript the page they get has a new box. */
function ReviewBody({ mayApprove }: { mayApprove: boolean }) {
  const { typed } = useAnswer()
  return <TextField name="body" label={<LocaleDrafts.ReviewBody />} note={mayApprove ? <LocaleDrafts.ReviewBodyNote /> : undefined} lines={3} most={MOST.said} defaultValue={typed?.body} />
}

export interface VoteValues {
  heldOn: string
  inFavor: number
  against: number
  abstained: number
  entitled: number
  minutes: string | null
  agreedOn?: string | null
}

interface VoteParts {
  vote: Partial<VoteValues> | null
  /** The first day it can have been on: after the last meeting that its own app told of. */
  since?: string
  /** Another organization that has to agree as well, and the earliest it can have. */
  consent?: { by: string; since: string }
  /** The votes that were told, or taken back, in a sentence each. Of a day like that, whoever writes one down is asked whether it is another. */
  another?: ReactNode
}

export function VoteForm({ seen, ...parts }: VoteParts & { seen: string }) {
  return (
    <KeptForm asks={['vote']} fields={{ seen }} enter="vote">
      <VoteFields {...parts} />
      <SaveButton intent="vote">
        <LocaleDrafts.SaveVote />
      </SaveButton>
    </KeptForm>
  )
}

function VoteFields({ vote, since, consent, another }: VoteParts) {
  // What they typed, where that was refused: without JavaScript the page they get has new boxes.
  const { typed } = useAnswer()
  const starts = (name: keyof VoteValues) => typed?.[name] ?? vote?.[name] ?? undefined
  return (
    <>
      <TextField name="heldOn" type="date" since={since} label={<LocaleDrafts.VoteDate />} chars={12} defaultValue={starts('heldOn')} />
      {another ? (
        <ChecksField
          name="another"
          label={<LocaleDrafts.VoteAnother />}
          over={
            <>
              {another} <LocaleDrafts.VoteAnotherAbout />
            </>
          }
          items={[{ value: 'yes', label: <LocaleDrafts.VoteAnotherYes /> }]}
          defaultValue={typed?.another ? ['yes'] : []}
        />
      ) : null}
      <div className={styles.columns}>
        <TextField name="inFavor" numeric chars={6} label={<LocaleDrafts.VoteFor />} defaultValue={starts('inFavor')} />
        <TextField name="against" numeric chars={6} label={<LocaleDrafts.VoteAgainst />} defaultValue={starts('against')} />
        <TextField name="abstained" numeric chars={6} label={<LocaleDrafts.VoteAbstained />} defaultValue={starts('abstained') ?? 0} />
        <TextField name="entitled" numeric chars={6} label={<LocaleDrafts.VoteEntitled />} defaultValue={starts('entitled')} />
      </div>
      <TextField name="minutes" label={<LocaleDrafts.VoteMinutes />} optional most={MOST.note} defaultValue={starts('minutes')} />
      {consent ? <AgreedOn {...consent} on={typed?.agreedOn ?? vote?.agreedOn} /> : null}
    </>
  )
}

/** The day another organization agreed to it: with the vote that is written down here, or alone, under one that a meeting's own app told. */
function AgreedOn({ by, since, on }: { by: string; since: string; on?: string | null }) {
  return <TextField name="agreedOn" type="date" since={since} label={<LocaleDrafts.VoteAgreedOn by={by} />} note={<LocaleDrafts.VoteAgreedOnNote />} optional chars={12} defaultValue={on ?? undefined} />
}

export function AgreedForm({ seen, by, since, on }: { seen: string; by: string; since: string; on: string | null }) {
  return (
    <KeptForm asks={['agreed']} fields={{ seen }} enter="agreed">
      <AgreedOn by={by} since={since} on={on} />
      <SaveButton intent="agreed">
        <LocaleDrafts.SaveAgreed />
      </SaveButton>
    </KeptForm>
  )
}

/** That everybody was told in another way, and when. */
export function ToldForm({ seen, ...day }: { seen: string; /** The day that these words were saved: nobody was told of them before. */ since: string; today: string }) {
  return (
    <KeptForm asks={['told']} fields={{ seen }} enter="told">
      <ToldOn {...day} />
      <SaveButton intent="told">
        <LocaleDrafts.ToldOtherwise />
      </SaveButton>
    </KeptForm>
  )
}

function ToldOn({ since, today }: { since: string; today: string }) {
  const { typed } = useAnswer()
  return <TextField name="on" type="date" since={since} label={<LocaleDrafts.ToldOn />} note={<LocaleDrafts.ToldOnNote />} chars={12} defaultValue={typed?.on ?? today} />
}

/** Which of two votes of one day counts, where a meeting's own app told of one, and somebody wrote one down by hand. */
export function CountsForm({ seen, meeting, revision }: { seen: string; /** The one that was told, as it was told last. */ meeting: string; revision: number }) {
  return (
    <KeptForm asks={['counts:told', 'counts:by-hand']} fields={{ seen, meeting, revision: String(revision) }}>
      <div className={styles.buttons}>
        <IntentButton intent="counts:told" size="md">
          <LocaleDrafts.CountsTold />
        </IntentButton>
        <IntentButton intent="counts:by-hand" size="md">
          <LocaleDrafts.CountsByHand />
        </IntentButton>
      </div>
    </KeptForm>
  )
}

/** A line of what a side says, and whether the other has it otherwise. */
export interface SaidLine {
  text: string
  differs: boolean
}

/** One thing both sides changed, as each has it: null for a side that took it out. */
export interface Settling {
  /** Where, for each part of it that is settled with this. */
  at: string[]
  title: string
  mine: SaidLine[] | null
  theirs: SaidLine[] | null
}

/** What is kept, on the line that says whose it is; or under that, where it is more than one. */
const Said = ({ lines }: { lines: SaidLine[] | null }) => (lines === null ? <LocaleDrafts.NothingThere /> : lines.length === 1 ? lines[0].text : <PolicyLines lines={lines} />)

export function CatchUp({ conflicts, solid, apart = false, beside }: { conflicts: readonly Settling[]; /** Where it is what to do next. */ solid: boolean; /** It is further down than where the page says that. */ apart?: boolean; /** Other buttons, after it. */ beside?: ReactNode }) {
  return (
    <KeptForm asks={apart ? ['catch-up'] : undefined} enter="catch-up">
      {conflicts.map(({ at, title, mine, theirs }) => (
        <RadioField
          key={at[0]}
          name={settleField(at)}
          label={title}
          items={[
            { value: 'mine', label: <><LocaleDrafts.KeepMine />: <Said lines={mine} /></> },
            { value: 'theirs', label: <><LocaleDrafts.KeepTheirs />: <Said lines={theirs} /></> },
          ]}
        />
      ))}
      <div className={styles.buttons}>
        <IntentButton intent="catch-up" variant={solid ? 'solid' : undefined} size="md">
          <LocaleDrafts.CatchUp />
        </IntentButton>
        {beside}
      </div>
    </KeptForm>
  )
}
