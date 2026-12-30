'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, SaveButton, useAnswer } from '@fairgarden/procedure/lib/ui/EditorForm'
import { TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Settled } from '@fairgarden/procedure/lib/ui/Settled'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import formStyles from '@fairgarden/procedure/lib/ui/editor-form.module.css'

/** A box for one text, by what it is known by. */
export interface TextBox {
  at: string
  label: ReactNode
  note: ReactNode
  /** What is in it to start with. */
  text: string
  needed: boolean
  lines: number
  most: number
}

interface Parts {
  boxes: readonly TextBox[]
  /** What there is to do: to have it done; nothing, since it is; or nothing at all. */
  stands: 'open' | 'done' | 'nothing'
  /** Over the boxes, and what saves them. */
  about: ReactNode
  submit: ReactNode
  /** The same two for somebody whose texts were not saved, since another had it done first. */
  meanwhile: ReactNode
  submitTexts: ReactNode
  /** In place of the boxes, once it is done. */
  done: ReactNode
  /** And where there is nothing to do. */
  nothing: ReactNode
}

const POSTED = 'says:'

/** One box, with what it held as the page came: the action tells by that what somebody typed from what they left alone. */
function Box({ box: { at, label, note, text, needed, lines, most }, typed }: { box: TextBox; typed: string | undefined }) {
  // What it starts with, and not again: from then on, what is in a box stays there by itself.
  const [start] = useState(typed ?? text)
  return (
    <>
      <input type="hidden" name={`was:${at}`} value={text} />
      <TextField name={`${POSTED}${at}`} label={label} note={note} defaultValue={start} required={needed} optional={!needed} lines={lines} most={most} />
    </>
  )
}

function Texts({ boxes, stands, about, submit, meanwhile, submitTexts, done, nothing }: Parts) {
  const { error, typed: refused } = useAnswer()
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>(refused ?? {})
  // It is done only for whoever had it done, or came to it so: never for somebody whose texts were not taken.
  const isDone = stands === 'done' && !error
  const shown = isDone || stands === 'nothing' ? [] : boxes
  const left = error ? Object.entries(typed).filter(([at, words]) => words.trim() !== '' && !shown.some((box) => box.at === at)) : []
  const note = ({ target }: FormEvent<HTMLDivElement>) => {
    if (!(target instanceof HTMLTextAreaElement) || !target.name.startsWith(POSTED)) return
    const { value } = target
    const at = target.name.slice(POSTED.length)
    // Put back as it was, it is one they left alone.
    const asItWas = boxes.some((box) => box.at === at && box.text === value)
    setTyped(({ [at]: _before, ...others }) => (asItWas ? others : { ...others, [at]: value }))
  }
  return (
    // While the button they press is still there, whoever pressed it is where they were.
    <Settled now={isDone ? 'done' : stands === 'nothing' ? 'nothing' : 'to-do'}>
      {left.length > 0 ? (
        <div>
          <LocaleDrafts.DueSoFarLeft />
          <ul className={formStyles.fix}>
            {left.map(([at, words]) => (
              <li key={at}>
                <LocaleDrafts.DueSoFarLeftOne words={words} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {isDone ? (
        done
      ) : stands === 'nothing' ? (
        nothing
      ) : (
        <div className={styles.part} onInput={note}>
          {stands === 'done' ? meanwhile : about}
          {shown.map((box) => (
            // Anew where somebody else has changed that text: with what was typed here, or else with theirs.
            <Box key={`${box.at} ${box.text}`} box={box} typed={typed[box.at]} />
          ))}
          <SaveButton>{stands === 'done' ? submitTexts : submit}</SaveButton>
        </div>
      )}
    </Settled>
  )
}

/**
 * Several texts of one thing, which are saved together with something that is
 * done to it, and then that it is done, in one place. It is one form all
 * along, so that somebody who was not the first to save is told so, and has
 * what they typed: with JavaScript, and without.
 */
export function TextsForm({ action, seen, ...parts }: Parts & { action: EditorAction; seen: string }) {
  return (
    <EditorForm action={action} seen={seen} quiet>
      <Texts {...parts} />
    </EditorForm>
  )
}
