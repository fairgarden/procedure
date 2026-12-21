'use client'

import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Badge } from '@fairgarden/design/feedback/badge'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Question } from '@fairgarden/procedure/lib/handbook/questions'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Blank lines after those that are filled in, to add to. */
const BLANK = 1
/** And as many as this in a list with nothing in it yet. */
const FIRST_BLANK = 3

type Rows = Extract<Question, { kind: 'rows' }>

/** A short list of things, with a blank line to add another in. */
function RowsField({ name, label, question: { note, value, columns, most } }: { name: string; label: ReactNode; question: Rows }) {
  const [blank, setBlank] = useState(value.length > 0 ? BLANK : FIRST_BLANK)
  const rows = [...value, ...Array.from({ length: Math.max(0, Math.min(blank, most - value.length)) }, () => ({}) as Record<string, string>)]
  return (
    <fieldset className={styles.plain}>
      <legend>{label}</legend>
      {note ? <p className={styles.note}>{note}</p> : null}
      {rows.map((row, index) => (
        <div key={index} className={`${styles.columns} ${styles.entry}`}>
          {columns.map((column) =>
            column.options ? (
              <SelectField key={column.id} name={`${name}.${index}.${column.id}`} label={column.label} items={column.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={row[column.id] ?? column.options[0].value} />
            ) : (
              <TextField key={column.id} name={`${name}.${index}.${column.id}`} label={column.label} defaultValue={row[column.id]} />
            )
          )}
        </div>
      ))}
      {rows.length < most ? (
        <div>
          <Button type="button" variant="text" size="sm" onClick={() => setBlank(blank + 1)}>
            <LocaleDrafts.AddRow />
          </Button>
        </div>
      ) : null}
    </fieldset>
  )
}

function Answer({ question, currency, onPick }: { question: Question; currency: string; onPick: (value: string) => void }) {
  const name = `answers.${question.id}`
  const { note } = question
  // One asked since the group last answered says so.
  const label = question.fresh ? (
    <>
      {question.label}{' '}
      <Badge variant="static">
        <LocaleDrafts.QuestionNew />
      </Badge>
    </>
  ) : (
    question.label
  )
  switch (question.kind) {
    case 'choice': {
      // Nothing to choose between, for a group like this one.
      if (question.options.length < 2) return null
      // A long list of plain things, such as the months, is picked from rather than read down.
      if (question.options.length > 6) {
        return <SelectField name={name} label={label} note={note} items={question.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={question.value} />
      }
      const items = question.options.map((option) => ({
        value: option.value,
        label:
          option.note || option.standard ? (
            <>
              {option.label}{' '}
              {option.standard ? (
                <Badge variant="static">
                  <LocaleDrafts.RobertsRules />
                </Badge>
              ) : null}{' '}
              {option.note ? <span className={styles.note}>{option.note}</span> : null}
            </>
          ) : (
            option.label
          ),
      }))
      return <RadioField name={name} label={label} note={note} items={items} defaultValue={question.value} onPick={onPick} />
    }
    case 'several':
      return <ChecksField name={name} label={label} note={note} items={question.options} defaultValue={question.value} />
    case 'number':
      // Counted the group's own way: the number, and beside it the unit it is in.
      return question.units ? (
        <div className={styles.counted}>
          <TextField name={name} label={label} note={note} numeric chars={6} defaultValue={question.value} />
          <SelectField name={`${name}-unit`} label={<LocaleDrafts.QuestionUnit />} items={question.units.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={question.units.value} />
        </div>
      ) : (
        <TextField name={name} label={label} note={note} numeric chars={question.money ? 9 : 6} suffix={question.money ? currency : question.unit} defaultValue={question.value} />
      )
    case 'text':
      return (
        <TextField
          name={name}
          label={label}
          note={note}
          optional={question.optional}
          required={question.needed}
          lines={question.lines}
          example={question.example}
          defaultValue={question.value}
        />
      )
    case 'rows':
      return <RowsField name={name} question={question} label={label} />
  }
}

/**
 * A few questions, each answered already the way most groups would, or as this
 * one did the last time. The few that matter are in view; the rest are folded
 * away with their answers, which go along with it all the same. One that hangs
 * on another's answer comes and goes with it.
 */
export function BasicForm({
  questions,
  currency,
  action,
  submit = <LocaleDrafts.ItemBuild />,
  children,
}: {
  questions: readonly Question[]
  currency: string
  action: EditorAction
  submit?: ReactNode
  /** Anything else that goes with them. */
  children?: ReactNode
}) {
  const [picked, setPicked] = useState<Record<string, string>>({})
  const answer = (id: string) => {
    const question = questions.find((candidate) => candidate.id === id)
    return picked[id] ?? (question?.kind === 'choice' ? question.value : undefined)
  }
  const asked = questions.filter(({ when }) => !when || when.is.includes(answer(when.question) ?? ''))
  const standard = (some: readonly Question[]) => some.some((question) => question.kind === 'choice' && question.options.some((option) => option.standard))
  const show = (question: Question) => (
    <Answer key={question.id} question={question} currency={currency} onPick={(value) => setPicked((before) => ({ ...before, [question.id]: value }))} />
  )
  // What is new to them is in view, folded away or not.
  const [first, more] = [asked.filter((question) => !question.more || question.fresh), asked.filter((question) => question.more && !question.fresh)]
  const book = (
    <p className={styles.note}>
      <LocaleDrafts.RobertsRulesNote />
    </p>
  )
  return (
    <EditorForm action={action}>
      {children}
      {first.map(show)}
      {standard(first) ? book : null}
      {more.length > 0 ? (
        <Folded title={<LocaleDrafts.MoreChoices count={more.length} />}>
          <p className={styles.note}>
            <LocaleDrafts.MoreChoicesNote />
          </p>
          {more.map(show)}
          {/* Said once, beside the mark that it is about. */}
          {standard(more) && !standard(first) ? book : null}
        </Folded>
      ) : null}
      <SaveButton intent="build">{submit}</SaveButton>
    </EditorForm>
  )
}

const never = () => () => {}

/** Where they are, as their browser has it: so an evening meeting is dated the day it was, and nobody has to pick a time zone from a list. */
export function TimeZoneHere() {
  const zone = useSyncExternalStore(
    never,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => ''
  )
  return <input type="hidden" name="timeZone" value={zone} />
}

/** Something that is there already, which settles it. */
export function HaveForm({ things, action }: { things: readonly { value: string; title: string }[]; action: EditorAction }) {
  return (
    <EditorForm action={action}>
      <SelectField name="have" label={<LocaleDrafts.ItemHaveLabel />} items={things.map(({ value, title }) => ({ value, label: title }))} />
      <div>
        <IntentButton intent="have">
          <LocaleDrafts.ItemHaveButton />
        </IntentButton>
      </div>
    </EditorForm>
  )
}

/** Putting an item aside, with why if the group says: a parent that asked for it reads it too. */
export function SkipForm({ action }: { action: EditorAction }) {
  return (
    <EditorForm action={action}>
      <TextField name="because" label={<LocaleDrafts.ItemSkipWhy />} note={<LocaleDrafts.ItemSkipWhyNote />} optional chars={60} />
      <div>
        <IntentButton intent="skip">
          <LocaleDrafts.ItemSkip />
        </IntentButton>
      </div>
    </EditorForm>
  )
}
