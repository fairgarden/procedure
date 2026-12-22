'use client'

import { useId, useRef, type ReactNode } from 'react'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import { CheckboxGroup } from '@fairgarden/design/forms/checkbox-group'
import { Field, FieldDescription, FieldError, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import { Radio } from '@fairgarden/design/forms/radio'
import { RadioGroup } from '@fairgarden/design/forms/radio-group'
import { Select } from '@fairgarden/design/forms/select'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Fact, FactValue } from '@fairgarden/procedure/lib/handbook/model'
import styles from './fields.module.css'

/** The fields every editor here is made of: each posts under its name, and is read back by `lib/forms`. */

interface Named {
  name: string
  label: ReactNode
  note?: ReactNode
}

export function TextField({
  name,
  label,
  note,
  example,
  defaultValue,
  optional,
  required = false,
  lines,
  chars,
  prefix,
  suffix,
  numeric,
  type: kind,
  since,
  most,
  suggestions,
}: Named & {
  example?: string
  defaultValue?: string | number
  optional?: boolean
  /** The form is not sent without it. */
  required?: boolean
  /** More than one: room for paragraphs. */
  lines?: number
  chars?: number
  prefix?: ReactNode
  suffix?: ReactNode
  numeric?: boolean
  type?: 'date' | 'url'
  /** The earliest day it takes. */
  since?: string
  /** How many characters it takes. */
  most?: number
  /** What has been said before, to say the same way: anything else can be typed. */
  suggestions?: readonly string[]
}) {
  const list = useId()
  return (
    <Field name={name}>
      <FieldLabel marker={optional ? <Locale.Optional /> : undefined}>{label}</FieldLabel>
      {lines ? (
        <Input multiline rows={lines} required={required} defaultValue={defaultValue ?? ''} placeholder={example} />
      ) : (
        <Input
          required={required}
          type={kind}
          min={since}
          maxLength={most}
          defaultValue={defaultValue ?? ''}
          placeholder={example}
          chars={chars}
          prefix={prefix}
          suffix={suffix}
          inputMode={numeric ? 'decimal' : undefined}
          autoComplete="off"
          list={suggestions ? list : undefined}
        />
      )}
      {suggestions ? (
        <datalist id={list}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      ) : null}
      {note ? <FieldDescription>{note}</FieldDescription> : null}
      {required ? (
        <FieldError match="valueMissing">
          <Locale.FieldNeeded />
        </FieldError>
      ) : null}
    </Field>
  )
}

export interface Option {
  value: string
  label: string
}

export function SelectField({
  name,
  label,
  note,
  items,
  defaultValue,
  placeholder,
  saves = false,
}: Named & {
  items: readonly Option[]
  defaultValue?: string
  placeholder?: string
  /** What is picked decides which fields come with it, so it is saved at once. Otherwise they come with the next save. */
  saves?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  return (
    <Field name={name} ref={root}>
      <FieldLabel nativeLabel={false}>{label}</FieldLabel>
      <Select
        items={items}
        defaultValue={defaultValue ?? null}
        placeholder={placeholder}
        // Once the field has the value that the form is to post.
        onValueChange={saves ? () => setTimeout(() => root.current?.closest('form')?.requestSubmit()) : undefined}
      />
      {note ? <FieldDescription>{note}</FieldDescription> : null}
    </Field>
  )
}

/** As long as an answer can be and still have another beside it on a phone. */
const SHORT = 14

/** One of a few, all in view. */
export function RadioField({
  name,
  label,
  note,
  items,
  defaultValue,
  onPick,
}: Named & { items: readonly { value: string; label: ReactNode }[]; defaultValue?: string; onPick?: (value: string) => void }) {
  const id = useId()
  // Yes and No, and the like: beside each other at any width, as the design has them where there is more room than here.
  const short = items.length <= 3 && items.every((item) => typeof item.label === 'string' && item.label.length <= SHORT)
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      <RadioGroup className={short ? styles.beside : undefined} name={name} aria-labelledby={id} defaultValue={defaultValue} onValueChange={(value) => onPick?.(String(value))}>
        {items.map((item) => (
          <Radio key={item.value} value={item.value}>
            {item.label}
          </Radio>
        ))}
      </RadioGroup>
      {note ? <p className={`${type.typeCaption} ${styles.note}`}>{note}</p> : null}
    </div>
  )
}

/** Any of a few, each posted under the same name. */
export function ChecksField({
  name,
  label,
  note,
  items,
  defaultValue = [],
}: Named & { items: readonly { value: string; label: ReactNode }[]; defaultValue?: readonly string[] }) {
  const id = useId()
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      <CheckboxGroup aria-labelledby={id} defaultValue={[...defaultValue]}>
        {items.map((item) => (
          <Checkbox key={item.value} name={name} value={item.value}>
            {item.label}
          </Checkbox>
        ))}
      </CheckboxGroup>
      {note ? <p className={`${type.typeCaption} ${styles.note}`}>{note}</p> : null}
    </div>
  )
}

/** "the applicant's age", as a field's label: a fact is written to go in a sentence. */
export const asLabel = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1)

/** A question for each thing a policy has to know. Every one starts unanswered: a guess would pass for an answer. */
export function FactFields({
  facts,
  currency,
  values = {},
  prefix,
}: {
  facts: readonly Fact[]
  currency: string
  values?: Readonly<Record<string, FactValue>>
  /** What each field's name starts with: `facts`. */
  prefix: string
}) {
  const yes = useText(Locale.Yes)
  const no = useText(Locale.No)
  return (
    <>
      {facts.map((fact) => {
        const name = `${prefix}.${fact.id}`
        const label = asLabel(fact.label)
        const value = values[fact.id]
        if (fact.type === 'yes-no') {
          return (
            <RadioField
              key={fact.id}
              name={name}
              label={label}
              note={fact.help}
              items={[
                { value: 'yes', label: yes },
                { value: 'no', label: no },
              ]}
              defaultValue={typeof value === 'boolean' ? (value ? 'yes' : 'no') : undefined}
            />
          )
        }
        // A long list, such as everything there is to do, is picked from rather than read down.
        if (fact.type === 'choice' && fact.choices.length > 8) {
          return (
            <SelectField
              key={fact.id}
              name={name}
              label={label}
              note={fact.help}
              items={fact.choices.map((choice) => ({ value: choice.id, label: choice.label }))}
              defaultValue={typeof value === 'string' ? value : undefined}
            />
          )
        }
        if (fact.type === 'choice') {
          return (
            <RadioField
              key={fact.id}
              name={name}
              label={label}
              note={fact.help}
              items={fact.choices.map((choice) => ({ value: choice.id, label: choice.label }))}
              defaultValue={typeof value === 'string' ? value : undefined}
            />
          )
        }
        return (
          <TextField
            key={fact.id}
            name={name}
            label={label}
            note={fact.help}
            numeric
            chars={10}
            suffix={fact.type === 'money' ? currency : fact.unit}
            defaultValue={typeof value === 'number' ? value : undefined}
          />
        )
      })}
    </>
  )
}
