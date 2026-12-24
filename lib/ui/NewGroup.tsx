'use client'

import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { EditorForm, IntentButton, SaveButton } from './EditorForm'
import { TextField } from './fields'

/** Starting a working group. */
export function NewGroup({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action} quiet>
      <TextField name="name" label={<Locale.AdHocName />} most={MOST.title} />
      <TextField name="purpose" label={<Locale.AdHocPurpose />} optional lines={3} most={MOST.summary} />
      <SaveButton>
        <Locale.CreateAdHoc />
      </SaveButton>
    </EditorForm>
  )
}

/** A task force has reported: a draft takes it off the list it is on. */
export function EndTaskForce({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action} quiet>
      <div>
        <IntentButton intent="end" variant="text">
          <Locale.TaskForceDone />
        </IntentButton>
      </div>
    </EditorForm>
  )
}

export function EndGroup({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action} quiet>
      <div>
        <IntentButton intent="end" variant="text">
          <Locale.EndGroup />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
