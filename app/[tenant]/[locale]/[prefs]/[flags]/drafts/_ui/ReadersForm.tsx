'use client'

import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField } from '@fairgarden/procedure/lib/ui/fields'

/** Who can read a policy once it is adopted: the organization's own people, or anyone, and where. */
export function ReadersForm({ readers, action, seen }: { readers: string; action: EditorAction; seen: string }) {
  return (
    <EditorForm action={action} seen={seen}>
      <RadioField
        name="readers"
        label={<LocaleDraft.ReadersLabel />}
        note={<LocaleDraft.ReadersNote />}
        defaultValue={readers}
        items={[
          { value: 'members', label: <LocaleDrafts.ReadersMembers /> },
          { value: 'terms', label: <LocaleDrafts.ReadersTerms /> },
          { value: 'privacy', label: <LocaleDrafts.ReadersPrivacy /> },
        ]}
      />
      <div>
        <IntentButton intent="save" size="md">
          <LocaleDraft.Save />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
