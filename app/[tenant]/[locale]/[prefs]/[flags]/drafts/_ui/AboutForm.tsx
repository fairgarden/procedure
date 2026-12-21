'use client'

import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { saveAbout } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { ABOUT_LABELS } from '@fairgarden/procedure/lib/handbook/about'
import type { About } from '@fairgarden/procedure/lib/handbook/model'
import type { Place } from '@fairgarden/procedure/lib/href'
import { EditorForm, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField } from '@fairgarden/procedure/lib/ui/fields'

/** What the group does, or has. Its checklist follows as soon as it is saved: it is no rule, so nobody has to agree to it. */
export function AboutForm({ place, about }: { place: Place; about: readonly About[] }) {
  return (
    <EditorForm action={saveAbout.bind(null, place)}>
      <ChecksField name="about" label={<Locale.ChecklistAboutLabel />} note={<Locale.ChecklistAboutAsk />} items={Object.entries(ABOUT_LABELS).map(([value, label]) => ({ value, label }))} defaultValue={about} />
      <SaveButton>
        <Locale.ChecklistAboutSave />
      </SaveButton>
    </EditorForm>
  )
}
