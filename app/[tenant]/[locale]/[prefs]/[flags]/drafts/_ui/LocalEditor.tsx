'use client'

import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { YOUR_COMMITTEES } from '@fairgarden/procedure/lib/handbook/limits'
import type { Ask } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField, TextField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

const exampleOf = ({ starter, procedure, policy }: Ask): string =>
  starter ? `starter:${starter}` : procedure ? `procedure:${procedure}` : policy ? `policy:${policy}` : ''

/** The committees it suggests, with a few blank lines to add to. */
function Committees({ name, committees }: { name: string; committees: NonNullable<Ask['committees']> }) {
  const rows = [...committees, ...Array.from({ length: Math.max(0, Math.min(2, 20 - committees.length)) }, () => ({ name: '', purpose: undefined, seated: undefined }))]
  const seats = [
    { value: '', label: useText(LocaleDrafts.LocalCommitteeUnseated) },
    { value: 'executive', label: useText(LocaleDrafts.LocalCommitteeSeated) },
  ]
  return (
    <fieldset className={styles.plain}>
      <legend>
        <LocaleDrafts.LocalCommittees />
      </legend>
      <p className={styles.note}>
        <LocaleDrafts.LocalCommitteesNote />
      </p>
      {rows.map((committee, index) => (
        <div key={index} className={`${styles.inner} ${styles.entry}`}>
          <div className={styles.columns}>
            <TextField name={`${name}.${index}.name`} label={<LocaleDrafts.LocalCommitteeName />} defaultValue={committee.name} />
            <SelectField name={`${name}.${index}.seat`} label={<LocaleDrafts.LocalCommitteeSeat />} items={seats} defaultValue={committee.seated ? 'executive' : ''} />
          </div>
          <TextField name={`${name}.${index}.purpose`} label={<LocaleDrafts.LocalCommitteePurpose />} lines={2} defaultValue={committee.purpose} />
        </div>
      ))}
    </fieldset>
  )
}

/** What an organization asks its local groups to settle, each with something to start from if it has one. `instead` is what everybody's list has, which it can have its own in place of. */
export function LocalEditor({ local, examples, milestones, instead, action, seen }: { local: readonly Ask[]; examples: readonly Option[]; /** When a group comes to need one: the first is by itself, with the rest of what is asked. */ milestones: readonly Option[]; instead: readonly Option[]; action: EditorAction; seen: string }) {
  const example = useText(LocaleDrafts.LocalTitleExample)
  const pick = useText(LocaleDrafts.LocalInsteadPick)
  const none = useText(LocaleDrafts.LocalExampleNone)
  const everybodys = new Map(instead.map(({ value, label }) => [value, label]))
  const left = instead.filter(({ value }) => !local.some(({ id }) => id === value))
  return (
    <EditorForm action={action} seen={seen}>
      <ol className={styles.rows}>
        {local.map((ask, index) => {
          const name = `local.${index}`
          return (
            <li key={ask.id} className={styles.row}>
              <input type="hidden" name={`${name}.id`} value={ask.id} />
              <TextField name={`${name}.title`} label={<LocaleDrafts.LocalTitle />} defaultValue={ask.title} />
              <TextField name={`${name}.asks`} label={<LocaleDrafts.LocalAsks />} optional defaultValue={ask.asks} />
              {everybodys.has(ask.id) ? (
                <>
                  {/* Where that one goes, this one does. */}
                  <input type="hidden" name={`${name}.place`} value={ask.place} />
                  <p className={styles.note}>
                    <LocaleDrafts.LocalInsteadOf title={everybodys.get(ask.id) ?? ''} />
                  </p>
                </>
              ) : (
                <>
                  <RadioField
                    name={`${name}.place`}
                    label={<LocaleDrafts.LocalPlace />}
                    items={[
                      { value: 'bylaws', label: <LocaleDrafts.LocalPlaceBylaws /> },
                      { value: 'pnp', label: <LocaleDrafts.LocalPlacePnp /> },
                    ]}
                    defaultValue={ask.place}
                  />
                  <SelectField name={`${name}.milestone`} label={<LocaleDrafts.LocalMilestone />} note={<LocaleDrafts.LocalMilestoneNote />} items={milestones} defaultValue={ask.milestone ?? ''} />
                </>
              )}
              {ask.id === YOUR_COMMITTEES ? <Committees name={`${name}.committees`} committees={ask.committees ?? []} /> : null}
              <SelectField name={`${name}.example`} label={<LocaleDrafts.LocalExample />} items={[{ value: '', label: none }, ...examples]} defaultValue={exampleOf(ask)} />
              <RowControls path="local" index={index} count={local.length} />
            </li>
          )
        })}
      </ol>
      <div key={local.length} className={styles.line}>
        <TextField name="wanted.local" label={<LocaleDrafts.LocalTitle />} optional example={example} />
        <IntentButton icon="add" intent="add:local">
          <LocaleDrafts.LocalAdd />
        </IntentButton>
      </div>
      <div key={`instead-${local.length}`} className={styles.line}>
        <SelectField name="wanted.instead" label={<LocaleDrafts.LocalInstead />} note={<LocaleDrafts.LocalInsteadNote />} items={left} placeholder={pick} />
        <IntentButton icon="add" intent="add:instead">
          <LocaleDrafts.LocalInsteadAdd />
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
