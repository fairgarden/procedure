'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import styles from './editor.module.css'

/** Keep the file that came back signed. A form like any other until its JavaScript has loaded, and then one that says what is wrong where it is. */
export function KeepPaper({ to }: { to: string }) {
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      const answer = await fetch(to, { method: 'POST', body: new FormData(event.currentTarget) })
      if (answer.ok) return window.location.reload()
      setProblem(await answer.text())
    } catch {
      setProblem('')
    }
    setBusy(false)
  }
  return (
    <form method="post" action={to} encType="multipart/form-data" onSubmit={send}>
      <div className={styles.fields}>
        <Field name="paper">
          <FieldLabel>
            <Locale.PaperFile />
          </FieldLabel>
          <Input type="file" accept="application/pdf" required />
        </Field>
        {problem === undefined ? null : (
          <Alert status="danger" statusLabel={<Locale.StatusError />}>
            {problem || <Locale.ErrorUnknown />}
          </Alert>
        )}
        <div className={styles.buttons}>
          <Button type="submit" size="sm" disabled={busy}>
            <Locale.PaperKeep />
          </Button>
        </div>
      </div>
    </form>
  )
}
