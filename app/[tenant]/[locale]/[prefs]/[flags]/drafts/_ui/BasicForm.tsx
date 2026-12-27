'use client'

import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Tag } from '@fairgarden/design/feedback/tag'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { isAsked, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { onlySome, type Who } from '@fairgarden/procedure/lib/handbook/who'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Blank lines after those that are filled in, to add to. */
const BLANK = 1
/** And as many as this in a list with nothing in it yet: without its JavaScript, a form has no button that adds another. */
const FIRST_BLANK = 3
/** But one, where each takes a line of fields: three of those are a page of empty boxes before anything is asked. */
const WIDE = 2

type Rows = Extract<Question, { kind: 'rows' }>

/** A short list of things, with a blank line to add another in. */
function RowsField({ name, label, who, question: { note, value, columns, most } }: { name: string; label: ReactNode; who?: Who; question: Rows }) {
  const [blank, setBlank] = useState(value.length > 0 || columns.length > WIDE ? BLANK : FIRST_BLANK)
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
              <TextField key={column.id} name={`${name}.${index}.${column.id}`} label={column.label} who={who && column.who === 'committees' ? { positions: [], groups: [], committees: who.committees.map((name) => name.replace(/^the /, '')) } : column.who && who} defaultValue={row[column.id]} />
            )
          )}
        </div>
      ))}
      {rows.length < most ? (
        <div>
          <Button type="button" variant="text" size="sm" icon="add" onClick={() => setBlank(blank + 1)}>
            <LocaleDrafts.AddRow />
          </Button>
        </div>
      ) : null}
    </fieldset>
  )
}

function Answer({ question, currency, who, onPick }: { question: Question; currency: string; who?: Who; onPick: (value: string | string[]) => void }) {
  const name = `answers.${question.id}`
  const { note } = question
  // One asked since the group last answered says so.
  const label = question.fresh ? (
    <>
      {question.label}{' '}
      <Badge variant="static" secondary="green">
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
      // A menu would hide what is said of each.
      if (question.options.length > 6 && !question.options.some(({ note }) => note)) {
        return <SelectField name={name} label={label} note={note} items={question.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={question.value} />
      }
      const items = question.options.map((option) => ({
        value: option.value,
        label:
          option.note || option.standard ? (
            <>
              {option.label}{' '}
              {option.standard ? (
                <Tag>
                  <LocaleDrafts.RobertsRules />
                </Tag>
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
      return (
        <ChecksField
          name={name}
          label={label}
          note={note}
          items={question.options.map((option) => ({
            value: option.value,
            label: option.note ? (
              <>
                {option.label} <span className={styles.note}>{option.note}</span>
              </>
            ) : (
              option.label
            ),
          }))}
          defaultValue={question.value}
          onPick={onPick}
        />
      )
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
          // As many as are kept of it: see `readAnswers`.
          most={question.most ?? (question.lines ? 4000 : 200)}
          lines={question.lines}
          example={question.example}
          who={question.who && who && question.some ? onlySome(who) : question.who && who}
          defaultValue={question.value}
        />
      )
    case 'time':
      return <TextField name={name} label={label} note={note} type="time" chars={9} defaultValue={question.value} />
    case 'rows':
      return <RowsField name={name} question={question} label={label} who={who} />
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
  who,
  action,
  submit = <LocaleDrafts.ItemBuild />,
  children,
}: {
  questions: readonly Question[]
  currency: string
  /** Whoever the documents have already, for a question that asks for somebody. */
  who?: Who
  action: EditorAction
  submit?: ReactNode
  /** Anything else that goes with them. */
  children?: ReactNode
}) {
  const [picked, setPicked] = useState<Record<string, string | string[]>>({})
  const asked = questions.filter((question) => isAsked(questions, question, ({ id, kind, value }) => picked[id] ?? (kind === 'choice' || kind === 'several' ? value : undefined)))
  const standard = (some: readonly Question[]) => some.some((question) => question.kind === 'choice' && question.options.some((option) => option.standard))
  const show = (question: Question) => (
    <Answer key={question.id} question={question} currency={currency} who={who} onPick={(value) => setPicked((before) => ({ ...before, [question.id]: value }))} />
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
