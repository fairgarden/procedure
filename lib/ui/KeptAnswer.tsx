'use client'

import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Form } from '@fairgarden/design/forms/form'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ActionState, EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { askedOf } from '@fairgarden/procedure/lib/forms/fields'
import styles from './editor-form.module.css'
import { Answering, Refused } from './EditorForm'
import { orNotSent } from './or-unsent'
import { useScripted } from './scripted'
import { isSettled } from './Settled'

/** What a button is for, whatever it does that to: `close` of `close:draft`. */
export const verbOf = (intent = ''): string => intent.split(':')[0]

interface Kept {
  state: ActionState
  submit: (form: FormData) => void
  pending: boolean
  drawn: string
  /** The page has got further since that was answered, so that is about nothing any more. */
  isOver: boolean
  /** What says that the last of them is done, where the page came with that. */
  word?: ReactNode
  Refusal: ComponentType<{ state: ActionState; isHere: boolean }>
}

const KeptContext = createContext<Kept | undefined>(undefined)

const useKept = (): Kept => {
  const kept = useContext(KeptContext)
  if (!kept) throw new Error('A button without an action of its own is only on a page that keeps its answers: see KeepAnswer.')
  return kept
}

/**
 * Around a page whose buttons take it further, and are gone once it is
 * somewhere else: what they are answered is kept out here, and not in the form
 * the button is in. One that is refused because somebody else was faster is
 * often gone with that very answer, and would take why with it.
 *
 * `now` is where the page has got to, by any name, and `at` when it was drawn:
 * why something was refused is said on the page that comes with it, and on each
 * after that until one has got further. `drawn` is what the page was drawn of,
 * which goes with each of its forms, so that a refusal can say what has changed
 * since.
 *
 * What was done is said as well, in a word of its own for each button: whoever
 * pressed it can be looking at something else than what it changed.
 */
export function KeepAnswer({
  action,
  now,
  at,
  drawn = '',
  done = {},
  Refusal = Refused,
  children,
}: {
  action: EditorAction
  now: string
  at: number
  drawn?: string
  /** That it is done, by what each button is for. */
  done?: Readonly<Record<string, ReactNode>>
  /** Why it was not: in the words of this page. `isHere`, the form that it is about is right under it. */
  Refusal?: ComponentType<{ state: ActionState; isHere: boolean }>
  children: ReactNode
}) {
  const scripted = useScripted()
  const { add } = useToastManager()
  const say = useCallback(
    (intent?: string) => {
      const title = done[verbOf(intent)]
      if (title) add({ id: 'saved', status: 'success', title })
    },
    [add, done]
  )
  const send = useCallback(
    async (before: ActionState, form: FormData): Promise<ActionState> => {
      const answer = await orNotSent(action)(before, form).catch((error: unknown) => {
        // It is done, and they are on their way to another page.
        say(askedOf(form))
        throw error
      })
      return answer
    },
    [action, say]
  )
  const [state, submit, pending] = useActionState(scripted ? send : action, {})
  const [told, setTold] = useState<{ at?: number; now: string }>()
  // Where there was no JavaScript to say it, the page came with it.
  const [came] = useState(state.at)
  const said = useRef(state.at)
  useEffect(() => {
    if (said.current === state.at) return
    said.current = state.at
    if (!state.error) say(state.asked)
  }, [state, say])
  // One that never got to the server has no page of its own.
  const isHere = state.at !== undefined && (at >= state.at || state.error === 'not_sent' || state.error === 'outdated')
  if (isHere && told?.at !== state.at) setTold({ at: state.at, now })
  const isOver = told !== undefined && told.at === state.at && told.now !== now
  const word = state.at !== undefined && state.at === came && !state.error ? done[verbOf(state.asked)] : undefined
  return <KeptContext value={{ state, submit, pending, drawn, isOver, word, Refusal }}>{children}</KeptContext>
}

/**
 * A form whose button does something to the whole page: sent through what is
 * around that, which says what came of it. One that is further down says over
 * itself why what it `asks` was refused, for as long as it is there: see
 * `KeptRefusal` for when it is not.
 */
export function KeptForm({
  asks,
  fields = {},
  enter,
  children,
}: {
  /** What its buttons are for, by their `intent`: for one that is not where the page says what comes next. */
  asks?: readonly string[]
  /** What goes with it, and nobody types. */
  fields?: Readonly<Record<string, string | readonly string[]>>
  /** What pressing Enter in a field does: the `intent` of the button that does it. */
  enter?: string
  children: ReactNode
}) {
  const { state, submit, pending, drawn } = useKept()
  const root = useRef<HTMLDivElement>(null)
  const isAsked = asks !== undefined && state.asked !== undefined && asks.includes(state.asked)
  const isDone = isAsked && !state.error
  // It has what there is now, as React would have it: what was refused is still as it was typed.
  useEffect(() => {
    if (isDone) root.current?.querySelector('form')?.reset()
  }, [isDone, state.at])
  const sent = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter)
    startTransition(() => submit(form))
  }
  return (
    <div ref={root}>
      <Form action={submit} onSubmit={sent} busy={pending} className={styles.form}>
        {/* The first submit button is the one Enter presses: see `EditorForm`. */}
        {enter ? <button type="submit" hidden tabIndex={-1} aria-hidden name="intent" value={enter} /> : null}
        {drawn ? <input type="hidden" name="drawn" value={drawn} /> : null}
        {Object.entries(fields).flatMap(([name, value]) => [value].flat().map((one, index) => <input key={`${name} ${index}`} type="hidden" name={name} value={one} />))}
        {asks ? <KeptRefusal asks={asks} /> : null}
        <Answering value={isAsked ? state : NOTHING}>{children}</Answering>
      </Form>
    </div>
  )
}

const NOTHING: ActionState = {}

/**
 * Why what was pressed was not done, over where the button is, or was. Whoever
 * pressed one that is gone is taken here with it; anybody else is left where
 * they are. Without JavaScript the page they get starts here, and says here
 * what was done as well.
 */
export function KeptRefusal({ now = '', asks, here = [] }: { /** As it is in `KeepAnswer`: the button can go after this has come. */ now?: string; /** In a form of its own: what that asks. */ asks?: readonly string[]; /** Everywhere else: what is asked by forms that are on the page, each of which says this over itself. */ here?: readonly string[] }) {
  const { state, isOver, word, Refusal } = useKept()
  const root = useRef<HTMLDivElement>(null)
  const { asked = '' } = state
  const isMine = asks ? asks.includes(asked) : !here.includes(asked)
  const isSaid = state.error !== undefined && !isOver && isMine
  useEffect(() => {
    if (!isSaid || !root.current) return
    const { activeElement, body } = document
    // What came in the button’s place may have been first.
    if (!activeElement || activeElement === body || isSettled(activeElement)) root.current.focus()
    else root.current.scrollIntoView({ block: 'nearest' })
  }, [isSaid, state.at, now])
  if (word && !asks && !isOver) return <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={word} />
  if (!isSaid) return null
  return (
    <div ref={root} tabIndex={-1} autoFocus>
      <Refusal state={state} isHere={asks !== undefined} />
    </div>
  )
}
