'use client'

import type { ReactNode } from 'react'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { useText } from '@fairgarden/localization/locale'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** The forms on a draft's page. Each is small enough that what it posts can be read here. */

/**
 * A form that is one button. What goes `beside` it is in the form's own row: a
 * form is as wide as it is given, and what it says when it is refused goes
 * over all of them, so it is never itself one of several in a row.
 */
export function OneButton({
  action,
  intent,
  solid = false,
  destructive = false,
  beside,
  children,
}: {
  action: EditorAction
  intent: string
  solid?: boolean
  destructive?: boolean
  /** Other buttons, after it. */
  beside?: ReactNode
  children: ReactNode
}) {
  return (
    <EditorForm action={action} quiet>
      <div className={styles.buttons}>
        <IntentButton intent={intent} variant={solid ? 'solid' : undefined} destructive={destructive} size={beside ? 'md' : 'sm'}>
          {children}
        </IntentButton>
        {beside}
      </div>
    </EditorForm>
  )
}

export function SaveVersion({ action, groups }: { action: EditorAction; groups: readonly { value: string; label: ReactNode }[] }) {
  return (
    <EditorForm action={action}>
      <TextField name="message" label={<LocaleDrafts.VersionNote />} />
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
        <IntentButton intent="discard" variant="text">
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
        <TextField name="title" label={<LocaleDrafts.NewProcedureTitle />} example={example} />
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
      <TextField name="body" label={<LocaleDrafts.ReviewBody />} lines={3} />
      <div className={styles.buttons}>
        {mayApprove ? (
          <>
            <IntentButton intent="approve" variant="solid">
              <LocaleDrafts.Approve />
            </IntentButton>
            <IntentButton intent="changes">
              <LocaleDrafts.AskForChanges />
            </IntentButton>
          </>
        ) : null}
        <IntentButton intent="comment">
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
}

export function VoteForm({ action, seen, vote }: { action: EditorAction; seen: string; vote: VoteValues | null }) {
  return (
    <EditorForm action={action} seen={seen}>
      <TextField name="heldOn" type="date" label={<LocaleDrafts.VoteDate />} chars={12} defaultValue={vote?.heldOn} />
      <div className={styles.columns}>
        <TextField name="inFavor" numeric chars={6} label={<LocaleDrafts.VoteFor />} defaultValue={vote?.inFavor} />
        <TextField name="against" numeric chars={6} label={<LocaleDrafts.VoteAgainst />} defaultValue={vote?.against} />
        <TextField name="abstained" numeric chars={6} label={<LocaleDrafts.VoteAbstained />} defaultValue={vote?.abstained ?? 0} />
        <TextField name="entitled" numeric chars={6} label={<LocaleDrafts.VoteEntitled />} defaultValue={vote?.entitled} />
      </div>
      <TextField name="minutes" label={<LocaleDrafts.VoteMinutes />} optional defaultValue={vote?.minutes ?? undefined} />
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

export function CatchUp({ action, conflicts }: { action: EditorAction; conflicts: readonly Settling[] }) {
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
      <SaveButton>
        <LocaleDrafts.CatchUp />
      </SaveButton>
    </EditorForm>
  )
}
