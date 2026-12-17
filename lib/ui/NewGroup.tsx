'use client'

import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton, SaveButton } from './EditorForm'
import { RadioField, TextField } from './fields'

/** Starting a task force, or a working group. */
export function NewGroup({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action} quiet>
      <RadioField
        name="kind"
        label={<Locale.AdHocKind />}
        items={[
          { value: 'task_force', label: <Locale.KindTaskForce /> },
          { value: 'working_group', label: <Locale.KindWorkingGroup /> },
        ]}
        defaultValue="task_force"
      />
      <TextField name="name" label={<Locale.AdHocName />} />
      <TextField name="purpose" label={<Locale.AdHocPurpose />} optional lines={3} />
      <SaveButton>
        <Locale.CreateAdHoc />
      </SaveButton>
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
