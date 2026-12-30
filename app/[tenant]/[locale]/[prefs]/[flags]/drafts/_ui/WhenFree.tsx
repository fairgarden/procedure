'use client'

import { Suspense, use, useId } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeaderCell, TableRow } from '@fairgarden/design/data/table'
import { Skeleton, SkeletonGroup } from '@fairgarden/design/feedback/skeleton'
import { Radio } from '@fairgarden/design/forms/radio'
import { RadioGroup } from '@fairgarden/design/forms/radio-group'
import type from '@fairgarden/design/utils/type.module.css'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { DAYS, hoursFor, shadeOf, TAKEN, takenAs, type Day, type Free, type Suggestion } from '@fairgarden/procedure/lib/free-times'
import { timeInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { wholeTimes } from '@fairgarden/procedure/lib/ui/whole-times'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Stack } from '@fairgarden/procedure/lib/ui/Page'
import styles from './when-free.module.css'

/** What a page has of it before it is there. */
export interface Asked {
  free: Promise<Free>
  /** The members service, where people say when they are free. */
  members: string
  /** Where the same is, for a meeting of another length: that goes at the end of it. */
  from: string
}

/** The same for another length, once somebody picks that. */
export const freeFor = async ({ from }: Pick<Asked, 'from'>, minutes: string): Promise<Free> => {
  try {
    const response = await fetch(`${from}/${minutes}`, { cache: 'no-store' })
    if (response.ok) return (await response.json()) as Free
  } catch {
    // Said in its place, as when the members service did not answer.
  }
  return { why: 'not-asked' }
}

/** The week that starts on Monday, January 1, 2001: a day of each, for its name. */
const dateOf = (day: Day) => new Date(Date.UTC(2001, 0, 1 + DAYS.indexOf(day), 12))

const SHADES = [undefined, styles.some, styles.more, styles.many, styles.most]

/** Each hour of each day it could start at, with how many are free: the number is always there, and the darker, the more. On its way, it is the same table with nothing in it yet. */
function Week({ minutes, length, counted }: { minutes: number; length: string; counted?: Extract<Free, { slots: unknown }> }) {
  const free = new Map(counted?.slots.map((slot) => [takenAs(slot), slot.free]))
  const most = Math.max(0, ...free.values())
  const cell = (day: Day, starts: string) => {
    if (!counted) return <TableCell key={day}><Skeleton width="2ch" /></TableCell>
    const many = free.get(takenAs({ day, starts })) ?? 0
    return (
      <TableCell key={day} className={SHADES[shadeOf(many, most)]}>
        {many}
      </TableCell>
    )
  }
  return (
    <div className={styles.week}>
      <Table strategy="scroll" grid scrollCue={<LocaleDrafts.FreeScroll />} notes={<p>{counted ? <LocaleDrafts.FreeNote of={counted.of} answered={counted.answered} length={length} /> : <Skeleton width="80%" />}</p>}>
        <TableCaption>
          <LocaleDrafts.FreeCaption />
        </TableCaption>
        <TableHead>
          <TableRow>
            <TableHeaderCell>
              <LocaleDrafts.FreeStarts />
            </TableHeaderCell>
            {DAYS.map((day) => (
              <TableHeaderCell key={day}>
                <LocaleDrafts.FreeDay date={dateOf(day)} />
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {hoursFor(minutes).map((starts) => (
            <TableRow key={starts}>
              <TableHeaderCell>{wholeTimes(timeInEnglish(starts))}</TableHeaderCell>
              {DAYS.map((day) => cell(day, starts))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** The best few, each of them taken by touching it. */
function Best({ suggested, answered, taken, onTake }: { suggested: readonly Suggestion[]; answered: number; taken: string | null; onTake: (suggestion: Suggestion) => void }) {
  const id = useId()
  return (
    <Stack tight>
      <p id={id} className={type.typeFieldLabel}>
        <LocaleDrafts.FreeBest />
      </p>
      <RadioGroup name={`answers.${TAKEN}`} aria-labelledby={id} value={taken} onValueChange={(value) => onTake(suggested.find((one) => takenAs(one) === value)!)}>
        {suggested.map((one) => (
          <Radio key={takenAs(one)} value={takenAs(one)}>
            <LocaleDrafts.FreeSuggestion date={dateOf(one.day)} starts={wholeTimes(timeInEnglish(one.starts))} ends={wholeTimes(timeInEnglish(one.ends))} free={one.free} answered={answered} />
          </Radio>
        ))}
      </RadioGroup>
    </Stack>
  )
}

/** On its way: the same, with nothing in it yet. Whoever has no scripts is told that it isn't coming, in place of it. */
function Coming({ minutes, length }: { minutes: number; length: string }) {
  return (
    <>
      <noscript>
        <Note>
          <LocaleDrafts.FreeNoScript />
        </Note>
      </noscript>
      <div className={styles.coming}>
        <SkeletonGroup label={<LocaleDrafts.FreeComing />}>
          <Stack>
            <Week minutes={minutes} length={length} />
          </Stack>
        </SkeletonGroup>
      </div>
    </>
  )
}

function Counted({ free: coming, members, minutes, length, taken, onTake }: Asked & { minutes: number; length: string; taken: string | null; onTake: (suggestion: Suggestion) => void }) {
  const free = use(coming)
  const saying = (
    <TextLink href={`${members}/availability`}>
      <LocaleDrafts.FreeSay />
    </TextLink>
  )
  if ('why' in free) {
    return (
      <Note>
        {free.why === 'too-few' ? (
          <>
            <LocaleDrafts.FreeTooFew /> {saying}
          </>
        ) : free.why === 'too-alike' ? (
          <LocaleDrafts.FreeTooAlike />
        ) : (
          <LocaleDrafts.FreeNotAsked />
        )}
      </Note>
    )
  }
  return (
    <>
      {free.suggested.length > 0 ? <Best suggested={free.suggested} answered={free.answered} taken={taken} onTake={onTake} /> : null}
      <Week minutes={minutes} length={length} counted={free} />
      <Note>{saying}</Note>
    </>
  )
}

/**
 * When the people who meet are free, over the question of which day they do:
 * the best times, to take with one touch, and the whole week. The page is
 * there without it. It is folded away under the same line whatever comes of
 * it, so that nothing on the page moves once it is there.
 */
export function WhenFree(props: Asked & { minutes: number; /** The same in words: “an hour”. */ length: string; /** The one that was taken, while the answers are still those. */ taken: string | null; onTake: (suggestion: Suggestion) => void }) {
  const { minutes, length } = props
  return (
    <Folded title={<LocaleDrafts.FreeTitle />}>
      <Suspense fallback={<Coming minutes={minutes} length={length} />}>
        <Counted {...props} />
      </Suspense>
    </Folded>
  )
}
