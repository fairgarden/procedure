'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { suggestOurs, type Candidate } from '@fairgarden/procedure/lib/handbook/suggest'
import { useHref } from '@fairgarden/procedure/lib/link'

/** Going straight to a policy or a procedure in force, by whatever somebody would call it: a long document is read by nobody who only wants one rule. */
export function FindPolicy({ candidates }: { /** Each with where it is, as `to`. */ candidates: readonly Candidate[] }) {
  const [typed, setTyped] = useState('')
  const router = useRouter()
  const example = useText(Locale.FindExample)
  const hrefOf = useHref()
  const options = useMemo(() => suggestOurs(typed, candidates, 8).map(({ title }) => ({ value: title })), [typed, candidates])
  return (
    <Field>
      <FieldLabel>
        <Locale.Find />
      </FieldLabel>
      <Autocomplete
        items={options}
        filter={null}
        value={typed}
        onValueChange={(value, { reason }) => {
          setTyped(value)
          const found = reason === 'item-press' ? candidates.find(({ title }) => title === value) : undefined
          if (found?.to) router.push(hrefOf(found.to))
        }}
        placeholder={example}
        clearLabel={<Locale.FindClear />}
        emptyText={<Locale.FindNone />}
      />
    </Field>
  )
}
