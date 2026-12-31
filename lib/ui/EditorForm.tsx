'use client'

import { createContext, Fragment, startTransition, useActionState, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Form } from '@fairgarden/design/forms/form'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ActionState, EditorAction, Unread } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { Link } from '@fairgarden/procedure/lib/link'
import { CopyButton } from './CopyButton'
import { orNotSent } from './or-unsent'
import { useScripted } from './scripted'
import { SignInElsewhere } from './SignInElsewhere'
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
  vote_told: <Locale.ErrorVoteTold />,
  vote_that_day: <Locale.ErrorVoteThatDay />,
  vote_taken_back: <Locale.ErrorVoteTakenBack />,
  another_vote: <Locale.ErrorAnotherVote />,
  as_sent: <Locale.ErrorAsSent />,
  in_review: <Locale.ErrorInReview />,
  needs_not_met: <Locale.ErrorNeedsNotMet />,
  session_ended: (
    <>
      <Locale.ErrorSessionEnded /> <SignInElsewhere />
    </>
  ),
  incomplete: <Locale.ErrorIncomplete />,
  no_chapter: <Locale.ErrorNoChapter />,
  address: <Locale.ErrorAddress />,
  numbers: <Locale.ErrorNumbers />,
  too_long: <Locale.ErrorTooLong />,
  unreadable: <Locale.ErrorUnreadable />,
  unfit: <Locale.ErrorUnfit />,
  held: <Locale.ErrorHeld />,
  in_repository: <Locale.ErrorInRepository />,
  on_its_way: <Locale.ErrorOnItsWay />,
  unanswered: <Locale.ErrorUnanswered />,
  unknown_key: <Locale.ErrorUnknownKey />,
  signs_there: <Locale.ErrorSignsThere />,
  told_when: <Locale.ErrorToldWhen />,
  unknown: <Locale.ErrorUnknown />,
  not_sent: <Locale.ErrorNotSent />,
  outdated: <Locale.ErrorOutdated />,
}

const Answer = createContext<ActionState>({})

/** Around what is in a form, with what its action last answered. */
export const Answering = Answer.Provider

/** What the form's action last answered, for what is in the form: a list opens the row that was added to it. */
export const useAnswer = (): ActionState => useContext(Answer)

/** What a number that could not be read had to be. */
function Wanted({ label, min, max, whole }: Unread) {
  if (max === undefined) return <Locale.ErrorNumber label={label} min={min} />
  return whole ? <Locale.ErrorNumberWhole label={label} min={min} max={max} /> : <Locale.ErrorNumberAmount label={label} min={min} max={max} />
}

/** How much there is room for in an answer that had more. */
const Room = ({ label, most, typed }: NonNullable<ActionState['long']>[number]) => (typed ? <Locale.ErrorLongTyped label={label} most={most} /> : <Locale.ErrorLong label={label} most={most} />)

/** The notice that something was not done, which stays until somebody closes it: one, for whichever form it was last. */
const NOT_DONE = 'not-done'

/** What it takes over the form, at the least. */
const ROOM = 80

/** An answer, with what of the page was in the window as it came. */
interface Answered extends ActionState {
  /** Not the top of the form, where what is wrong with it is said. */
  isOutOfSight?: boolean
  /** How far down it what the form was sent by stood, where the form began above it: what comes in there would push that down. */
  stood?: number
}

/** The same as over the form, on one line. What has to be put right first, with the way to each, is only there. */
const Why = ({ error, numbers = [], long = [] }: ActionState) => (
  <>
    {error && REFUSED[error]}
    {numbers.map((wanted, index) => (
      <Fragment key={index}>
        {' '}
        <Wanted {...wanted} />
      </Fragment>
    ))}
    {long.map((one) => (
      <Fragment key={one.label}>
        {' '}
        <Room {...one} />
      </Fragment>
    ))}
  </>
)

/** Why something was not done, in full: over the form it is about, or where the button for it is. */
export function Refused({
  state: { error, numbers = [], long = [], fix = [] },
  isRead = false,
  title = <Locale.Failed />,
  why,
  children,
}: {
  state: ActionState
  /** Something else reads it out already. */
  isRead?: boolean
  /** What was not done, in the words of the page it is on. */
  title?: ReactNode
  /** Why, where that is known better than by `error` alone. */
  why?: ReactNode
  /** What there is to do about it, after that. */
  children?: ReactNode
}) {
  if (!error) return null
  return (
    <Alert {...(isRead ? { role: 'group' } : {})} status="danger" statusLabel={<Locale.StatusError />} title={title}>
      {why ?? REFUSED[error]}
      {numbers.length > 0 ? (
        <ul className={styles.fix}>
          {numbers.map((wanted, index) => (
            // Two rules can each have a box called the same.
            <li key={index}>
              <Wanted {...wanted} />
            </li>
          ))}
        </ul>
      ) : null}
      {long.length > 0 ? (
        <ul className={styles.fix}>
          {long.map((one) => (
            <li key={one.label}>
              <Room {...one} />
            </li>
          ))}
        </ul>
      ) : null}
      {fix.length > 0 ? (
        <ul className={styles.fix}>
          {fix.map(({ title: named, href }) => (
            <li key={href}>
              <Link href={href}>{named}</Link>
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </Alert>
  )
}

/**
 * A form an action on the server answers. Every button in it posts the whole
 * form, with what the button is for as `intent`, so adding a row never loses
 * what is typed in the others, and a form works before its JavaScript has.
 *
 * Pressing Enter in a field saves, whatever button comes first.
 *
 * Why it was refused is over the form, and a long one's button is far below
 * that: with JavaScript, which leaves somebody where they pressed it, a notice
 * says it as well wherever they could not see it. Where they can, a notice
 * would only be in the way, over the foot of the window until it is closed.
 */
export function EditorForm({
  action,
  id,
  seen,
  quiet = false,
  enter,
  wrong,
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
  /** What of an answer is said at single fields, by their names: each of those is `refusable`. It is of what was sent, so it goes once the form is sent again. */
  wrong?: (answer: ActionState) => Record<string, string>
  className?: string
  children: ReactNode
}) {
  const scripted = useScripted()
  const root = useRef<HTMLDivElement>(null)
  /** What it was sent by. */
  const pressed = useRef<Element | null>(null)
  const send = useCallback(
    async (before: Answered, form: FormData): Promise<Answered> => {
      const answer = await orNotSent(action)(before, form)
      const top = root.current?.getBoundingClientRect().top ?? 0
      return { ...answer, isOutOfSight: top < 0 || top + ROOM > window.innerHeight, stood: top < 0 ? pressed.current?.getClientRects()[0]?.top : undefined }
    },
    [action]
  )
  const [state, submit, pending] = useActionState<Answered, FormData>(scripted ? send : action, {})
  // One object for one answer: the form tells by that whether it was said before.
  const errors = useMemo(() => wrong?.(state), [wrong, state])
  const { add, close } = useToastManager()
  const told = useRef<number | undefined>(undefined)
  /** What takes the notice away again that this form's last answer has up. */
  const taken = useRef<(() => void) | undefined>(undefined)
  // What comes in over the form, above the window, moves nothing that is in it: not every browser sees to that by itself.
  // Only as an answer comes, and where what was pressed is still there to go by.
  useLayoutEffect(() => {
    const now = state.error && state.isOutOfSight ? pressed.current?.getClientRects()[0] : undefined
    if (!now || state.stood === undefined) return
    const moved = now.top - state.stood
    if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: 'instant' })
  }, [state])
  // On another page by then, where it is about nothing.
  useEffect(() => () => taken.current?.(), [])

  useEffect(() => {
    if (!state.at || told.current === state.at) return
    told.current = state.at
    if (state.error && state.isOutOfSight) {
      add({ id: NOT_DONE, status: 'danger', title: <Locale.Failed />, description: <Why {...state} /> })
      taken.current = () => close(NOT_DONE)
      return
    }
    taken.current?.()
    taken.current = undefined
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
  }, [state, quiet, add, close])

  // React empties a form once its action is over, whatever came of it. This sends
  // it without that, so that nobody types the same thing twice because of one
  // thing that was missing. Without JavaScript, `action` does as it always has.
  const sent = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const { submitter } = event.nativeEvent as SubmitEvent
    pressed.current = document.activeElement?.closest('form') === event.currentTarget ? document.activeElement : (submitter ?? event.currentTarget)
    const form = new FormData(event.currentTarget, submitter)
    startTransition(() => submit(form))
  }

  return (
    <div ref={root}>
      <Form id={id} action={submit} onSubmit={sent} busy={pending} errors={errors} className={className ?? styles.form}>
        {/* The first submit button is the one Enter presses: this one saves, or does what the form is for, and nothing else. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden name={enter ? 'intent' : undefined} value={enter} />
        {seen ? <input type="hidden" name="seen" value={seen} /> : null}
        {/* Read out by itself; or with the notice, where there is one, and not twice. */}
        <Refused state={state} isRead={state.isOutOfSight} />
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
