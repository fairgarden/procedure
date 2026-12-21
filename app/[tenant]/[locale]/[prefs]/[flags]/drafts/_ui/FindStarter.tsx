'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { useHref } from '@fairgarden/procedure/lib/link'
import { suggest, type Candidate } from '@fairgarden/procedure/lib/handbook/suggest'

/** Finding an example by what it is about, in whatever words come to mind. Everything it finds is listed under it as well. */
export function FindStarter({ at, candidates }: { /** Where each is, by its id. */ at: string; candidates: readonly Candidate[] }) {
  const [typed, setTyped] = useState('')
  const router = useRouter()
  const example = useText(LocaleDrafts.StartersFindExample)
  const hrefOf = useHref()
  const options = useMemo(() => suggest(typed, candidates).map(({ title }) => ({ value: title })), [typed, candidates])
  return (
    <Field>
      <FieldLabel>
        <LocaleDrafts.StartersFind />
      </FieldLabel>
      <Autocomplete
        items={options}
        filter={null}
        value={typed}
        onValueChange={(value, { reason }) => {
          setTyped(value)
          const found = reason === 'item-press' ? candidates.find(({ title }) => title === value) : undefined
          if (found) router.push(hrefOf(`${at}/${found.start}`))
        }}
        placeholder={example}
        clearLabel={<LocaleDrafts.StartersFindClear />}
        emptyText={<LocaleDrafts.StartersFindNone />}
      />
    </Field>
  )
}
