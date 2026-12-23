'use client'

import { useState, type ReactNode } from 'react'
import { Accordion, AccordionItem } from '@fairgarden/design/disclosure/accordion'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './folds.module.css'

/**
 * What most people never need, each part under a line that says what it is.
 * Nothing here is hidden for good: the browser's own search finds it, and it
 * prints.
 */
export function Folds({
  open = [],
  held,
  rows,
  children,
}: {
  /** The ones that start out open, by their `value`. */
  open?: readonly string[]
  /** The ones that are open, where what draws them keeps that itself: a row that is added opens, and the others stay as they were. */
  held?: { open: readonly string[]; onChange: (open: string[]) => void }
  /** The list of a form they are the rows of, by its name there: a row that is added is gone on in. See `EditorForm`. */
  rows?: string
  children: ReactNode
}) {
  return (
    <Accordion {...(held ? { value: [...held.open], onValueChange: (value: string[]) => held.onChange(value) } : { defaultValue: [...open] })} data-rows={rows}>
      {children}
    </Accordion>
  )
}

export function Fold({
  value,
  title,
  note,
  level = 2,
  children,
}: {
  /** What it is known by among the others, and as the row of a form: see `Folds`. */
  value: string
  title: ReactNode
  /** What is in it, for somebody deciding whether to look. */
  note?: ReactNode
  /** Its heading's, where it is under one of the page's. */
  level?: 2 | 3 | 4
  children: ReactNode
}) {
  return (
    <AccordionItem
      value={value}
      data-row={value}
      headingLevel={level}
      panelProps={{ className: styles.panel }}
      title={
        <span className={styles.title}>
          {title}
          {note ? <span className={`${type.typeSmall} ${styles.note}`}>{note}</span> : null}
        </span>
      }
    >
      <div className={styles.inside}>{children}</div>
    </AccordionItem>
  )
}

/** The same for one thing in the middle of a page. */
export function Folded({ title, open = false, children }: { title: ReactNode; /** Whether it starts out open: as it was first shown, whatever is saved in it after. */ open?: boolean; children: ReactNode }) {
  const [first] = useState(open)
  return (
    <Collapsible defaultOpen={first}>
      <CollapsibleTrigger>{title}</CollapsibleTrigger>
      <CollapsiblePanel className={styles.panel}>
        <div className={styles.inside}>{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  )
}
