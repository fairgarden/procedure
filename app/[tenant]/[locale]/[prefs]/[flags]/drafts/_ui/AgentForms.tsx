'use client'

import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** What somebody's agent gave them, to look over before it goes in the draft. */
export function PasteReply({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action} quiet>
      <TextField name="reply" label={<LocaleDrafts.AgentReply />} note={<LocaleDrafts.AgentReplyNote />} lines={6} required />
      <SaveButton icon="difference">
        <LocaleDrafts.AgentLook />
      </SaveButton>
    </EditorForm>
  )
}

/** Put it in, or throw it away. */
export function TakeReply({ action, ready }: { action: EditorAction; /** Nothing in it has to be put right first. */ ready: boolean }) {
  return (
    <EditorForm action={action} quiet>
      <div className={styles.buttons}>
        <IntentButton intent="in" variant={ready ? 'solid' : undefined} size="md" icon="check">
          {ready ? <LocaleDrafts.AgentPutIn /> : <LocaleDrafts.AgentPutInAnyway />}
        </IntentButton>
        <IntentButton intent="drop" size="md" variant="text" icon="delete" destructive>
          <LocaleDrafts.AgentDrop />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
