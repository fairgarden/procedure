'use client'

import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { SelectField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Begin a policy with the words of a motion, in one of these chapters. None is picked to begin with: which one it is decides who looks after the policy, and who approves what changes in it. */
export function WriteMotionForm({ action, chapters, pick }: { action: EditorAction; chapters: readonly Option[]; /** Where no chapter is picked yet. */ pick: string }) {
  return (
    <EditorForm action={action} quiet>
      <SelectField name="chapter" label={<LocaleDrafts.DecidedChapter />} note={<LocaleDrafts.DecidedChapterNote />} items={chapters} placeholder={pick} />
      <div className={styles.buttons}>
        <IntentButton intent="write" variant="solid" size="md">
          <LocaleDrafts.DecidedWrite />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
