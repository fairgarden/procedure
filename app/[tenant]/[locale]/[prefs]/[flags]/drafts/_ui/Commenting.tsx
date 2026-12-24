'use client'

import { createContext, useActionState, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { AnnotatedText, type TextRange, type TextRangePlace } from '@fairgarden/design/content/annotated-text'
import { CommentFields, keepUntilPosted } from '@fairgarden/design/content/comments'
import type { TextMark } from '@fairgarden/design/content/mark'
import { TextDiff, type TextDiffProps, type TextDiffRow } from '@fairgarden/design/content/text-diff'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import { Form } from '@fairgarden/design/forms/form'
import { TextToolbar, TextToolbarButton } from '@fairgarden/design/navigation/text-toolbar'
import { DockedPanel } from '@fairgarden/design/overlays/docked-panel'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { ActionState, EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { Link } from '@fairgarden/procedure/lib/link'
import { addressOf, lineId, MOST_LINES, reachesOf, reachOf, type LineNames } from '@fairgarden/procedure/lib/reaches'
import { REFUSED } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField } from '@fairgarden/procedure/lib/ui/fields'
import { LeavingContext } from '@fairgarden/procedure/lib/ui/moving'
import { Note } from '@fairgarden/procedure/lib/ui/Page'
import { useScripted } from '@fairgarden/procedure/lib/ui/scripted'
import { InViewContext } from './DraftTabs'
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
  marks,
  markLabel,
  context,
  ...diff
}: {
  rows: readonly TextDiffRow[]
  marks: readonly TextMark[]
  /** Read out before what is marked: what it is marked for. */
  markLabel: ReactNode
  /** How many of those that stay the same are left in view beside a change: all of them, without it. */
  context?: number
} & Pick<TextDiffProps, 'source' | 'rowIdPrefix' | 'asides'>) {
  return (
    <TextDiff
      {...diff}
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

/** What somebody is writing about. */
interface Writing extends TextRangePlace {
  /** What it reads, as the box has it over it. */
  words: string
  /** Chosen by selecting it, and not by the button beside a paragraph, from which it can go on through the next few. */
  selected: boolean
  /** What is begun of it is kept by: the paragraph it starts in, as it was then, whichever of its words were selected. Nobody selects quite the same ones twice. */
  keepAs: string
}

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
  names,
  said,
  children,
}: {
  /** To comment, for whoever may. */
  action?: EditorAction
  /** Where each line has a page of its own: `/drafts/ab12/changes`. */
  at: string
  /** Each part's lines, by its file: see `reachesOf`. */
  names: Readonly<Record<string, LineNames>>
  said: readonly Said[]
  children: ReactNode
}) {
  const inView = useContext(InViewContext)
  const leaving = useContext(LeavingContext)
  const tools = useText(LocaleDrafts.CommentTools)
  const [showing, setShowing] = useState<Showing | undefined>()
  // Once it has been posted, it is shown as soon as the page has it.
  const [posted, setPosted] = useState<string | undefined>()
  if (posted !== undefined && said.some(({ comment }) => comment === posted)) {
    setPosted(undefined)
    setShowing({ reading: [posted] })
  }
  // Not once there is no such line: what a draft changes can have been put back under it.
  const writing = showing && 'writing' in showing && action && names[showing.writing.source]?.[showing.writing.first] ? showing.writing : undefined
  const reading = showing && 'reading' in showing ? showing.reading : NONE
  const shown = said.filter(({ comment }) => reading.includes(comment))
  // It is about words in this part of the page, and there are none of those in another; or all it was about has been settled, or is no longer there.
  if (showing && (!inView || (!writing && shown.length === 0))) setShowing(undefined)

  const write = useCallback((place: TextRangePlace & { words: string }, selected: boolean) => setShowing({ writing: { ...place, selected, keepAs: `${at}/${place.source}/${names[place.source][place.first][1]}` } }), [at, names])
  const going = useMemo<Going>(
    () => ({
      at,
      names,
      write: action && ((path, index) => write({ source: path, first: index, last: index, words: names[path][index][0] }, false)),
      read: (path, index, comments) => setShowing({ reading: comments, from: lineId(path, index) }),
    }),
    [at, names, action, write]
  )
  // The same, for as long as it only goes on through more of the lines.
  const about = writing ? [writing.source, writing.first, writing.from, writing.selected && [writing.last, writing.to]].join(' ') : reading.join(' ')
  const line = writing ? lineId(writing.source, writing.first) : showing && 'reading' in showing ? (showing.from ?? shown[0]?.line) : undefined

  return (
    <CommentingContext value={going}>
      <AnnotatedText className={styles.all} panelArea={!leaving} held={writing} current={reading} onMarkPress={(comments) => setShowing({ reading: comments })}>
        {action ? (
          <TextToolbar
            label={tools}
            hint={<LocaleDrafts.CommentHint />}
            status={(range) => (isTooMuch(range) ? <LocaleDrafts.CommentTooMuch most={MOST_LINES} /> : <LocaleDrafts.CommentOffered />)}
            noScript={<LocaleDrafts.CommentNoScript />}
          >
            <TextToolbarButton icon="add_comment" disabled={isTooMuch} onAction={(range) => range && write(range, true)}>
              <LocaleDrafts.Comment />
            </TextToolbarButton>
          </TextToolbar>
        ) : null}
        {children}
      </AnnotatedText>
      <DockedPanel
        open={writing !== undefined || shown.length > 0}
        onOpenChange={() => setShowing(undefined)}
        title={writing ? <LocaleDrafts.CommentNew /> : <LocaleDrafts.CommentsHere count={shown.length} />}
        closeLabel={<LocaleDrafts.CommentClose />}
        about={about}
        initialFocus={writing ? 'field' : 'panel'}
        finalFocus={() => {
          const { activeElement, body } = document
          // They are somewhere else by now: at what a link in it led to.
          if (activeElement instanceof HTMLElement && activeElement !== body) return activeElement
          const beside = line === undefined ? null : document.getElementById(line)
          return beside?.querySelector<HTMLElement>(writing ? '[data-add]' : 'a') ?? null
        }}
      >
        {writing ? (
          <div className={styles.said}>
            <OnWords words={writing.words} />
            <CommentForm
              // Another place is another form; and what is begun in one is still there when they are back at it.
              key={about}
              action={action!}
              keepAs={writing.keepAs}
              path={writing.source}
              first={writing.first}
              reaches={writing.selected ? [{ value: reachOf(names[writing.source], writing.first, writing.last), name: '' }] : reachesOf(names[writing.source], writing.first)}
              chosen={writing.selected ? writing : undefined}
              // What it goes on through is marked with it.
              reached={(last) => setShowing({ writing: { ...writing, last } })}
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
  const line = words.replace(/\s+/g, ' ')
  return (
    <Note>
      <LocaleDrafts.CommentOnWords words={line.length > QUOTED ? `${line.slice(0, QUOTED).trimEnd()}…` : line} />
    </Note>
  )
}

/** Whether a press on a link is for the page to answer: in a tab of its own, it is what it leads to. */
const isPlain = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)

/** Beside a line: how many comments it has, which leads to the first of them in the history; and the way to comment on it, which is a page of its own. With JavaScript both are the panel instead. */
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
    // Nobody leaves the page by them: see `isLeaving` in `DraftTabs`.
    <span data-stays className={styles.ways}>
      {comments.length > 0 ? (
        <Button
          variant="text"
          size="sm"
          icon="comment"
          aria-label={many}
          render={<a href={`#comment-${comments[0]}`} onClick={answer(() => commenting!.read(path, index, comments))} />}
          nativeButton={false}
        >
          {comments.length}
        </Button>
      ) : null}
      {commenting?.write && name !== undefined ? (
        <Button
          iconOnly
          icon="add_comment"
          variant="text"
          size="sm"
          render={<Link href={`${commenting.at}/${addressOf(path, index)}`} prefetch={false} data-add="" onClick={answer(() => commenting.write!(path, index))} />}
          nativeButton={false}
        >
          <LocaleDrafts.CommentOn words={name} />
        </Button>
      ) : null}
    </span>
  )
}

/** Whether an answer leaves what somebody wrote with them, to be put right or posted. */
const isRefused = ({ error, begun }: ActionState) => error !== undefined || begun !== undefined

/**
 * A box to say something in and the button that posts it: an ordinary form, for
 * whoever has no JavaScript. Each has what it was answered to itself, and says
 * under the box why something was not taken.
 */
function Saying({
  id,
  action,
  keepAs,
  done,
  refused,
  wrong,
  children,
  ...box
}: {
  id?: string
  action: EditorAction
  /** In the panel, which can be closed over it: what its words are kept by until they are posted. */
  keepAs?: string
  /** With the comment it made. */
  done?: (comment: string) => void
  refused?: () => void
  /** What is in the way of it, besides what it was answered. */
  wrong?: ReactNode
  children?: ReactNode
} & Pick<ComponentProps<typeof CommentFields>, 'label' | 'submitLabel' | 'rows' | 'required'>) {
  // Whoever posts it can have closed the panel by the time it is answered, and the words are theirs again if it is refused.
  const acting = useMemo(() => (keepAs === undefined ? action : keepUntilPosted(keepAs, action, isRefused)), [keepAs, action])
  const [state, submit, pending] = useActionState(acting, {} as ActionState)
  const { at, comment, error, begun } = state
  const told = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!at || told.current === at) return
    told.current = at
    if (error) refused?.()
    else if (comment) done?.(comment)
  }, [at, comment, error, done, refused])
  const back = isRefused(state)
  return (
    // Without JavaScript, the page they get back begins at what is to be put right.
    <div tabIndex={back ? -1 : undefined} autoFocus={back}>
      <Form id={id} action={submit} busy={pending}>
        {done ? <Here /> : null}
        <CommentFields
          {...box}
          keepAs={keepAs}
          maxLength={MOST.said}
          defaultValue={begun}
          busy={pending}
          busyLabel={<LocaleDrafts.CommentPosting />}
          emptyError={<Locale.ErrorIncomplete />}
          error={wrong ?? (error ? REFUSED[error] : begun === undefined ? undefined : <LocaleDrafts.CommentAnswerFirst />)}
        >
          {children}
        </CommentFields>
      </Form>
    </div>
  )
}

/** What somebody says about some lines, and how far those go. */
export function CommentForm({
  path,
  first,
  reaches: through,
  chosen,
  reached,
  ...saying
}: {
  action: EditorAction
  keepAs?: string
  path: string
  first: number
  /** This line, and each of the next few it can go on through: see `reachesOf`. */
  reaches: readonly { value: string; name: string }[]
  /** The words of them that were selected. */
  chosen?: Pick<TextRangePlace, 'from' | 'to'>
  /** In the panel: up to which line it goes, as that is picked. */
  reached?: (last: number) => void
  /** In the panel: what comes of it once it is posted. */
  done?: (comment: string) => void
}) {
  return (
    <Saying {...saying} label={<LocaleDrafts.CommentBody />} submitLabel={<LocaleDrafts.CommentPost />}>
      <input type="hidden" name="path" value={path} />
      <input type="hidden" name="first" value={first} />
      {chosen ? (
        <>
          <input type="hidden" name="from" value={chosen.from} />
          <input type="hidden" name="to" value={chosen.to} />
        </>
      ) : null}
      {through.length > 1 ? (
        <RadioField
          name="reach"
          label={<LocaleDrafts.CommentReach />}
          items={through.map(({ value, name }, index) => ({ value, label: index === 0 ? <LocaleDrafts.CommentReachThis /> : <LocaleDrafts.CommentReachThrough words={name} /> }))}
          defaultValue={through[0].value}
          onPick={reached && ((value) => reached(Number(value.split(':')[0])))}
        />
      ) : (
        <input type="hidden" name="reach" value={through[0].value} />
      )}
    </Saying>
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
    // It is being posted, as they were asked to. Not once it has been: what is said under a box as it is answered is taken for why it was refused, and the words are left in it.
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
 */
export function Reply({ comment: on, form, action, folded = false }: { /** What it answers. */ comment: string; /** What the button that settles it sends: see `Settle`. */ form: string; action: EditorAction; folded?: boolean }) {
  const asked = useContext(OverAnswerContext)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const unfold = useCallback(() => setOpen(true), [])
  const done = useCallback((comment: string) => {
    const thread = root.current?.closest('ul')
    setOpen(false)
    // It is the last of them, and can be out of view.
    goTo(() => thread?.querySelector<HTMLElement>(`[data-reply="${CSS.escape(comment)}"]`) ?? null)
  }, [])
  const box = (
    <Saying
      id={form}
      action={action}
      keepAs={folded ? undefined : `reply-${on}`}
      done={done}
      // What it says when it is refused is in the fold, whichever button sent it.
      refused={unfold}
      label={<LocaleDrafts.CommentReplyBody />}
      submitLabel={<LocaleDrafts.CommentReplyPost />}
      rows={2}
      // The button that settles the comment sends this form too, with nothing in it. A Form goes by what is in its fields whichever button that was, `formNoValidate` or not, as of design 0.1.0-alpha.9.
      required={false}
      wrong={asked ? <LocaleDrafts.CommentAnswerFirst /> : undefined}
    />
  )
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

/** A comment and what was answered to it, in the list of what people said: what a link to it goes to. Settled, or open again, whoever did that is still at it. */
export function ThreadBox({ comment, settled, children }: { comment: string; settled: boolean; children: ReactNode }) {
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
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [settled])
  return (
    <Answering ref={root} id={`comment-${comment}`} tabIndex={-1} className={styles.said} onSubmit={() => (pressed.current = true)}>
      {children}
    </Answering>
  )
}
