'use client'

import type { ReactNode } from 'react'
import { Accordion, AccordionItem } from '@fairgarden/design/disclosure/accordion'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './folds.module.css'

/**
 * What most people never need, each part under a line that says what it is.
 * Nothing here is hidden for good: the browser's own search finds it, and it
 * prints.
 */
export function Folds({ open = [], children }: { /** The ones that start out open, by their `value`. */ open?: readonly string[]; children: ReactNode }) {
  return <Accordion defaultValue={[...open]}>{children}</Accordion>
}

export function Fold({ value, title, note, children }: { value: string; title: ReactNode; /** What is in it, for somebody deciding whether to look. */ note?: ReactNode; children: ReactNode }) {
  return (
    <AccordionItem
      value={value}
      headingLevel={2}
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
export function Folded({ title, open = false, children }: { title: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <Collapsible defaultOpen={open}>
      <CollapsibleTrigger>{title}</CollapsibleTrigger>
      <CollapsiblePanel>
        <div className={styles.inside}>{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  )
}
