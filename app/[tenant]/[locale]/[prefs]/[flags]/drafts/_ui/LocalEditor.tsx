'use client'

import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Ask } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField, TextField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

const exampleOf = ({ starter, procedure, policy }: Ask): string =>
  starter ? `starter:${starter}` : procedure ? `procedure:${procedure}` : policy ? `policy:${policy}` : ''

/** What an organization asks its local groups to settle, each with something to start from if it has one. */
export function LocalEditor({ local, examples, action }: { local: readonly Ask[]; examples: readonly Option[]; action: EditorAction }) {
  const example = useText(LocaleDrafts.LocalTitleExample)
  const none = useText(LocaleDrafts.LocalExampleNone)
  return (
    <EditorForm action={action}>
      <ol className={styles.rows}>
        {local.map((ask, index) => {
          const name = `local.${index}`
          return (
            <li key={ask.id} className={styles.row}>
              <input type="hidden" name={`${name}.id`} value={ask.id} />
              <TextField name={`${name}.title`} label={<LocaleDrafts.LocalTitle />} defaultValue={ask.title} />
              <TextField name={`${name}.asks`} label={<LocaleDrafts.LocalAsks />} optional defaultValue={ask.asks} />
              <RadioField
                name={`${name}.place`}
                label={<LocaleDrafts.LocalPlace />}
                items={[
                  { value: 'bylaws', label: <LocaleDrafts.LocalPlaceBylaws /> },
                  { value: 'pnp', label: <LocaleDrafts.LocalPlacePnp /> },
                ]}
                defaultValue={ask.place}
              />
              <SelectField name={`${name}.example`} label={<LocaleDrafts.LocalExample />} items={[{ value: '', label: none }, ...examples]} defaultValue={exampleOf(ask)} />
              <RowControls path="local" index={index} count={local.length} />
            </li>
          )
        })}
      </ol>
      <div key={local.length} className={styles.line}>
        <TextField name="wanted.local" label={<LocaleDrafts.LocalTitle />} optional example={example} />
        <IntentButton intent="add:local">
          <LocaleDrafts.LocalAdd />
        </IntentButton>
      </div>
      {local.length > 0 ? (
        <SaveButton>
          <LocaleDrafts.Save />
        </SaveButton>
      ) : null}
    </EditorForm>
  )
}
