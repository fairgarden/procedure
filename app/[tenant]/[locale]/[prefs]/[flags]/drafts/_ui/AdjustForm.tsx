'use client'

import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Term } from '@fairgarden/procedure/lib/handbook/model'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** One thing a rule asks, as it reads, and the numbers in it. */
export interface Adjustable {
  id: string
  says: string
  numbers: { at: string; label: string; value: number; suffix?: string }[]
}

function Value({ term, currency }: { term: Term; currency: string }) {
  const name = `set:${term.id}`
  if (term.type === 'choice') {
    return <RadioField name={name} label={term.label} items={term.choices.map(({ id, label }) => ({ value: id, label: label || <LocaleDrafts.SaysNothing /> }))} defaultValue={term.value} />
  }
  if (term.type === 'yes-no') {
    return (
      <RadioField
        name={name}
        label={term.label}
        items={[
          { value: 'yes', label: <Locale.Yes /> },
          { value: 'no', label: <Locale.No /> },
        ]}
        defaultValue={term.value ? 'yes' : 'no'}
      />
    )
  }
  if (term.type === 'time') return <TextField name={name} label={term.label} type="time" chars={12} defaultValue={term.value} />
  if (term.type === 'text') return <TextField name={name} label={term.label} defaultValue={term.value} />
  if (term.type === 'number' || term.type === 'money' || term.type === 'budget-line') {
    return <TextField name={name} label={term.label} numeric chars={9} suffix={term.type === 'number' ? term.unit : currency} defaultValue={term.value} />
  }
  return null
}

/**
 * Changing a rule without taking it apart: its numbers, and what it asks that
 * a group does without. What it says is beside it, so there is nothing here to
 * learn.
 */
export function AdjustForm({
  rules,
  values,
  currency,
  action,
  seen,
}: {
  rules: readonly Adjustable[]
  /** What its words are written with, each to change by itself. */
  values: readonly Term[]
  currency: string
  action: EditorAction
  seen: string
}) {
  return (
    <EditorForm action={action} seen={seen}>
      {rules.length > 0 ? (
      <ul className={styles.rows}>
        {rules.map(({ id, says, numbers }) => (
          <li key={id} className={styles.row}>
            <p>{says}</p>
            {numbers.length > 0 ? (
              <div className={styles.columns}>
                {numbers.map(({ at, label, value, suffix }) => (
                  <TextField key={at} name={`turn:${at}`} label={label} numeric chars={9} suffix={suffix} defaultValue={value} />
                ))}
              </div>
            ) : null}
            {rules.length > 1 ? (
              <div>
                <IntentButton icon="close" intent={`out:${id}`} variant="text" destructive>
                  <LocaleDrafts.TakeOut />
                </IntentButton>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      ) : null}
      {values.map((term) => (
        <Value key={term.id} term={term} currency={currency} />
      ))}
      {values.length > 0 || rules.some(({ numbers }) => numbers.length > 0) ? (
        <SaveButton>
          <LocaleDrafts.Save />
        </SaveButton>
      ) : null}
    </EditorForm>
  )
}
