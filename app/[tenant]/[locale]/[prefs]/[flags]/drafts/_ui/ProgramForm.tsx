'use client'

import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Chapter, Committee } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'

/** What a program is called, what it is, and which committee runs it. */
export function ProgramForm({ action, seen, program, committees }: { action: EditorAction; seen: string; program: Pick<Chapter, 'title' | 'intro' | 'owner'>; committees: readonly Pick<Committee, 'id' | 'name'>[] }) {
  const nobody = useText(LocaleDrafts.ProgramNoCommittee)
  return (
    <EditorForm action={action} seen={seen}>
      <TextField name="title" label={<LocaleDrafts.ProgramTitle />} defaultValue={program.title} />
      <TextField name="intro" label={<LocaleDrafts.ProgramWhat />} optional lines={3} defaultValue={program.intro} />
      <SelectField name="owner" label={<LocaleDrafts.ProgramKeeper />} note={<LocaleDrafts.ProgramKeeperNote />} items={[{ value: '', label: nobody }, ...committees.map(({ id, name }) => ({ value: id, label: name || id }))]} defaultValue={program.owner ?? ''} />
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
