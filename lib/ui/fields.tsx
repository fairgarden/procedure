'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import { checkboxGroup } from '@fairgarden/design/forms/checkbox-group'
import { Field, FieldDescription, FieldError, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import { Radio } from '@fairgarden/design/forms/radio'
import { RadioGroup } from '@fairgarden/design/forms/radio-group'
import { Select } from '@fairgarden/design/forms/select'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { ONCE } from '@fairgarden/procedure/lib/forms/once'
import type { Fact, FactValue } from '@fairgarden/procedure/lib/handbook/model'
import { seek, type Who } from '@fairgarden/procedure/lib/handbook/who'
import styles from './fields.module.css'
import { useScripted } from './scripted'

/** The fields every editor here is made of: each posts under its name, and is read back by `lib/forms`. */

interface Named {
  name: string
  label: ReactNode
  note?: ReactNode
  /** The form can say at this field why what was sent of it was not taken: see `wrong` of `EditorForm`. */
  refusable?: boolean
}

/**
 * Whoever there is to pick from, and anybody else can be typed. What is in the
 * field already is an answer, and not what somebody is looking for: until they
 * type, all of them are there.
 */
function WhoInput({ who, defaultValue, example, required, onType }: { who: Who; defaultValue: string; example?: string; required: boolean; onType?: (value: string) => void }) {
  const [value, setValue] = useState(defaultValue)
  const [sought, setSought] = useState('')
  const labels = { positions: useText(Locale.WhoPositions), groups: useText(Locale.WhoGroups), committees: useText(Locale.WhoCommittees), others: useText(Locale.WhoOthers) }
  const found = seek(who, sought)
  const items = (['positions', 'committees', 'groups', 'others'] as const).flatMap((kind) => {
    const some = found[kind] ?? []
    return some.length > 0 ? [{ label: labels[kind], items: some.map((each) => ({ value: each })) }] : []
  })
  return (
    <Autocomplete
      items={items}
      filter={null}
      value={value}
      onValueChange={(next, { reason }) => {
        setValue(next)
        onType?.(next)
        setSought(reason === 'input-change' ? next : '')
      }}
      onOpenChange={(open) => (open ? undefined : setSought(''))}
      openOnInputClick
      showTrigger
      triggerLabel={<Locale.WhoShow />}
      placeholder={example}
      required={required}
      clearLabel={<Locale.FindClear />}
      emptyText={<Locale.WhoNone />}
    />
  )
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
  who,
  first = false,
  onType,
  refusable = false,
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
  type?: 'date' | 'time' | 'url'
  /** The earliest day it takes. */
  since?: string
  /** How many characters it takes. */
  most?: number
  /** Whoever comes to the page is taken to it, without JavaScript as well: for one they were in the middle of. */
  first?: boolean
  /** It is somebody who does something: these are offered, and anybody else can be typed. */
  who?: Who
  /** Of one line: told each time it is something else. */
  onType?: (value: string) => void
}) {
  const [about, said] = [useId(), useId()]
  // The design system has the note, and what is wrong with it, read out with the box once its JavaScript is there; until then, and where there is none, this does.
  const by = [...(note ? [about] : []), ...(refusable ? [said] : [])]
  const read = !useScripted() && by.length > 0 ? { 'aria-describedby': by.join(' ') } : {}
  return (
    <Field name={name}>
      <FieldLabel marker={optional ? <Locale.Optional /> : undefined}>{label}</FieldLabel>
      {lines ? (
        <Input {...read} multiline rows={lines} required={required} maxLength={most} autoFocus={first || undefined} defaultValue={defaultValue ?? ''} placeholder={example} />
      ) : who ? (
        // Afresh once what is kept is something else.
        <WhoInput key={defaultValue} who={who} defaultValue={String(defaultValue ?? '')} example={example} required={required} onType={onType} />
      ) : (
        <Input
          {...read}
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
          onValueChange={onType && ((value) => onType(String(value)))}
        />
      )}
      {note ? <FieldDescription id={about}>{note}</FieldDescription> : null}
      {required ? (
        <FieldError match="valueMissing">
          <Locale.FieldNeeded />
        </FieldError>
      ) : null}
      {refusable ? <FieldError id={said} /> : null}
    </Field>
  )
}

export interface Option {
  value: string
  label: string
}

/** One of many, of which only the one that is picked is in view. */
export function SelectField({
  name,
  label,
  note,
  items,
  defaultValue,
  placeholder,
  saves = false,
  onPick,
  refusable = false,
}: Named & {
  items: readonly Option[]
  defaultValue?: string
  placeholder?: string
  /** What is picked decides which fields come with it, so it is saved at once. Otherwise they come with the next save. */
  saves?: boolean
  onPick?: (value: string) => void
}) {
  const [root, id, said] = [useRef<HTMLDivElement>(null), useId(), useId()]
  return (
    <Field name={name} ref={root}>
      <FieldLabel nativeLabel={false} id={id}>
        {label}
      </FieldLabel>
      {/* The design system's list opens by script alone. Without one, the browser's own is in its place. Both are sent, this one first: see `ONCE`. */}
      <noscript className={styles.plain}>
        <input type="hidden" name={ONCE} value={name} />
        <select name={name} aria-labelledby={id} aria-describedby={refusable ? said : undefined} defaultValue={defaultValue ?? ''}>
          {items.some(({ value }) => value === (defaultValue ?? '')) ? null : <option value="">{placeholder}</option>}
          {items.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </noscript>
      <Select
        className={styles.list}
        items={items}
        defaultValue={defaultValue ?? null}
        placeholder={placeholder}
        // Once the field has the value that the form is to post.
        onValueChange={saves ? () => setTimeout(() => root.current?.closest('form')?.requestSubmit()) : onPick && ((value) => onPick(String(value)))}
      />
      {note ? <FieldDescription>{note}</FieldDescription> : null}
      {refusable ? <FieldError id={said} /> : null}
    </Field>
  )
}

/** One to pick or to tick, with what goes under it on a line of its own: what picking it means, where its label doesn't say. */
export interface Choice {
  value: string
  label: ReactNode
  note?: ReactNode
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
  beside,
  onPick,
}: Named & { items: readonly Choice[]; defaultValue?: string; /** They are a word or two each, whatever is beside it, so as many go in a row as there is room for. */ beside?: boolean; onPick?: (value: string) => void }) {
  const id = useId()
  // Yes and No, and the like: beside each other at any width, as the design has them where there is more room than here.
  const short = beside || (items.length <= 3 && items.every((item) => !item.note && typeof item.label === 'string' && item.label.length <= SHORT))
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      <RadioGroup className={short ? styles.beside : undefined} name={name} aria-labelledby={id} defaultValue={defaultValue} onValueChange={(value) => onPick?.(String(value))}>
        {items.map((item) => (
          <Radio key={item.value} value={item.value} description={item.note}>
            {item.label}
          </Radio>
        ))}
      </RadioGroup>
      {note ? <p className={`${type.typeCaption} ${styles.note}`}>{note}</p> : null}
    </div>
  )
}

/**
 * Any of a few, each posted under the same name. Laid out as the design's
 * group, and each a box of its own: in the group itself, one that starts
 * unticked posts nothing to go by until a script has run.
 */
export function ChecksField({
  name,
  label,
  over,
  note,
  items,
  defaultValue = [],
  onPick,
}: Named & {
  /** What there is besides, which none of them says: read before they are. */
  over?: ReactNode
  items: readonly Choice[]
  defaultValue?: readonly string[]
  onPick?: (values: string[]) => void
}) {
  const id = useId()
  const besides = useId()
  const root = useRef<HTMLDivElement>(null)
  return (
    <div className={styles.group}>
      <p id={id} className={type.typeFieldLabel}>
        {label}
      </p>
      {over ? (
        <p id={besides} className={styles.over}>
          {over}
        </p>
      ) : null}
      <div ref={root} role="group" aria-labelledby={id} aria-describedby={over ? besides : undefined} className={checkboxGroup()}>
        {items.map((item) => (
          <Checkbox
            key={item.value}
            name={name}
            value={item.value}
            description={item.note}
            defaultChecked={defaultValue.includes(item.value)}
            onCheckedChange={onPick && (() => onPick([...root.current!.querySelectorAll<HTMLInputElement>('input:checked')].map(({ value }) => value)))}
          >
            {item.label}
          </Checkbox>
        ))}
      </div>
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
