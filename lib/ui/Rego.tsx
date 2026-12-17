'use client'

import type { ReactNode } from 'react'
import { ScrollArea } from '@fairgarden/design/data/scroll-area'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './rego.module.css'

/** Rego as it is run, folded away: for whoever audits it. A long line is scrolled to, with the keyboard too, rather than broken. */
export function Rego({ open, close, label, children }: { open: ReactNode; close: ReactNode; label: string; children: string }) {
  return (
    <Collapsible>
      <CollapsibleTrigger openLabel={close}>{open}</CollapsibleTrigger>
      <CollapsiblePanel>
        <ScrollArea kind="wide" label={label} className={styles.code}>
          <pre className={type.typeData} dir="ltr">
            {children}
          </pre>
        </ScrollArea>
      </CollapsiblePanel>
    </Collapsible>
  )
}
