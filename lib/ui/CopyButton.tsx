'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'

/** What is at an address, if it is there for whoever asks. */
const fetched = async (from: string): Promise<string> => {
  const response = await fetch(from, { cache: 'no-store' })
  if (!response.ok) throw new Error(`${from} answered ${response.status}`)
  return response.text()
}

/**
 * Copying has to start while the button is being pressed, and what is copied
 * may still have to be fetched: a browser that takes a promise of it is given
 * one. One that does not is given the text, once it is there.
 */
const copy = async (text: Promise<string>): Promise<void> => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((said) => new Blob([said], { type: 'text/plain' })) })])
  } catch {
    await navigator.clipboard.writeText(await text)
  }
}

/** Copies some text, or what is at an address: long enough that a page should not carry it for nobody. Says when it is done, and what to do with it. */
export function CopyButton({
  copied,
  solid = false,
  children,
  ...what
}: {
  /** What to do with it now. */
  copied: ReactNode
  solid?: boolean
  children: ReactNode
} & ({ text: string } | { from: string })) {
  const { add } = useToastManager()
  const [busy, setBusy] = useState(false)
  const press = async () => {
    setBusy(true)
    try {
      await copy('text' in what ? Promise.resolve(what.text) : fetched(what.from))
      add({ id: 'copied', status: 'success', title: <Locale.Copied />, description: copied })
    } catch {
      add({ id: 'copied', status: 'danger', title: <Locale.CopyFailed />, description: <Locale.CopyFailedNote /> })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button type="button" variant={solid ? 'solid' : undefined} icon="content_copy" disabled={busy} onClick={press}>
      {children}
    </Button>
  )
}
