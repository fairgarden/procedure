'use client'

import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { SelectField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Leave a draft to another committee. `from` is asked only of somebody who can for more than one. */
export function ReferForm({ action, from, to }: { action: EditorAction; from: readonly { value: string; label: string }[]; to: readonly { value: string; label: string }[] }) {
  return (
    <EditorForm action={action} quiet>
      <div className={styles.columns}>
        {from.length > 1 ? <SelectField name="from" label={<LocaleDrafts.ReferFrom />} items={from} defaultValue={from[0].value} /> : <input type="hidden" name="from" value={from[0].value} />}
        <SelectField name="to" label={<LocaleDrafts.ReferTo />} items={to} defaultValue={to[0].value} />
      </div>
      <div className={styles.buttons}>
        <IntentButton intent="refer">
          <LocaleDrafts.ReferButton />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
