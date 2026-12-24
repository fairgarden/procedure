'use client'

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Form } from '@fairgarden/design/forms/form'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ActionState, EditorAction, Unread } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { Link } from '@fairgarden/procedure/lib/link'
import { CopyButton } from './CopyButton'
import styles from './editor-form.module.css'

/** Why something was not done, in words. */
export const REFUSED: Record<NonNullable<ActionState['error']>, ReactNode> = {
  not_found: <Locale.ErrorNotFound />,
  not_allowed: <Locale.ErrorNotAllowed />,
  finished: <Locale.ErrorFinished />,
  changed_meanwhile: <Locale.ErrorChangedMeanwhile />,
  nothing_changed: <Locale.ErrorNothingChanged />,
  unsaved: <Locale.ErrorUnsaved />,
  checks_failed: <Locale.ErrorChecksFailed />,
  conflicts: <Locale.ErrorConflicts />,
  not_in_review: <Locale.ErrorNotInReview />,
  in_review: <Locale.ErrorInReview />,
  needs_not_met: <Locale.ErrorNeedsNotMet />,
  session_ended: <Locale.ErrorSessionEnded />,
  incomplete: <Locale.ErrorIncomplete />,
  address: <Locale.ErrorAddress />,
  numbers: <Locale.ErrorNumbers />,
  unreadable: <Locale.ErrorUnreadable />,
  unfit: <Locale.ErrorUnfit />,
  held: <Locale.ErrorHeld />,
  in_repository: <Locale.ErrorInRepository />,
  on_its_way: <Locale.ErrorOnItsWay />,
  unanswered: <Locale.ErrorUnanswered />,
  unknown_key: <Locale.ErrorUnknownKey />,
  signs_there: <Locale.ErrorSignsThere />,
  unknown: <Locale.ErrorUnknown />,
}

const Answer = createContext<ActionState>({})

/** What the form's action last answered, for what is in the form: a list opens the row that was added to it. */
export const useAnswer = (): ActionState => useContext(Answer)

/** What a number that could not be read had to be. */
function Wanted({ label, min, max, whole }: Unread) {
  if (max === undefined) return <Locale.ErrorNumber label={label} min={min} />
  return whole ? <Locale.ErrorNumberWhole label={label} min={min} max={max} /> : <Locale.ErrorNumberAmount label={label} min={min} max={max} />
}

/**
 * A form an action on the server answers. Every button in it posts the whole
 * form, with what the button is for as `intent`, so adding a row never loses
 * what is typed in the others, and a form works before its JavaScript has.
 *
 * Pressing Enter in a field saves, whatever button comes first.
 */
export function EditorForm({
  action,
  id,
  seen,
  quiet = false,
  enter,
  className,
  children,
}: {
  action: EditorAction
  /** For a button that is somewhere else on the page to send it, by `form`. */
  id?: string
  /** How what it changes was when the page was drawn: see `editDraft`. */
  seen?: string
  /** Says nothing when it is done: what it did shows. */
  quiet?: boolean
  /** What pressing Enter in a field does, where a form is for one thing other than to save: the `intent` of the button that does it. */
  enter?: string
  className?: string
  children: ReactNode
}) {
  const [state, submit, pending] = useActionState(action, {} as ActionState)
  const { add } = useToastManager()
  const root = useRef<HTMLDivElement>(null)
  const told = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!state.at || told.current === state.at) return
    told.current = state.at
    if (state.error) return
    // Back to what it has now, as React would have done with it.
    root.current?.querySelector('form')?.reset()
    // On to the row that was added, where there is something to type: the one it says, or the last of its list.
    const list = state.added ? root.current?.querySelector(`[data-rows="${CSS.escape(state.added)}"]`) : undefined
    const row = state.row ? list?.querySelector(`[data-row="${CSS.escape(state.row)}"]`) : list?.lastElementChild
    const field = row?.querySelector<HTMLElement>('input:not([type=hidden]), textarea, button[role=combobox]')
    field?.focus()
    // Being there says that it was done. Where there is nowhere to be, or it is folded away, words say so.
    if (document.activeElement !== field && !quiet) add({ id: 'saved', status: 'success', title: <Locale.Saved /> })
  }, [state, quiet, add])

  // React empties a form once its action is over, whatever came of it. This sends
  // it without that, so that nobody types the same thing twice because of one
  // thing that was missing. Without JavaScript, `action` does as it always has.
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const { submitter } = event.nativeEvent as SubmitEvent
    const form = new FormData(event.currentTarget, submitter)
    startTransition(() => submit(form))
  }

  return (
    <div ref={root}>
      <Form id={id} action={submit} onSubmit={send} busy={pending} className={className ?? styles.form}>
        {/* The first submit button is the one Enter presses: this one saves, or does what the form is for, and nothing else. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden name={enter ? 'intent' : undefined} value={enter} />
        {seen ? <input type="hidden" name="seen" value={seen} /> : null}
        {state.error ? (
          <Alert status="danger" statusLabel={<Locale.StatusError />} title={<Locale.Failed />}>
            {REFUSED[state.error]}
            {state.numbers && state.numbers.length > 0 ? (
              <ul className={styles.fix}>
                {state.numbers.map((wanted, index) => (
                  // Two rules can each have a box called the same.
                  <li key={index}>
                    <Wanted {...wanted} />
                  </li>
                ))}
              </ul>
            ) : null}
            {state.fix && state.fix.length > 0 ? (
              <ul className={styles.fix}>
                {state.fix.map(({ title, href }) => (
                  <li key={href}>
                    <Link href={href}>{title}</Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </Alert>
        ) : null}
        {state.tell ? (
          <div className={styles.save}>
            <CopyButton text={state.tell} copied={<Locale.AgentTellCopied />} solid>
              <Locale.AgentTell />
            </CopyButton>
          </div>
        ) : null}
        <Answer.Provider value={state}>{children}</Answer.Provider>
      </Form>
    </div>
  )
}

/** A button that does one thing to a form, and keeps the rest of it as typed. */
export function IntentButton({ intent, children, ...props }: { intent: string; children: ReactNode } & Pick<ComponentProps<typeof Button>, 'variant' | 'destructive' | 'disabled' | 'size' | 'icon' | 'iconPosition'>) {
  return (
    <Button type="submit" name="intent" value={intent} size="sm" {...props}>
      {children}
    </Button>
  )
}

/** Up, down and away, for one row of a list: each with its sign, so that three words in a row do not read as a sentence. */
export function RowControls({ path, index, count, removable = true }: { path: string; index: number; count: number; /** Whether it can be taken away here, and not only moved. */ removable?: boolean }) {
  // The only one there is, where it cannot be taken away either: nothing to press, and no gap for it.
  if (count <= 1 && !removable) return null
  return (
    <div className={styles.controls}>
      {count > 1 ? (
        <>
          <IntentButton intent={`up:${path}.${index}`} variant="text" icon="arrow_upward" disabled={index === 0}>
            <Locale.MoveUp />
          </IntentButton>
          <IntentButton intent={`down:${path}.${index}`} variant="text" icon="arrow_downward" disabled={index === count - 1}>
            <Locale.MoveDown />
          </IntentButton>
        </>
      ) : null}
      {removable ? (
        <IntentButton intent={`remove:${path}.${index}`} variant="text" icon="close" destructive>
          <Locale.Remove />
        </IntentButton>
      ) : null}
    </div>
  )
}

/** The button that saves, at the foot of a form. */
export function SaveButton({ children, intent, icon, plain = false }: { children: ReactNode; intent?: string; /** Not the one thing its page is for: another on it is. */ plain?: boolean } & Pick<ComponentProps<typeof Button>, 'icon'>) {
  return (
    <div className={styles.save}>
      <Button type="submit" variant={plain ? undefined : 'solid'} icon={icon} name={intent ? 'intent' : undefined} value={intent}>
        {children}
      </Button>
    </div>
  )
}
