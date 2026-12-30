'use client'

import { useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { AlertDialog, AlertDialogActions, AlertDialogBody, AlertDialogCancel, AlertDialogDescription, AlertDialogPopup, AlertDialogTitle } from '@fairgarden/design/overlays/alert-dialog'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { EditorForm, IntentButton } from './EditorForm'
import { KeptForm } from './KeptAnswer'
import styles from './editor.module.css'

/** What somebody is asked before a button does something that cannot be taken back, or that everybody is held to. */
export interface Confirm {
  /** The question: "Give up this draft?" */
  title: ReactNode
  /** What it does, in a sentence. */
  about: ReactNode
  /** The button that does it: what the button under it says, or more. */
  yes: ReactNode
  /** The button that does not: what is kept, "Keep the Draft". */
  no: ReactNode
}

/**
 * A button that asks first. Until its JavaScript has loaded it is the button
 * itself, and does what it says at once; from then on pressing it opens the
 * question, and the answer presses it.
 */
function AskFirst({ intent, confirm, variant, destructive, size, icon, children }: { intent: string; confirm: Confirm; children: ReactNode } & Pick<ComponentProps<typeof Button>, 'variant' | 'destructive' | 'size' | 'icon'>) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={button}
        type="submit"
        name="intent"
        value={intent}
        variant={variant}
        destructive={destructive}
        size={size}
        icon={icon}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.preventDefault()
          setOpen(true)
        }}
      >
        {children}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen} morph={false}>
        <AlertDialogPopup status={destructive ? 'danger' : 'warning'} statusLabel={<Locale.StatusWarning />}>
          <AlertDialogBody>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm.about}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogActions>
            <Button
              variant="solid"
              destructive={destructive}
              onClick={() => {
                setOpen(false)
                // As if it had been pressed: the form it is in sends what this button is for.
                button.current?.form?.requestSubmit(button.current)
              }}
            >
              {confirm.yes}
            </Button>
            <AlertDialogCancel>{confirm.no}</AlertDialogCancel>
          </AlertDialogActions>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  )
}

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
  quiet = false,
  beside,
  small = false,
  icon,
  confirm,
  apart = false,
  fields,
  children,
}: {
  /** Left out on a page that keeps what its buttons are answered, for one that can be gone by then: see `KeepAnswer`. */
  action?: EditorAction
  /** Of one like that: it is not where the page says what comes next, so why it was refused is said over it. */
  apart?: boolean
  /** Of one like that: what goes with it. */
  fields?: ComponentProps<typeof KeptForm>['fields']
  intent: string
  solid?: boolean
  destructive?: boolean
  /** One of several ways out, and not the one most take: words alone, with no outline. */
  quiet?: boolean
  /** Other buttons, after it: as big as it is. */
  beside?: ReactNode
  /** In a list, where it is one of many. */
  small?: boolean
  icon?: ComponentProps<typeof Button>['icon']
  /** Asked before it does it. */
  confirm?: Confirm
  children: ReactNode
}) {
  const look = { variant: solid ? ('solid' as const) : quiet ? ('text' as const) : undefined, destructive, size: small ? ('sm' as const) : ('md' as const), icon }
  const row = (
    <div className={styles.buttons}>
      {confirm ? (
        <AskFirst intent={intent} confirm={confirm} {...look}>
          {children}
        </AskFirst>
      ) : (
        <IntentButton intent={intent} {...look}>
          {children}
        </IntentButton>
      )}
      {beside}
    </div>
  )
  return action ? (
    <EditorForm action={action} quiet>
      {row}
    </EditorForm>
  ) : (
    <KeptForm asks={apart ? [intent] : undefined} fields={fields}>
      {row}
    </KeptForm>
  )
}
