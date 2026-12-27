'use client'

import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useHref } from '@fairgarden/procedure/lib/link'

/** The way to sign in that leaves this page as it is, with what is typed on it. */
export function SignInElsewhere() {
  const hrefOf = useHref()
  return (
    <TextLink href={hrefOf('/auth/login')} target="_blank">
      <Locale.SignInElsewhere />
    </TextLink>
  )
}
