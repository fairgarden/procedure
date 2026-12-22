'use client'

import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from './EditorForm'
import { ChecksField, TextField } from './fields'
import styles from './editor.module.css'

/** Sign for an organization, today: a name as somebody signs it, with what they sign as, its seal, or both. */
export function SignForm({ organization, name, as, action }: { organization: string; /** What they are called, and the position they hold that signs. */ name?: string; as?: string; action: EditorAction }) {
  const example = useText(Locale.SignAsExample)
  return (
    <EditorForm action={action} enter="sign">
      <div className={styles.columns}>
        <TextField name="name" label={<Locale.SignName />} optional defaultValue={name} />
        <TextField name="as" label={<Locale.SignAs />} optional example={example} defaultValue={as} />
      </div>
      <ChecksField name="seal" label={<Locale.SignSeal />} note={<Locale.SignNote organization={organization} />} items={[{ value: 'yes', label: <Locale.SignSealYes organization={organization} /> }]} />
      <div className={styles.buttons}>
        <IntentButton intent="sign" variant="solid" size="md">
          <Locale.SignButton organization={organization} />
        </IntentButton>
      </div>
    </EditorForm>
  )
}

/** Write down what was signed on paper, by whoever has it. */
export function PaperForm({ organization, action }: { organization: string; action: EditorAction }) {
  const example = useText(Locale.SignAsExample)
  return (
    <EditorForm action={action} enter="write">
      <p className={styles.note}>
        <Locale.PaperNote />
      </p>
      <div className={styles.columns}>
        <TextField name="name" label={<Locale.PaperName />} optional />
        <TextField name="as" label={<Locale.PaperAs />} optional example={example} />
      </div>
      <TextField name="on" type="date" label={<Locale.PaperOn />} chars={12} required />
      <ChecksField name="seal" label={<Locale.SignSeal />} items={[{ value: 'yes', label: <Locale.PaperSeal organization={organization} /> }]} />
      <div className={styles.buttons}>
        <IntentButton intent="write">
          <Locale.PaperButton />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
