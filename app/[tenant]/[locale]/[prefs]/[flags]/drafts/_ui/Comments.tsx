import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Comment, CommentThread } from '@fairgarden/design/content/comments'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Thread } from '@fairgarden/procedure/lib/comments'
import { AROUND, chosenWords, drawnAs, namesOfLines, type Lines, type Part, type Place } from '@fairgarden/procedure/lib/lines'
import { lineId, linesId } from '@fairgarden/procedure/lib/reaches'
import { Changed, changedTitle } from '@fairgarden/procedure/lib/ui/Changes'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Answering, Commenting, Here, LinesOf, OnWords, Reply, ThreadBox, Ways } from './Commenting'
import styles from './comments.module.css'

/** What a comment is drawn by: how people and moments are said, and what whoever is looking can do. */
export interface Saying {
  nameOf: (sub: string) => string
  when: (time: Date) => ReactNode
  /** To answer one, where they may. */
  answer?: (comment: string) => EditorAction
  /** To settle one, or open it again, where they may. */
  settle: (thread: Thread) => EditorAction | undefined
}

/**
 * To settle a comment, or to open it again. For somebody who can answer it as
 * well, it sends the form for that, which is not lost for it then: see
 * `answerComment`.
 */
function Settle({ settled, action, answer }: { settled: boolean; action: EditorAction; /** That form, by its id. */ answer?: string }) {
  if (answer !== undefined) {
    return (
      <Button type="submit" form={answer} name="intent" value="settle" variant="text" size="sm" icon="check">
        <LocaleDrafts.CommentSettle />
      </Button>
    )
  }
  return (
    <OneButton action={action} intent={settled ? 'open-again' : 'settle'} small quiet icon={settled ? 'undo' : 'check'} beside={<Here />}>
      {settled ? <LocaleDrafts.CommentOpenAgain /> : <LocaleDrafts.CommentSettle />}
    </OneButton>
  )
}

/**
 * A comment and what was answered to it, the oldest first, with what can be
 * done about it. In the list of what people said each answer has a place for a
 * link to go to: there it is on the page once.
 */
function Discussion({ thread: { on, replies }, saying, time, place }: { thread: Thread; saying: Saying; /** When it was made, unless that is over it already. */ time?: ReactNode; place: 'history' | 'panel' }) {
  const settled = on.settledAt !== null
  const settle = saying.settle({ on, replies })
  const answer = settled ? undefined : saying.answer?.(on.id)
  const form = `answer-in-${place}-${on.id}`
  return (
    <CommentThread>
      <Comment
        author={saying.nameOf(on.person)}
        time={time}
        actions={settle ? <Settle settled={settled} action={settle} answer={answer && form} /> : undefined}
        replies={replies.map(({ id, person, body, createdAt }) => (
          <Comment key={id} id={place === 'history' ? `comment-${id}` : undefined} data-reply={id} author={saying.nameOf(person)} time={saying.when(createdAt)}>
            <Prose>{body}</Prose>
          </Comment>
        ))}
        form={answer ? <Reply comment={on.id} form={form} action={answer} folded={place === 'history'} /> : undefined}
      >
        <Prose>{on.body}</Prose>
      </Comment>
    </CommentThread>
  )
}

/** Everything a draft changes, a part after another, each line with the way to comment on it, and to what was said of it. */
export function WhatChanges({ at, action, parts, threads, places, saying }: { at: string; action: EditorAction | undefined; parts: readonly Part[]; threads: readonly Thread[]; places: ReadonlyMap<string, Place>; saying: Saying }) {
  const placed = threads.flatMap((thread) => {
    const place = places.get(thread.on.id)
    return place ? [{ id: thread.on.id, thread, ...place }] : []
  })
  // One that is settled is in the list of what people said, and nowhere else.
  const waiting = placed.filter(({ thread }) => !thread.on.settledAt)
  return (
    <Commenting
      action={action}
      at={at}
      names={action ? Object.fromEntries(parts.map((part) => [part.path, namesOfLines(part)])) : {}}
      said={waiting.map(({ id, thread, part, first }) => ({
        comment: id,
        line: lineId(part.path, first),
        thread: (
          <Answering className={styles.said}>
            <Discussion thread={thread} saying={saying} time={saying.when(thread.on.createdAt)} place="panel" />
            <p className={styles.way}>
              <TextLink href={`#comment-${id}`}>
                <LocaleDrafts.CommentSeeHistory />
              </TextLink>
            </p>
          </Answering>
        ),
      }))}
    >
      {parts.map((part) => {
        const { path, change, whole, lines } = part
        const here = waiting.filter((one) => one.part === part)
        const marks = here.map(({ id, first, last, chosen, sides }) => ({ id, first, last, ...chosen, side: sides?.map((side) => (side === 'in' ? ('after' as const) : ('before' as const))), details: `comment-${id}` }))
        // Text Diff leaves in view what is marked, and only that: a mark of none of its words is not drawn, and keeps the line of one that is settled from folding away under whoever settles it.
        const settled = placed.flatMap(({ id, thread, part: its, first, last }) => (its === part && thread.on.settledAt ? Array.from({ length: last - first + 1 }, (_, index) => ({ id, first: first + index, last: first + index, from: 0, to: 0 })) : []))
        return (
          <Changed key={path} title={part.title ?? changedTitle(path, [])} change={change}>
            <LinesOf
              source={path}
              rows={drawnAs(lines, whole)}
              rowIdPrefix={linesId(path)}
              marks={[...marks, ...settled]}
              markLabel={<LocaleDrafts.CommentMarked />}
              // Of what is wholly new, or gone, nothing stays the same.
              context={whole ? undefined : AROUND}
              asides={
                action || here.length > 0
                  ? lines.map((_, index) => <Ways key={index} path={path} index={index} comments={here.flatMap(({ id, first, last }) => (first <= index && index <= last ? [id] : []))} />)
                  : undefined
              }
            />
          </Changed>
        )
      })}
    </Commenting>
  )
}

/** The lines a comment is on, as they were, among a few of those around them, with what it is on of them marked. */
export function Quoted({ lines: { before, on, after, whole, chosen } }: { lines: Lines }) {
  return (
    <div className={styles.quoted}>
      <LinesOf rows={drawnAs([...before, ...on, ...after], whole)} marks={[{ id: 'chosen', first: before.length, last: before.length + on.length - 1, ...chosen }]} markLabel={<LocaleDrafts.CommentChosen />} />
    </div>
  )
}

/**
 * What is under a comment in the list of everything that was said: the lines
 * it is on, as they were, and the way to those, while they still read as they
 * did; its words, and what was answered; and what can be done about it.
 */
export function InHistory({ thread, place, saying, shows }: { thread: Thread; place: Place | undefined; saying: Saying; /** Whether it is known what the draft changes: of one that was adopted with others in one update of the site, it is not. */ shows: boolean }) {
  const { on } = thread
  const words = chosenWords(on.lines)
  return (
    <ThreadBox comment={on.id} settled={on.settledAt !== null}>
      {/* Said, and not only marked among those lines: not everybody sees that. */}
      {words ? <OnWords words={words} /> : null}
      <Quoted lines={on.lines} />
      {place ? (
        <p className={styles.way}>
          <TextLink href={`#${lineId(place.part.path, place.first)}`}>
            <LocaleDrafts.CommentSeeThere />
          </TextLink>
        </p>
      ) : shows ? (
        <Note>
          <LocaleDrafts.CommentChangedSince count={on.lines.on.length} />
        </Note>
      ) : null}
      <Discussion thread={thread} saying={saying} place="history" />
      {on.settledBy ? (
        <Note>
          <LocaleDrafts.CommentSettledBy name={saying.nameOf(on.settledBy)} />
        </Note>
      ) : null}
    </ThreadBox>
  )
}
