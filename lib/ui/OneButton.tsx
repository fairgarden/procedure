'use client'

import type { ReactNode } from 'react'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from './EditorForm'
import styles from './editor.module.css'

/**
 * A form that is one button. What goes `beside` it is in the form's own row: a
 * form is as wide as it is given, and what it says when it is refused goes
 * over all of them, so it is never itself one of several in a row.
 */
export function OneButton({
  action,
  intent,
  solid = false,
  destructive = false,
  beside,
  small = false,
  children,
}: {
  action: EditorAction
  intent: string
  solid?: boolean
  destructive?: boolean
  /** Other buttons, after it: as big as it is. */
  beside?: ReactNode
  /** In a list, where it is one of many. */
  small?: boolean
  children: ReactNode
}) {
  return (
    <EditorForm action={action} quiet>
      <div className={styles.buttons}>
        <IntentButton intent={intent} variant={solid ? 'solid' : undefined} destructive={destructive} size={beside && !small ? 'md' : 'sm'}>
          {children}
        </IntentButton>
        {beside}
      </div>
    </EditorForm>
  )
}
