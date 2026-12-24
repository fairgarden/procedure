'use client'

import type { ReactNode } from 'react'
import { useText } from '@fairgarden/localization/locale'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, TextField } from '@fairgarden/procedure/lib/ui/fields'

/** What a draft is about and who works on it: to start one, and to change that. */
export function DraftDetails({
  action,
  groups,
  submit,
  draft,
}: {
  action: EditorAction
  groups: readonly { value: string; label: ReactNode }[]
  submit: ReactNode
  draft?: { title: string; summary: string | null; groups: readonly string[]; effectiveOn: string | null; state: string }
}) {
  const example = useText(LocaleDrafts.DraftTitleExample)
  return (
    <EditorForm action={action}>
      <TextField name="title" label={<LocaleDrafts.DraftTitle />} example={example} most={MOST.title} defaultValue={draft?.title} />
      <TextField name="summary" label={<LocaleDrafts.DraftSummary />} note={<LocaleDrafts.DraftSummaryNote />} optional lines={3} most={MOST.summary} defaultValue={draft?.summary ?? undefined} />
      <ChecksField name="groups" label={<LocaleDrafts.DraftGroups />} note={<LocaleDrafts.DraftGroupsNote />} items={groups} defaultValue={draft?.groups} />
      {/* What is being agreed to, so it is not changed while it is. */}
      {draft && draft.state === 'open' ? (
        <TextField name="effectiveOn" type="date" label={<LocaleDraft.EffectiveOn />} note={<LocaleDraft.EffectiveOnNote />} optional chars={12} defaultValue={draft.effectiveOn ?? undefined} />
      ) : null}
      <SaveButton>{submit}</SaveButton>
    </EditorForm>
  )
}
