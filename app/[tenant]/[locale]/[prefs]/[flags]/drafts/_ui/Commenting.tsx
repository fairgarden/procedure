'use client'

import { createContext, useActionState, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { AnnotatedText, type TextRange } from '@fairgarden/design/content/annotated-text'
import { CommentFields, keepUntilPosted } from '@fairgarden/design/content/comments'
import type { TextMark } from '@fairgarden/design/content/mark'
import { TextDiff, type TextDiffProps } from '@fairgarden/design/content/text-diff'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Form } from '@fairgarden/design/forms/form'
import { TextToolbar, TextToolbarButton } from '@fairgarden/design/navigation/text-toolbar'
import { DockedPanel } from '@fairgarden/design/overlays/docked-panel'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { ActionState, EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { drawnAs, nearIn, placeOf, readChosen, type Chosen, type Kept, type Line, type Lines, type Part, type Place } from '@fairgarden/procedure/lib/line-places'
import { Link } from '@fairgarden/procedure/lib/link'
import { addressOf, keptBy, lineId, MOST_LINES, reachesOf, reachOf, type LineNames } from '@fairgarden/procedure/lib/reaches'
import { REFUSED } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField } from '@fairgarden/procedure/lib/ui/fields'
import { orNotSent } from '@fairgarden/procedure/lib/ui/or-unsent'
import { Note } from '@fairgarden/procedure/lib/ui/Page'
import { useScripted } from '@fairgarden/procedure/lib/ui/scripted'
import { wholeTimes, wholeTimesIn } from '@fairgarden/procedure/lib/ui/whole-times'
import { InViewContext } from './DraftTabs'
import { UnpostedContext } from './Unposted'
import styles from './comments.module.css'

/** Says that whoever sent the form is taken to the comment by the page itself: see `toComment` in the actions. */
export const Here = () => (useScripted() ? <input type="hidden" name="here" value="yes" /> : null)

/** Take somebody to a comment or an answer that has only just been made, once it is on the page. */
const goTo = (find: () => HTMLElement | null, frames = 120) => {
  const there = find()
  if (there) {
    there.scrollIntoView({ block: 'nearest' })
    if (!there.hasAttribute('tabindex')) there.tabIndex = -1
    there.focus({ preventScroll: true })
  } else if (frames > 0) requestAnimationFrame(() => goTo(find, frames - 1))
}

/** Take somebody back to a box they have begun to write in, down to the button that posts it: out of the fold it is in, where it is in one. */
const backTo = (box: HTMLTextAreaElement) => {
  const into = () => {
    box.focus()
    box.form?.scrollIntoView({ block: 'nearest' })
  }
  const fold = box.closest('[hidden]')
  if (!fold) return into()
  fold.dispatchEvent(new Event('beforematch'))
  // Once it is open: nothing in it can be gone to before.
  requestAnimationFrame(into)
}

/** The lines of something a draft changes, or some of them, with what there is to say of them: as they are compared everywhere, in this app's words. */
export function LinesOf({
  lines,
  whole,
  marks,
  markLabel,
  context,
  ...diff
}: {
  lines: readonly Line[]
  whole: Part['whole']
  marks: readonly TextMark[]
  /** Read out before what is marked: what it is marked for. */
  markLabel: ReactNode
  /** How many of those that stay the same are left in view beside a change: all of them, without it. */
  context?: number
} & Pick<TextDiffProps, 'source' | 'rowIdPrefix' | 'asides'>) {
  return (
    <TextDiff
      {...diff}
      rows={useMemo(() => drawnAs(lines, whole).map(wholeTimesIn), [lines, whole])}
      marks={marks}
      markLabel={markLabel}
      deletedLabel={<Locale.Deleted />}
      insertedLabel={<Locale.Inserted />}
      context={context}
      unchangedLabel={(count) => <LocaleDrafts.UnchangedShow count={count} />}
      unchangedOpenLabel={(count) => <LocaleDrafts.UnchangedHide count={count} />}
    />
  )
}

/** The lines a comment is on, as they were, among a few of those around them, with what it is on of them marked. With `folded`, no more than the nearest of those are in view, and the others are a press away, where they are. */
export function Quoted({ lines, folded = false }: { lines: Lines; folded?: boolean }) {
  const { on, whole, chosen } = lines
  const { over, before, after, under } = useMemo(() => (folded ? nearIn(lines) : { over: [], before: lines.before, after: lines.after, under: [] }), [lines, folded])
  return (
    <div className={styles.quoted}>
      {over.length > 0 ? (
        <Collapsible>
          <div className={styles.over}>
            <CollapsibleTrigger openLabel={<LocaleDrafts.CommentHideBefore count={over.length} />}>
              <LocaleDrafts.CommentShowBefore count={over.length} />
            </CollapsibleTrigger>
          </div>
          <CollapsiblePanel>
            <LinesOf lines={over} whole={whole} marks={NO_MARKS} markLabel={null} />
          </CollapsiblePanel>
        </Collapsible>
      ) : null}
      <LinesOf lines={useMemo(() => [...before, ...on, ...after], [before, on, after])} whole={whole} marks={[{ id: 'chosen', first: before.length, last: before.length + on.length - 1, ...chosen }]} markLabel={<LocaleDrafts.CommentChosen />} />
      {under.length > 0 ? (
        <Collapsible>
          {/* Over what opens it, so that they read on from the last. */}
          <CollapsiblePanel>
            <LinesOf lines={under} whole={whole} marks={NO_MARKS} markLabel={null} />
          </CollapsiblePanel>
          <div className={styles.under}>
            <CollapsibleTrigger openLabel={<LocaleDrafts.CommentHideAfter count={under.length} />}>
              <LocaleDrafts.CommentShowAfter count={under.length} />
            </CollapsibleTrigger>
          </div>
        </Collapsible>
      ) : null}
    </div>
  )
}

const NO_MARKS: readonly TextMark[] = []

/** What somebody is writing about, as it was when they chose it. */
interface Writing {
  /** Which time they chose something: the panel starts over for each. */
  time: number
  path: string
  first: number
  lines: Kept & Required<Pick<Kept, 'before' | 'after'>>
  /** What it reads, as the box has it over it. */
  words: string
  /** Chosen by selecting it, and not by the button beside a paragraph, from which it can go on through the next few. */
  selected: boolean
}

/**
 * Where that is among what the draft changes now, which somebody else can have
 * changed since: by the rule for a comment that is kept, and never by its
 * number, which can be another paragraph's by then. Nowhere, once it reads any
 * other way. What it was to go on through is let go of where only that does.
 */
const whereNow = (parts: readonly Part[], { path, first, lines, selected }: Writing): Place | undefined =>
  placeOf(parts, { path, first, lines }) ?? (selected ? undefined : placeOf(parts, { path, first, lines: { on: lines.on.slice(0, 1), before: lines.before, after: [...lines.on.slice(1), ...lines.after] } }))

/** Some lines that follow each other, and those beside them. */
const linesOf = (lines: readonly Line[], first: number, last: number): Writing['lines'] => ({ on: lines.slice(first, last + 1), before: lines.slice(0, first).slice(-1), after: lines.slice(last + 1, last + 2) })

/** What the panel is about, and the line somebody came to it from, by its place on the page. */
type Showing = { writing: Writing } | { reading: readonly string[]; from?: string }

/** A comment that is not settled, where it is among what the draft changes. */
export interface Said {
  comment: string
  /** The line it begins in, by its place on the page. */
  line: string
  /** What was said, and what can be done about it, for the panel. */
  thread: ReactNode
}

const NONE: readonly string[] = []

/** Whether more is selected than anybody can mean at once. */
const isTooMuch = (range: TextRange | null) => range !== null && range.last - range.first >= MOST_LINES

interface Going {
  at: string
  names: Readonly<Record<string, LineNames>>
  /** Not there for whoever may not. */
  write?: (path: string, index: number) => void
  read: (path: string, index: number, comments: readonly string[]) => void
}

const CommentingContext = createContext<Going | null>(null)

/**
 * Around what a draft changes: where somebody comments on it, and reads what
 * was said. Without JavaScript that is a button beside each paragraph, which
 * leads to a page of its own, and how many comments it has, which leads to the
 * first of them in the history. With it, whoever selects some words can comment
 * on those, and pressing words that somebody commented on shows what was said:
 * all of it in one panel beside the page, or at the foot of a small window.
 */
export function Commenting({
  action,
  at,
  parts,
  names,
  said,
  children,
}: {
  /** To comment, for whoever may. */
  action?: EditorAction
  /** Where each line has a page of its own: `/drafts/ab12/changes`. */
  at: string
  /** All it changes, for whoever may comment on it: what they are writing about is looked for in it each time it is drawn. */
  parts: readonly Part[]
  /** Each part's lines, by its file: see `reachesOf`. */
  names: Readonly<Record<string, LineNames>>
  said: readonly Said[]
  children: ReactNode
}) {
  const inView = useContext(InViewContext)
  const tools = useText(LocaleDrafts.CommentTools)
  const [showing, setShowing] = useState<Showing | undefined>()
  const writing = action && showing && 'writing' in showing ? showing.writing : undefined
  const place = useMemo(() => writing && whereNow(parts, writing), [parts, writing])
  const reading = showing && 'reading' in showing ? showing.reading : NONE
  const shown = said.filter(({ comment }) => reading.includes(comment))
  const [posted, setPosted] = useState<string | undefined>()
  /** One that is in the history alone, for its paragraph being changed that very moment. */
  const [elsewhere, setElsewhere] = useState<string | undefined>()
  if (posted !== undefined) {
    // Shown as soon as the page has it.
    const isThere = said.some(({ comment }) => comment === posted)
    if (isThere || !place) {
      setPosted(undefined)
      setShowing(isThere ? { reading: [posted] } : undefined)
      if (!isThere) setElsewhere(posted)
    }
  } else if (showing && (!inView || (!writing && shown.length === 0))) {
    // It is about words in this part of the page, and there are none of those in another; or nobody may comment any more; or all it was about has been settled, or is no longer there. Never because what somebody writes about was changed: that is said, and their words stay.
    setShowing(undefined)
  }

  const { add } = useToastManager()
  const toldOf = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (elsewhere === undefined || toldOf.current === elsewhere) return
    toldOf.current = elsewhere
    add({ id: POSTED, status: 'success', title: KINDS.comment.posted })
  }, [elsewhere, add])

  // Only one of them at a time: what they wrote and can post no more is there until they close it.
  const { isOpen: isUnposted } = useContext(UnpostedContext)
  const times = useRef(0)
  const write = useCallback(
    (path: string, first: number, last: number, selected?: Chosen & { words: string }) => {
      const lines = linesOf(parts.find((part) => part.path === path)?.lines ?? [], first, last)
      if (lines.on.length === 0) return
      times.current += 1
      setShowing({ writing: { time: times.current, path, first, lines: { ...lines, chosen: readChosen(lines.on, selected?.from, selected?.to) }, words: selected?.words ?? names[path][first][0], selected: selected !== undefined } })
    },
    [parts, names]
  )
  const going = useMemo<Going>(
    () => ({
      at,
      names,
      write: action && ((path, index) => write(path, index, index)),
      read: (path, index, comments) => setShowing({ reading: comments, from: lineId(path, index) }),
    }),
    [at, names, action, write]
  )
  const line = place ? lineId(place.part.path, place.first) : showing && 'reading' in showing ? (showing.from ?? shown[0]?.line) : undefined

  return (
    <CommentingContext value={going}>
      {/* The column its panel opens in is kept by the page: see `PanelColumn`. */}
      <AnnotatedText className={styles.all} panelArea={false} held={place && { source: place.part.path, first: place.first, last: place.last, ...place.chosen }} current={reading} onMarkPress={(comments) => setShowing({ reading: comments })}>
        {action ? (
          <TextToolbar
            label={tools}
            hint={<LocaleDrafts.CommentHint />}
            status={(range) => (isTooMuch(range) ? <LocaleDrafts.CommentTooMuch most={MOST_LINES} /> : <LocaleDrafts.CommentOffered />)}
            noScript={<LocaleDrafts.CommentNoScript />}
          >
            <TextToolbarButton icon="add_comment" disabled={isTooMuch} onAction={(range) => range && write(range.source, range.first, range.last, range)}>
              <LocaleDrafts.Comment />
            </TextToolbarButton>
          </TextToolbar>
        ) : null}
        {children}
      </AnnotatedText>
      <DockedPanel
        open={!isUnposted && (writing !== undefined || shown.length > 0)}
        onOpenChange={() => setShowing(undefined)}
        title={writing ? <LocaleDrafts.CommentNew /> : <LocaleDrafts.CommentsHere count={shown.length} />}
        closeLabel={<LocaleDrafts.CommentClose />}
        about={writing ? `${writing.time}` : reading.join(' ')}
        initialFocus={writing ? 'field' : 'panel'}
        finalFocus={() => {
          const { activeElement, body } = document
          // They are somewhere else by now: at what a link in it led to.
          if (activeElement instanceof HTMLElement && activeElement !== body) return activeElement
          const beside = line === undefined ? null : document.getElementById(line)
          // How many there are is gone once the last of them is settled.
          return (writing ? undefined : beside?.querySelector<HTMLElement>('[data-said]')) ?? beside?.querySelector<HTMLElement>('[data-add]') ?? null
        }}
      >
        {writing ? (
          <div className={styles.said}>
            <CommentInPanel
              key={writing.time}
              action={action!}
              // One box for all of a draft: what is begun goes with whoever writes it, from one paragraph to another.
              keepAs={keptBy(at)}
              path={writing.path}
              words={writing.words}
              about={
                place && {
                  first: place.first,
                  chosen: place.chosen,
                  reaches: writing.selected ? [{ value: reachOf(names[writing.path], place.first, place.last), name: '' }] : reachesOf(names[writing.path], place.first),
                  picked: place.last - place.first,
                }
              }
              // What it goes on through is marked with it.
              reached={(last) => place && setShowing({ writing: { ...writing, first: place.first, lines: linesOf(place.part.lines, place.first, last) } })}
              done={setPosted}
            />
          </div>
        ) : (
          <div className={styles.threads}>
            {shown.map(({ comment, thread }) => (
              <div key={comment}>{thread}</div>
            ))}
          </div>
        )}
      </DockedPanel>
    </CommentingContext>
  )
}

/** How much of what a comment is on is said again: all of it is marked where it is. */
const QUOTED = 160

/** The words that something is said of. */
export function OnWords({ words }: { words: string }) {
  const line = wholeTimes(words.replace(/\s+/g, ' '))
  return (
    <Note>
      <LocaleDrafts.CommentOnWords words={line.length > QUOTED ? `${line.slice(0, QUOTED).trimEnd()}…` : line} />
    </Note>
  )
}

/** Whether a press on a link is for the page to answer: in a tab of its own, it is what it leads to. */
const isPlain = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)

/**
 * Beside a line: the way to comment on it, which is a page of its own; and
 * under that how many comments it has, which leads to the first of them in the
 * history. With JavaScript both are the panel instead. The two are nothing but
 * themselves, for Text Diff to place in the page's margin, and nobody leaves
 * the page by them: see `isLeaving` in `DraftTabs`.
 */
export function Ways({ path, index, comments }: { path: string; index: number; comments: readonly string[] }) {
  const commenting = useContext(CommentingContext)
  const name = commenting?.names[path]?.[index]?.[0]
  const many = useText(LocaleDrafts.CommentsOnIt, { count: comments.length })
  const answer = (act: () => void) => (event: MouseEvent) => {
    if (!isPlain(event)) return
    event.preventDefault()
    act()
  }
  return (
    <>
      {commenting?.write && name !== undefined ? (
        <Button
          iconOnly
          icon="add_comment"
          variant="text"
          size="sm"
          render={<Link href={`${commenting.at}/${addressOf(path, index)}`} prefetch={false} data-stays="" data-add="" onClick={answer(() => commenting.write!(path, index))} />}
          nativeButton={false}
        >
          <LocaleDrafts.CommentOn words={name} />
        </Button>
      ) : null}
      {comments.length > 0 ? (
        <Button
          variant="text"
          size="sm"
          icon="comment"
          aria-label={many}
          render={<a href={`#comment-${comments[0]}`} data-stays="" data-said="" onClick={answer(() => commenting!.read(path, index, comments))} />}
          nativeButton={false}
        >
          {comments.length}
        </Button>
      ) : null}
    </>
  )
}

/** Whether an answer leaves what somebody wrote with them, to be put right or posted. */
const isRefused = ({ error, begun }: ActionState) => error !== undefined || begun !== undefined

/** The notice that something was posted: one, for whichever it was last. */
const POSTED = 'posted'

/** What there is to write here, by its own words. */
const KINDS = {
  comment: { label: <LocaleDrafts.CommentBody />, submitLabel: <LocaleDrafts.CommentPost />, posted: <LocaleDrafts.CommentPosted /> },
  reply: { label: <LocaleDrafts.CommentReplyBody />, submitLabel: <LocaleDrafts.CommentReplyPost />, posted: <LocaleDrafts.CommentReplyPosted /> },
}
type Kind = keyof typeof KINDS

/** Refused for good: there is nothing more to be said of the draft, or not by them. */
const isOver = ({ error }: ActionState) => error === 'finished' || error === 'on_its_way' || error === 'not_allowed'

/** Why what somebody wrote was not taken, in words. */
const whyNot = ({ error, begun }: ActionState): ReactNode =>
  error === 'changed_meanwhile' ? <LocaleDrafts.CommentChangedMeanwhile /> : error ? REFUSED[error] : begun === undefined ? undefined : <LocaleDrafts.CommentAnswerFirst />

/** What a form with something to say in it was answered, and what sends it. */
interface Sending {
  state: ActionState
  submit: (form: FormData) => void
  pending: boolean
}

/** The box again that something was written in, which can be posted no more, or not from there. */
const boxAgain = (kind: Kind, keepAs: string) =>
  function Again(why: ReactNode) {
    return <Saying kind={kind} sending={NOTHING} keepAs={keepAs} adrift wrong={why} />
  }
const NOTHING: Sending = { state: {}, submit: () => {}, pending: false }

/**
 * To send what somebody says: each box has what it was answered to itself.
 * Where the box is gone by the time there is an answer, for the panel being
 * closed, or about something else, or the page being another by then, a notice
 * says what became of it: it neither comes nor goes without a word.
 */
const useSending = ({ kind, action, keepAs, done, refused }: { kind: Kind; action: EditorAction; keepAs: string; done?: (comment: string) => void; refused?: () => void }): Sending => {
  const scripted = useScripted()
  const { add, close, toasts } = useToastManager()
  /** The notice that what was written in this box was not posted: there until they close it, or that is sent again and taken. */
  const notPosted = `not-posted-${keepAs}`
  const isUp = toasts.some(({ id }) => id === notPosted)
  const { refused: unposted } = useContext(UnpostedContext)
  const tell = useRef<(answer: ActionState) => void>(() => {})
  useEffect(() => {
    tell.current = (answer) => {
      if (answer.comment !== undefined) {
        add({ id: POSTED, status: 'success', title: KINDS[kind].posted })
        return
      }
      if (isOver(answer) && unposted(boxAgain(kind, keepAs), whyNot(answer))) return
      // No more than is true wherever its paragraph is by now.
      add({ id: notPosted, status: 'danger', title: <LocaleDrafts.CommentNotPosted />, description: answer.error === 'changed_meanwhile' ? <LocaleDrafts.CommentNotPostedChanged /> : whyNot(answer) })
    }
  }, [kind, keepAs, notPosted, add, unposted])
  /** What became of it, and nowhere to be seen yet. */
  const unseen = useRef<ActionState | undefined>(undefined)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      if (unseen.current) tell.current(unseen.current)
      unseen.current = undefined
    }
  }, [])
  const send = useCallback<EditorAction>(
    async (state, form) => {
      const sent = orNotSent(action)
      const answer = await keepUntilPosted(keepAs, sent, isRefused)(state, form)
      // It was up as this was sent, which had what it is about in it. One that was refused since is another.
      if (answer.comment !== undefined && isUp) close(notPosted)
      // Of nothing written there is nothing to say: a comment that was settled.
      if (answer.comment !== undefined || (answer.error && String(form.get('body') ?? '').trim() !== '')) {
        if (gone.current) tell.current(answer)
        else unseen.current = answer
      }
      return answer
    },
    [keepAs, action, isUp, notPosted, close]
  )
  // Without JavaScript the browser posts the form by itself, which takes the action as the server sent it.
  const [state, submit, pending] = useActionState(scripted ? send : action, {} as ActionState)
  const { at, comment, error } = state
  const told = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!at || told.current === at) return
    told.current = at
    unseen.current = undefined
    if (error) refused?.()
    else if (comment) done?.(comment)
  }, [at, comment, error, done, refused])
  return { state, submit, pending }
}

/** A box to say something in and the button that posts it: an ordinary form, for whoever has no JavaScript. Why something was not taken is said under the box. */
function Saying({
  id,
  kind,
  sending: { state, submit, pending },
  keepAs,
  here = false,
  wrong,
  adrift = false,
  children,
  ...box
}: {
  id?: string
  kind: Kind
  sending: Sending
  /** What its words are kept by, with JavaScript, for the box can be gone before they are posted. */
  keepAs: string
  /** The page it is on goes to what comes of it by itself. */
  here?: boolean
  /** What is in the way of it, besides what it was answered. */
  wrong?: ReactNode
  /** It is about nothing there is any more, and cannot be posted. */
  adrift?: boolean
  children?: ReactNode
} & Pick<ComponentProps<typeof CommentFields>, 'rows' | 'required'>) {
  const root = useRef<HTMLDivElement>(null)
  const back = isRefused(state)
  // The button they pressed is no longer there: to the box, which has why under it. Not for somebody who is somewhere else on the page.
  useEffect(() => {
    const { activeElement, body } = document
    if (adrift && (activeElement === body || root.current?.contains(activeElement))) root.current?.querySelector('textarea')?.focus()
  }, [adrift])
  // Why it was refused is read with the box, and nowhere by itself: so they are taken to that, once the form has given focus back to what they pressed in it. Not somebody who has gone on to something else.
  const { at } = state
  useEffect(() => {
    if (!at || !back) return
    const frame = requestAnimationFrame(() => {
      const box = root.current?.querySelector('textarea')
      const { activeElement } = document
      if (!box) return
      // Where a pressed button gets no focus, as in Safari, it is still on what holds the form, the panel or the page, or on nothing: that is nowhere else either.
      const around = !activeElement || activeElement.contains(box)
      if (!around && !(root.current?.contains(activeElement) || (activeElement as Partial<HTMLButtonElement>).form === box.form)) return
      box.focus({ preventScroll: true })
      // Which moves nothing, where it is in view.
      box.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [at, back])
  const { goes } = useContext(UnpostedContext)
  const again = useRef({ goes, kind, keepAs })
  useLayoutEffect(() => {
    again.current = { goes, kind, keepAs }
  })
  useLayoutEffect(() => {
    const box = root.current?.querySelector('textarea')
    return () => {
      const { goes, kind, keepAs } = again.current
      if (box?.value.trim()) goes(boxAgain(kind, keepAs))
    }
  }, [])
  const { label, submitLabel } = KINDS[kind]
  return (
    // Without JavaScript, the page they get back begins at what is to be put right: CommentFields has no way to say so of its box, as of design 0.1.0-alpha.13 (fairgarden/design#42).
    <div ref={root} tabIndex={back ? -1 : undefined} autoFocus={back} className={adrift ? styles.adrift : undefined}>
      <Form id={id} action={submit} busy={pending}>
        {here ? <Here /> : null}
        <CommentFields {...box} label={label} submitLabel={submitLabel} keepAs={keepAs} maxLength={MOST.said} defaultValue={state.begun} busy={pending} busyLabel={<LocaleDrafts.CommentPosting />} emptyError={<Locale.ErrorIncomplete />} error={wrong ?? whyNot(state)}>
          {children}
        </CommentFields>
      </Form>
    </div>
  )
}

/** Which lines a comment is on, for its form. */
interface About {
  first: number
  /** The words of them that were selected. */
  chosen?: Chosen
  /** This line, and each of the next few it can go on through: see `reachesOf`. */
  reaches: readonly { value: string; name: string }[]
}

/** The same, as the form sends it. */
function Sent({ path, about: { first, chosen, reaches } }: { path: string; about: About }) {
  return (
    <>
      <input type="hidden" name="path" value={path} />
      <input type="hidden" name="first" value={first} />
      {chosen ? (
        <>
          <input type="hidden" name="from" value={chosen.from} />
          <input type="hidden" name="to" value={chosen.to} />
        </>
      ) : null}
      {reaches.length === 1 ? <input type="hidden" name="reach" value={reaches[0].value} /> : null}
    </>
  )
}

/** What somebody says about some lines, in the panel, with which those are; or, where they can go on, how far they do, which takes no more than that would: what posts it is to be in reach on a phone. About nothing, once they are gone or read another way: that is said, and what somebody wrote is still in the box. */
function CommentInPanel({
  action,
  keepAs,
  path,
  words,
  about,
  reached,
  done,
}: {
  action: EditorAction
  keepAs: string
  path: string
  /** What the lines read, or how the first begins. */
  words: string
  about: (About & { /** How many more it goes on through. */ picked: number }) | undefined
  /** Up to which line it goes, as that is picked. */
  reached: (last: number) => void
  /** What comes of it once it is posted. */
  done: (comment: string) => void
}) {
  const sending = useSending({ kind: 'comment', action, keepAs, done })
  const reaches = about?.reaches ?? []
  const said = (index: number) => ({ words: reaches[index]?.name ?? '' })
  const labels = [useText(LocaleDrafts.CommentReachItself, said(0)), useText(LocaleDrafts.CommentReachThrough, said(1)), useText(LocaleDrafts.CommentReachThrough, said(2)), useText(LocaleDrafts.CommentReachThrough, said(3))]
  // It has been posted: nothing is in its way.
  const adrift = !about && sending.state.comment === undefined
  return (
    <>
      {about && reaches.length === 1 ? <OnWords words={words} /> : null}
      <Saying kind="comment" sending={sending} keepAs={keepAs} here adrift={adrift} wrong={adrift ? <LocaleDrafts.CommentAdrift /> : undefined}>
        {about ? <Sent path={path} about={about} /> : null}
        {about && reaches.length > 1 ? (
          <SelectField
            // Those there are now: one that is no longer offered is no longer picked.
            key={reaches.map(({ value }) => value).join(' ')}
            name="reach"
            label={<LocaleDrafts.CommentReach />}
            items={reaches.map(({ value }, index) => ({ value, label: labels[index] }))}
            defaultValue={reaches[about.picked].value}
            onPick={(value) => reached(Number(value.split(':')[0]))}
          />
        ) : null}
      </Saying>
    </>
  )
}

/**
 * The same on a page of its own, where a paragraph is shown with those around
 * it: for whoever has no JavaScript. Once it has been refused, the page can
 * have another paragraph at its address: theirs is the one that they were
 * shown, wherever that is now, or none.
 */
export function CommentOnPage({ action, keepAs, path, shown }: { action: EditorAction; keepAs: string; path: string; /** What is at the page's address, if anything still is. */ shown: (Omit<About, 'chosen'> & { lines: Lines }) | undefined }) {
  const sending = useSending({ kind: 'comment', action, keepAs })
  const { found, error } = sending.state
  const about = found === undefined ? shown : (found ?? undefined)
  return (
    <>
      {about ? <Quoted lines={about.lines} /> : null}
      <Saying kind="comment" sending={sending} keepAs={keepAs} adrift={!about} wrong={about || isOver({ error }) ? undefined : <LocaleDrafts.CommentAdriftPage />}>
        {about ? <Sent path={path} about={about} /> : null}
        {about && about.reaches.length > 1 ? (
          <RadioField
            key={about.reaches.map(({ value }) => value).join(' ')}
            name="reach"
            label={<LocaleDrafts.CommentReach />}
            items={about.reaches.map(({ value, name }, index) => ({ value, label: index === 0 ? <LocaleDrafts.CommentReachThis /> : <LocaleDrafts.CommentReachThrough words={name} /> }))}
            defaultValue={about.reaches[0].value}
          />
        ) : null}
      </Saying>
    </>
  )
}

/** Whether somebody has gone to settle a comment over an answer to it that they had begun, which is said under that. */
const OverAnswerContext = createContext(false)

/**
 * Around a comment and what can be done about it. It is not settled over an
 * answer that somebody has begun, which would go with it: they are taken back
 * to that, and told why.
 */
export function Answering({ children, ...box }: ComponentProps<'div'>) {
  const [asked, setAsked] = useState(false)
  const submitted = (event: FormEvent<HTMLElement>) => {
    const { submitter } = event.nativeEvent as SubmitEvent
    // An answer is on its way, or the same press before: this one is of what the page says before either has come of it.
    if (event.target instanceof HTMLFormElement && event.target.ariaBusy === 'true') {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    // It is being posted, as they were asked to. Not once it has been: CommentFields takes whatever is said under its box as it is answered for why it was refused, and leaves the words in it, as of design 0.1.0-alpha.13 (fairgarden/design#45).
    if (!(submitter instanceof HTMLButtonElement) || submitter.value !== 'settle') return setAsked(false)
    const answer = event.currentTarget.querySelector('textarea')
    if (!answer || answer.value.trim() === '') return
    event.preventDefault()
    event.stopPropagation()
    setAsked(true)
    backTo(answer)
  }
  const typed = ({ target }: FormEvent<HTMLElement>) => {
    if (target instanceof HTMLTextAreaElement && target.value.trim() === '') setAsked(false)
  }
  return (
    <OverAnswerContext value={asked}>
      <div {...box} onSubmitCapture={submitted} onInput={typed}>
        {children}
      </div>
    </OverAnswerContext>
  )
}

/**
 * To answer a comment, under it and what was answered already. In the history,
 * where there can be many of them, it is folded away until somebody means to,
 * and again once they have.
 *
 * There is one box for each comment, in the history or in the panel, whichever
 * is in view: what is begun in one is there in the other, and is not lost to
 * settling the comment from there.
 */
export function Reply({ comment: on, form, action, folded = false }: { /** What it answers. */ comment: string; /** What the button that settles it sends: see `Settle`. */ form: string; action: EditorAction; folded?: boolean }) {
  const inView = useContext(InViewContext)
  const isThere = !useScripted() || inView
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  // As they come to it with something begun: that is not to be out of sight.
  useLayoutEffect(() => {
    if (folded && isThere && root.current?.querySelector('textarea')?.value.trim()) setOpen(true)
  }, [folded, isThere])
  const unfold = useCallback(() => setOpen(true), [])
  const done = useCallback((comment: string) => {
    const thread = root.current?.closest('ul')
    setOpen(false)
    // It is the last of them, and can be out of view.
    goTo(() => thread?.querySelector<HTMLElement>(`[data-reply="${CSS.escape(comment)}"]`) ?? null)
  }, [])
  // What it says when it is refused is in the fold, whichever button sent it.
  const box = isThere ? <ReplyBox on={on} form={form} action={action} done={done} refused={unfold} /> : null
  if (!folded) return <div ref={root}>{box}</div>
  return (
    <Collapsible
      ref={root}
      open={open}
      onOpenChange={(now) => {
        setOpen(now)
        if (now) requestAnimationFrame(() => root.current?.querySelector('textarea')?.focus())
      }}
    >
      <CollapsibleTrigger>
        <LocaleDrafts.CommentReply />
      </CollapsibleTrigger>
      <CollapsiblePanel>{box}</CollapsiblePanel>
    </Collapsible>
  )
}

function ReplyBox({ on, form, action, done, refused }: { on: string; form: string; action: EditorAction; done: (comment: string) => void; refused: () => void }) {
  const asked = useContext(OverAnswerContext)
  const keepAs = `reply-${on}`
  return (
    <Saying
      id={form}
      kind="reply"
      sending={useSending({ kind: 'reply', action, keepAs, done, refused })}
      keepAs={keepAs}
      here
      rows={2}
      // The button that settles the comment sends this form too, with nothing in it. A Form goes by what is in its fields whichever button that was, `formNoValidate` or not, as of design 0.1.0-alpha.13 (fairgarden/design#43).
      required={false}
      wrong={asked ? <LocaleDrafts.CommentAnswerFirst /> : undefined}
    />
  )
}

/**
 * A comment and what was answered to it, in the list of what people said: what
 * a link to it goes to. Settled, it is folded away under who said so, which a
 * link to it or to an answer in it opens: see `arrive` in `DraftTabs`. Settled,
 * or open again, whoever did that is still at it.
 */
export function ThreadBox({ comment, settledBy, children }: { comment: string; /** That it is, and by whom; not there for one that is not. */ settledBy: ReactNode; children: ReactNode }) {
  const settled = settledBy !== undefined
  const root = useRef<HTMLDivElement>(null)
  const was = useRef(settled)
  const pressed = useRef(false)
  useEffect(() => {
    if (was.current === settled) return
    was.current = settled
    // Somebody else's doing, or theirs from somewhere else.
    if (!pressed.current) return
    pressed.current = false
    root.current?.focus({ preventScroll: true })
    // Folded away, it can be above where they were in it. With where it begins in view, nothing is to move, however long it is by then.
    const top = root.current?.getBoundingClientRect().top ?? 0
    if (top < 0 || top > window.innerHeight) root.current?.scrollIntoView({ block: 'nearest' })
  }, [settled])
  return (
    <Answering ref={root} id={`comment-${comment}`} tabIndex={-1} className={styles.said} onSubmit={() => (pressed.current = true)}>
      {settled ? (
        <Collapsible data-own-fold="">
          <CollapsibleTrigger>{settledBy}</CollapsibleTrigger>
          <CollapsiblePanel>
            <div className={styles.said}>
              {/* Where nothing is folded, without JavaScript and on paper, what opens it is not there to say it. */}
              <div className={styles.unfolded}>
                <Note>{settledBy}</Note>
              </div>
              {children}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      ) : (
        children
      )}
    </Answering>
  )
}
