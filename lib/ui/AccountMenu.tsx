'use client'

import {
  AccountMenu as Menu,
  AccountMenuAction,
  AccountMenuLink,
  AccountMenuLinks,
  AccountMenuPreference,
  AccountMenuPreferences,
} from '@fairgarden/design/navigation/account-menu'
import { Select } from '@fairgarden/design/forms/select'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LANGUAGE_OPTIONS, type LanguageTag } from '@fairgarden/procedure/lib/languages'
import { useLocale, useSetLocale } from '@fairgarden/procedure/lib/link'
import { ThemeChoice } from './ThemeChoice'

/** Who is signed in, and where each thing about them is: all of it but the membership is the id service's. */
export interface AccountLinks {
  name: string | null
  email: string | null
  /** The members service's front page, which leads into every app: for whoever may use this one, where there is one. */
  home?: string
  services: string
  account: string
  signOut: string
}

/** The language this browser shows the site in. */
function LanguageChoice() {
  const locale = useLocale()
  const setLocale = useSetLocale()
  return (
    <AccountMenuPreference label={<Locale.Language />}>
      <Select<LanguageTag>
        variant="underline"
        items={LANGUAGE_OPTIONS}
        value={locale}
        onValueChange={(next) => {
          if (next) setLocale(next)
        }}
      />
    </AccountMenuPreference>
  )
}

/** Who is signed in, their account, the way out, and how this browser shows the site, from every page. */
export function AccountMenu({ name, email, home, services, account, signOut }: AccountLinks) {
  return (
    <Menu label={useText(Locale.AccountMenu)} name={name ?? undefined} detail={email ?? undefined}>
      <AccountMenuLinks>
        {home ? (
          <AccountMenuLink href={home}>
            <Locale.Home />
          </AccountMenuLink>
        ) : null}
        <AccountMenuLink href={services}>
          <Locale.YourServices />
        </AccountMenuLink>
        <AccountMenuLink href={account}>
          <Locale.YourAccount />
        </AccountMenuLink>
        <AccountMenuAction action={signOut}>
          <Locale.SignOut />
        </AccountMenuAction>
      </AccountMenuLinks>
      <AccountMenuPreferences>
        {LANGUAGE_OPTIONS.length > 1 ? <LanguageChoice /> : null}
        <ThemeChoice />
      </AccountMenuPreferences>
    </Menu>
  )
}
