'use client'

import type { ReactNode } from 'react'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { useText } from '@fairgarden/localization/locale'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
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

export function ReviewForm({ action, seen, mayApprove }: { action: EditorAction; seen: string; mayApprove: boolean }) {
  return (
    <EditorForm action={action} seen={seen} quiet>
      <TextField name="body" label={<LocaleDrafts.ReviewBody />} note={mayApprove ? <LocaleDrafts.ReviewBodyNote /> : undefined} lines={3} most={MOST.said} />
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
    </EditorForm>
  )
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

export function VoteForm({ action, seen, vote, consent }: { action: EditorAction; seen: string; vote: VoteValues | null; /** Another organization that has to agree as well, and the earliest it can have. */ consent?: { by: string; since: string } }) {
  return (
    <EditorForm action={action} seen={seen}>
      <TextField name="heldOn" type="date" label={<LocaleDrafts.VoteDate />} chars={12} defaultValue={vote?.heldOn} />
      <div className={styles.columns}>
        <TextField name="inFavor" numeric chars={6} label={<LocaleDrafts.VoteFor />} defaultValue={vote?.inFavor} />
        <TextField name="against" numeric chars={6} label={<LocaleDrafts.VoteAgainst />} defaultValue={vote?.against} />
        <TextField name="abstained" numeric chars={6} label={<LocaleDrafts.VoteAbstained />} defaultValue={vote?.abstained ?? 0} />
        <TextField name="entitled" numeric chars={6} label={<LocaleDrafts.VoteEntitled />} defaultValue={vote?.entitled} />
      </div>
      <TextField name="minutes" label={<LocaleDrafts.VoteMinutes />} optional most={MOST.note} defaultValue={vote?.minutes ?? undefined} />
      {consent ? <TextField name="agreedOn" type="date" since={consent.since} label={<LocaleDrafts.VoteAgreedOn by={consent.by} />} note={<LocaleDrafts.VoteAgreedOnNote />} optional chars={12} defaultValue={vote?.agreedOn ?? undefined} /> : null}
      <SaveButton>
        <LocaleDrafts.SaveVote />
      </SaveButton>
    </EditorForm>
  )
}

/** One thing both sides changed, as each has it. */
export interface Settling {
  at: string
  title: string
  mine: string | null
  theirs: string | null
}

export function CatchUp({ action, conflicts, solid, beside }: { action: EditorAction; conflicts: readonly Settling[]; /** Where it is what to do next. */ solid: boolean; /** Other buttons, after it. */ beside?: ReactNode }) {
  return (
    <EditorForm action={action} quiet>
      {conflicts.map(({ at, title, mine, theirs }) => (
        <RadioField
          key={at}
          name={`settle:${at}`}
          label={title}
          items={[
            { value: 'mine', label: <><LocaleDrafts.KeepMine />: {mine ?? <LocaleDrafts.NothingThere />}</> },
            { value: 'theirs', label: <><LocaleDrafts.KeepTheirs />: {theirs ?? <LocaleDrafts.NothingThere />}</> },
          ]}
        />
      ))}
      <div className={styles.buttons}>
        <IntentButton intent="catch-up" variant={solid ? 'solid' : undefined} size="md">
          <LocaleDrafts.CatchUp />
        </IntentButton>
        {beside}
      </div>
    </EditorForm>
  )
}
