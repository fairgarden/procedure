'use client'

import { Fragment, useCallback, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Tag } from '@fairgarden/design/feedback/tag'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { ActionState, EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { eachOf, inAll, moneyInEnglish } from '@fairgarden/procedure/lib/handbook/amounts'
import { againstBylaws, calledBy, unheldIn, WAYS_OUT, type Unheld, type WayBack, type WayOut } from '@fairgarden/procedure/lib/handbook/coming-up'
import { answeredAs, apart, daysBefore, isAsked, isColumnAsked, partsOf, type Column, type Lacking, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { readNumber, type Fields } from '@fairgarden/procedure/lib/forms/fields'
import { takenAs, type Free, type Suggestion } from '@fairgarden/procedure/lib/free-times'
import { onlySome, type Who } from '@fairgarden/procedure/lib/handbook/who'
import { EditorForm, IntentButton, SaveButton, useAnswer } from '@fairgarden/procedure/lib/ui/EditorForm'
import { wholeTimes } from '@fairgarden/procedure/lib/ui/whole-times'
import { asLabel, ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Swatch } from '@fairgarden/procedure/lib/ui/Swatch'
import { freeFor, WhenFree, type Asked } from './WhenFree'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Blank lines after those that are filled in, to add to. */
const BLANK = 1
/** And as many as this in a list with nothing in it yet: without its JavaScript, a form has no button that adds another. */
const FIRST_BLANK = 3
/** But one, where each takes a line of fields: three of those are a page of empty boxes before anything is asked. */
const WIDE = 2

type Rows = Extract<Question, { kind: 'rows' }>

/** What is asked of something in a month without a meeting for it, or with one again. */
const whatThen = ({ says, again }: Unheld) => `${says} ${again ? 'Who has it then?' : 'What then?'}`

/** The same of a row, by what is picked in it: nothing, where there is a meeting in each of its months. */
const rowUnheld = ({ meets, away }: Pick<Rows, 'meets' | 'away'>, answered: (id: string) => string | undefined): Unheld | undefined => {
  const [called, what] = [calledBy(answered('before'), answered('committee')), answered('what')]
  if (!called || !meets || !Object.hasOwn(meets, called)) return undefined
  const its = called === 'membership' && what && away && Object.hasOwn(away, what) ? away[what] : undefined
  return unheldIn({ often: answered('often') ?? '', month: answered('month'), done: answered('done') ?? '', meets: meets[called], ...(its ? { away: its } : {}) })
}

/** What becomes of it: nothing is picked for them. Without JavaScript nothing can bring it by its name, so it is there in the same words for all of them. */
function ThenField({ name, column, unheld, answered, onPick }: { name: string; column: Column; unheld: Unheld | undefined; answered: string | undefined; onPick: (value: string) => void }) {
  const [unsaid, ...all] = column.options ?? []
  const ways = all.filter(({ value, again }) => !again || value === answered)
  const items = [unsaid, ...(unheld?.ways ?? ways)].map(({ value, label }) => ({ value, label }))
  return (
    <div className={unheld && unheld.ways.length > 0 ? styles.across : `${styles.across} ${styles.unasked}`}>
      <SelectField key={items.map(({ value }) => value).join()} name={name} label={unheld ? whatThen(unheld) : column.label} items={items} defaultValue={items.some(({ value }) => value === answered) ? answered : unsaid.value} onPick={onPick} />
    </div>
  )
}

/** What a thing in a list cannot go on without, said at the field for it. */
/** What the answer to a question is sent as. */
const nameOf = (id: string) => `answers.${id}`

/** Which fields of a list are lacking something, and what, by the lines as they were sent: a blank one in between is in none of what was read. */
const missingIn = ({ id, columns }: Rows, { lacking = [], sent }: ActionState): [field: string, why: Lacking['why']][] => {
  const lines = sent?.[id]
  const filled = Array.isArray(lines) ? lines.flatMap((line, index) => (typeof line === 'object' && String(line[columns[0].id] ?? '').trim() ? [index] : [])) : []
  return lacking.flatMap(({ question, row, column, why }) => (question === id && filled[row] !== undefined ? [[`${nameOf(id)}.${filled[row]}.${column}`, why]] : []))
}

/** A short list of things, with a blank line to add another in. */
function RowsField({ name, label, who, question }: { name: string; label: ReactNode; who?: Who; question: Rows }) {
  const { note, value, columns, most, meets, away } = question
  const [blank, setBlank] = useState(value.length > 0 || columns.length > WIDE ? BLANK : FIRST_BLANK)
  const [picked, setPicked] = useState<Readonly<Record<string, string>>>({})
  const rows = [...value, ...Array.from({ length: Math.max(0, Math.min(blank, most - value.length)) }, () => ({}) as Record<string, string>)]
  return (
    <fieldset className={styles.plain}>
      <legend>{label}</legend>
      {note ? <p className={styles.note}>{note}</p> : null}
      {rows.map((row, index) => {
        const answered = (id: string) => picked[`${name}.${index}.${id}`] ?? row[id] ?? columns.find((other) => other.id === id)?.options?.[0].value
        return (
          <div key={index} className={`${styles.columns} ${styles.entry}`}>
            {columns.map((column) => {
              const at = `${name}.${index}.${column.id}`
              const isIt = isColumnAsked(columns, column, answered)
              const pick = (value: string) => setPicked((before) => ({ ...before, [at]: value }))
              if (column.unheld) return <ThenField key={column.id} name={at} column={column} unheld={isIt ? rowUnheld(question, answered) : undefined} answered={answered(column.id)} onPick={pick} />
              // What becomes of it in a month without a meeting is asked by all of the rest.
              const isRead = meets !== undefined || columns.some(({ when }) => when?.column === column.id)
              const field = column.options ? (
                <SelectField key={column.id} name={at} label={column.label} items={column.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={row[column.id] ?? column.options[0].value} onPick={isRead ? pick : undefined} refusable />
              ) : (
                <TextField key={column.id} name={at} label={column.label} who={who && column.who === 'committees' ? { positions: [], groups: [], committees: who.committees.map((name) => name.replace(/^the /, '')) } : column.who && who} defaultValue={row[column.id]} onType={(isRead && column.who) || (away && column.id === 'what') ? pick : undefined} refusable />
              )
              if (!column.when) return field
              // There all along, so that what is in it stays while another part of it is picked. Without JavaScript nothing can bring it back, so it is in view.
              return (
                <div key={column.id} className={isIt ? undefined : styles.unasked}>
                  {field}
                </div>
              )
            })}
          </div>
        )
      })}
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

type Words = Extract<Question, { kind: 'text' }>

/** Whoever has one color: those here who most often do, to tick, and anybody else. They are all of one name, and what they come to is the answer. No color has to be anybody's, which is said once for them all. */
function WhoseField({ name, label, who, question: { tint, offers = [], note, value, most } }: { name: string; label: ReactNode; who?: Who; question: Words }) {
  const { ticked, others } = apart(offers, value)
  const box = { name, who, most }
  if (offers.length === 0) return <TextField {...box} label={label} note={note} defaultValue={value} />
  return (
    <div className={styles.whose}>
      <ChecksField name={name} label={label} over={note} items={offers.map((offer) => ({ value: offer, label: asLabel(offer) }))} defaultValue={ticked} />
      <TextField {...box} label={<LocaleDrafts.WhoseOthers color={tint ?? ''} />} defaultValue={others} />
    </div>
  )
}

type Amount = Extract<Question, { kind: 'number' }>

/** What the parts of an amount come to, beside the amount of one: as it is answered, and as it is typed. Its line is there whatever it says, so nothing under it moves. */
function ComesTo({ whole, parts, typed, currency }: { whole?: number; parts: number; typed: string | number; currency: string }) {
  const money = (value: number) => moneyInEnglish(value, currency)
  const one = typeof typed === 'number' ? typed : readNumber(typed)
  const said = () => {
    if (one === undefined || one < 0 || parts < 1) return null
    if (one > 0) {
      const all = money(inAll(parts, one))
      return whole === undefined ? <LocaleDrafts.PartsComeTo parts={parts} each={money(one)} all={all} /> : <LocaleDrafts.PartsComeToOf parts={parts} each={money(one)} all={all} whole={money(whole)} />
    }
    if (!whole) return null
    const { each, exact } = eachOf(parts, whole)
    return exact ? <LocaleDrafts.PartsDivided parts={parts} each={money(each)} whole={money(whole)} /> : <LocaleDrafts.PartsDividedAbout parts={parts} each={money(each)} whole={money(whole)} />
  }
  return (
    <span className={styles.comesTo} aria-live="polite">
      {said()}
    </span>
  )
}

/** That somebody is reminded later than was answered, or not at all, where what they are reminded of is due before that. Its line is there whatever it says, so nothing under it moves. */
function Shortened({ asked, due }: { asked: number | undefined; due: number | undefined }) {
  const days = asked === undefined || due === undefined || due < 1 ? undefined : daysBefore(asked, due)
  return (
    <span className={styles.comesTo} aria-live="polite">
      {days === undefined || days === asked ? null : days === 0 ? <LocaleDrafts.ReminderNone due={due!} /> : <LocaleDrafts.ReminderShortened due={due!} days={days} />}
    </span>
  )
}

/** Beside a month, what is not for anybody to pick: the one thing that can become of it where nobody meets then, or that the bylaws say another. */
function WithoutChoice({ note, unheld, against }: { note: ReactNode; unheld: Unheld | undefined; against: string | undefined }) {
  const [only, ...others] = unheld?.ways ?? []
  const says = unheld && others.length === 0 ? `${unheld.says}${only ? ` ${only.label}.` : ''}` : undefined
  return (
    <>
      {note}
      <span className={styles.said} aria-live="polite">
        {[against, says].filter(Boolean).join(' ') || null}
      </span>
    </>
  )
}

function Answer({ question, currency, who, answered, parts, whole, due, unheld, isRead, onPick }: { question: Question; currency: string; who?: Who; /** What it is answered now, where somebody has since the page came. */ answered?: string | string[]; /** How many parts it is one of, where it is one. */ parts?: number; /** What they are parts of, where that is known. */ whole?: number; /** In how many days it is due, what it reminds somebody of. */ due?: number; /** Of a month: that there is no meeting in it, and what can become of it. Of that question itself, the same. */ unheld?: Unheld; /** Whether what is said beside another goes by this one. */ isRead?: boolean; onPick: (value: string | string[]) => void }) {
  const name = nameOf(question.id)
  const note = wholeTimes(question.note)
  // One asked since the group last answered says so.
  const label = question.fresh ? (
    <>
      {question.label}{' '}
      <Badge variant="static" secondary="green">
        <LocaleDrafts.QuestionNew />
      </Badge>
    </>
  ) : question.kind === 'text' && question.tint ? (
    <>
      <Swatch color={question.tint} />
      {question.label}
    </>
  ) : (
    question.label
  )
  switch (question.kind) {
    case 'choice': {
      // Nothing to choose between, for a group like this one.
      if (question.options.length < 2) return null
      if (question.unheld) {
        // One way alone is nothing to pick: it is said beside the month.
        if (!unheld || unheld.ways.length < 2) return null
        const [first] = unheld.ways
        const isOffered = (value: unknown): value is WayOut | WayBack => unheld.ways.some((way) => way.value === value)
        // Whose it is once they meet again is theirs to say: until then it stays, and none of these is picked.
        return <RadioField key={unheld.ways.map(({ value }) => value).join()} name={name} label={whatThen(unheld)} items={unheld.ways} defaultValue={[answered, question.value].find(isOffered) ?? (unheld.again ? undefined : first.value)} onPick={onPick} />
      }
      // A long list of plain things, such as the months, is picked from rather than read down.
      // A menu would hide what is said of each.
      if (question.options.length > 6 && !question.options.some(({ note, tint }) => note || tint)) {
        return <SelectField name={name} label={label} note={question.comesUp?.meets || question.comesUp?.set ? <WithoutChoice note={note} unheld={unheld} against={againstBylaws({ month: typeof answered === 'string' ? answered : question.value, set: question.comesUp.set })} /> : note} items={question.options.map((option) => ({ value: option.value, label: option.label }))} defaultValue={question.value} onPick={onPick} />
      }
      const items = question.options.map((option) => ({
        value: option.value,
        note: option.note,
        label:
          option.standard ? (
            <>
              {option.label}{' '}
              <Tag>
                <LocaleDrafts.RobertsRules />
              </Tag>
            </>
          ) : option.tint ? (
            <>
              <Swatch color={option.tint} />
              {option.label}
            </>
          ) : (
            option.label
          ),
      }))
      return <RadioField name={name} label={label} note={note} items={items} defaultValue={question.value} beside={question.options.every(({ tint }) => tint)} onPick={onPick} />
    }
    case 'several':
      return (
        <ChecksField
          name={name}
          label={label}
          over={question.besides && question.besides.length > 0 ? <LocaleDrafts.WaysBesides count={question.besides.length} ways={question.besides.join('; ')} /> : undefined}
          note={note}
          items={question.options}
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
        <TextField
          name={name}
          label={label}
          note={
            question.comesTo && parts !== undefined ? (
              <>
                {note} <ComesTo whole={whole} parts={parts} typed={typeof answered === 'string' ? answered : question.value} currency={currency} />
              </>
            ) : question.remindsOf ? (
              <>
                {note} <Shortened asked={typeof answered === 'string' ? readNumber(answered) : question.value} due={due} />
              </>
            ) : (
              note
            )
          }
          numeric
          chars={question.money ? 9 : 6}
          suffix={question.money ? currency : question.unit}
          defaultValue={question.value}
          onType={question.comesTo || question.remindsOf || isRead ? onPick : undefined}
        />
      )
    case 'text':
      if (question.offers) return <WhoseField name={name} label={label} who={who} question={question} />
      return (
        <TextField
          name={name}
          label={label}
          note={
            question.unread ? (
              <>
                {note} <LocaleDrafts.QuestionUnread />
              </>
            ) : (
              note
            )
          }
          optional={question.optional}
          required={question.needed || question.unread}
          // As many as are kept of it: see `readAnswers`.
          most={question.most ?? (question.lines ? 4000 : 200)}
          lines={question.lines}
          example={question.example}
          who={question.who && who && question.some ? onlySome(who) : question.who && who}
          defaultValue={question.value}
        />
      )
    case 'time':
      return <TextField name={name} label={label} note={note} type="time" chars={12} defaultValue={question.value} onType={onPick} />
    case 'rows':
      return <RowsField name={name} question={question} label={label} who={who} />
  }
}

/** A question as somebody has just answered it, where that was not taken: without JavaScript the page they get has new fields. */
const asSent = (question: Question, sent: Fields): Question => {
  const its = sent[question.id]
  // None of several ticked is sent as nothing at all.
  if (question.kind === 'several') return { ...question, value: [its ?? []].flat().filter((value) => typeof value === 'string') }
  if (its === undefined) return question
  if (question.kind !== 'rows') return { ...answeredAs([question], { [question.id]: its as string })[0], fresh: question.fresh }
  const lines = (Array.isArray(its) ? its : []).flatMap((line) => (typeof line === 'object' ? [Object.fromEntries(question.columns.map(({ id }) => [id, typeof line[id] === 'string' ? line[id] : '']))] : []))
  return { ...question, value: lines.slice(0, lines.findLastIndex((line) => line[question.columns[0].id].trim()) + 1) }
}

interface BasicFormProps {
  questions: readonly Question[]
  currency: string
  /** Whoever the documents have already, for a question that asks for somebody. */
  who?: Who
  /** When the people who meet are free, where one of these is the day they do. */
  free?: Asked
  action: EditorAction
  submit?: ReactNode
  /** Anything else that goes with them. */
  children?: ReactNode
}

/**
 * A few questions, each answered already the way most groups would, or as this
 * one did the last time. The few that matter are in view; the rest are folded
 * away with their answers, which go along with it all the same. One that hangs
 * on another's answer comes and goes with it.
 */
export function BasicForm({ action, submit = <LocaleDrafts.ItemBuild />, children, ...asking }: BasicFormProps) {
  const { questions } = asking
  const [committee, gone] = [useText(LocaleDrafts.RowsNoCommittee), useText(LocaleDrafts.RowsNoBody)]
  const wrong = useCallback(
    (answer: ActionState) => {
      const words: Record<Lacking['why'], string> = { committee, gone }
      return Object.fromEntries(questions.flatMap((question) => (question.kind === 'rows' ? missingIn(question, answer).map(([field, why]) => [field, words[why]]) : [])))
    },
    [questions, committee, gone]
  )
  return (
    <EditorForm action={action} wrong={wrong}>
      {children}
      <Questions {...asking} />
      <SaveButton intent="build">{submit}</SaveButton>
    </EditorForm>
  )
}

function Questions({ questions: asked, currency, who, free }: Pick<BasicFormProps, 'questions' | 'currency' | 'who' | 'free'>) {
  const { sent } = useAnswer()
  // Only as the page comes: a form that is there still has what was typed in it.
  const [was] = useState(sent)
  const questions = was ? asked.map((question) => asSent(question, was)) : asked
  const [picked, setPicked] = useState<Record<string, string | string[]>>({})
  const [taken, setTaken] = useState<{ at: Suggestion; /** Which one it is of those they took. */ nth: number }>()
  const shown = questions.filter((question) => isAsked(questions, question, ({ id, kind, value }) => picked[id] ?? (kind === 'choice' || kind === 'several' ? value : undefined)))
  const standard = (some: readonly Question[]) => some.some((question) => question.kind === 'choice' && question.options.some((option) => option.standard))
  const now = (id: string) => (typeof picked[id] === 'string' ? picked[id] : undefined)
  // Of what the year is said to be on this page, once somebody types it.
  const wholeOf = ({ whole, year }: NonNullable<Amount['comesTo']>) => {
    const typed = year === undefined ? undefined : now(year)
    return typed === undefined ? whole : readNumber(typed) || undefined
  }
  // A suggestion is in the fields as if somebody had put it there, and can be changed there like anything else: from then on it is not what was suggested.
  const at = taken?.at
  const fill = (question: Question): Question => (at && question.kind === 'choice' && question.id === 'day' ? { ...question, value: at.day } : at && question.kind === 'time' && question.id === 'starts' ? { ...question, value: at.starts } : question)
  const isTaken = at !== undefined && now('day') === at.day && now('starts') === at.starts
  const take = (suggestion: Suggestion) => {
    setTaken((before) => ({ at: suggestion, nth: (before?.nth ?? 0) + 1 }))
    setPicked((before) => ({ ...before, day: suggestion.day, starts: suggestion.starts }))
  }
  const lasts = questions.find((question) => question.id === 'lasts')
  // For as long as is picked now. The page came with the counts for one length, and the rest are asked for as they are picked.
  const minutes = lasts?.kind === 'choice' ? (now('lasts') ?? lasts.value) : undefined
  const length = lasts?.kind === 'choice' ? lasts.options.find(({ value }) => value === minutes)?.label : undefined
  const [counts, setCounts] = useState<Readonly<Record<string, Promise<Free>>>>({})
  const pick = ({ id }: Question, value: string | string[]) => {
    setPicked((before) => ({ ...before, [id]: value }))
    if (free && lasts?.kind === 'choice' && id === 'lasts' && typeof value === 'string' && value !== lasts.value && !counts[value]) setCounts({ ...counts, [value]: freeFor(free, value) })
  }
  const numberNow = (id: string) => {
    const typed = now(id)
    const other = questions.find((question) => question.id === id)
    return typed === undefined ? (other?.kind === 'number' ? other.value : undefined) : readNumber(typed)
  }
  /** What is said of a month without a meeting for something, by the month that is picked now. */
  const unheldNow = (question: Question): Unheld | undefined => {
    if (question.kind !== 'choice') return undefined
    const then = questions.find((other): other is Extract<Question, { kind: 'choice' }> => other.kind === 'choice' && other.unheld !== undefined && (other.id === question.id || other.unheld.of === question.id))
    const month = then && questions.find((other) => other.id === then.unheld!.of)
    if (!then || month?.kind !== 'choice' || !month.comesUp) return undefined
    return unheldIn({ ...month.comesUp, month: now(month.id) ?? month.value, ways: WAYS_OUT.filter((way) => then.options.some(({ value }) => value === way)) })
  }
  const answer = (question: Question) => (
    <Answer
      // Afresh once a suggestion is in it.
      key={at && (question.id === 'day' || question.id === 'starts') ? `${question.id}/${taken!.nth}` : question.id}
      question={fill(question)}
      currency={currency}
      who={who}
      answered={picked[question.id]}
      parts={question.kind === 'number' && question.comesTo ? partsOf(questions, question.comesTo, now) : undefined}
      whole={question.kind === 'number' && question.comesTo ? wholeOf(question.comesTo) : undefined}
      due={question.kind === 'number' && question.remindsOf ? numberNow(question.remindsOf) : undefined}
      unheld={unheldNow(question)}
      isRead={questions.some((other) => other.kind === 'number' && (other.comesTo?.year === question.id || other.remindsOf === question.id))}
      onPick={(value) => pick(question, value)}
    />
  )
  const show = (question: Question) =>
    free && question.id === 'day' && minutes && length ? (
      <Fragment key={question.id}>
        <WhenFree {...free} free={counts[minutes] ?? free.free} minutes={Number(minutes)} length={length.charAt(0).toLowerCase() + length.slice(1)} taken={isTaken ? takenAs(at) : null} onTake={take} />
        {answer(question)}
      </Fragment>
    ) : (
      answer(question)
    )
  // What is new to them is in view, folded away or not.
  const [first, more] = [shown.filter((question) => !question.more || question.fresh), shown.filter((question) => question.more && !question.fresh)]
  // Nobody has any of these: they are to be used or not, rather than changed.
  const colors = more.length > 0 && more.every((question) => question.kind === 'text' && question.tint)
  const book = (
    <p className={styles.note}>
      <LocaleDrafts.RobertsRulesNote />
    </p>
  )
  return (
    <>
      {first.map(show)}
      {standard(first) ? book : null}
      {more.length > 0 ? (
        <Folded title={colors ? <LocaleDrafts.MoreColors count={more.length} /> : <LocaleDrafts.MoreChoices count={more.length} />}>
          <p className={styles.note}>{colors ? <LocaleDrafts.MoreColorsNote /> : <LocaleDrafts.MoreChoicesNote />}</p>
          {more.map(show)}
          {/* Said once, beside the mark that it is about. */}
          {standard(more) && !standard(first) ? book : null}
        </Folded>
      ) : null}
    </>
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
