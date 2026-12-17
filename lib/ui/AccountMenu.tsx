'use client'

import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Avatar, AvatarFallback } from '@fairgarden/design/feedback/avatar'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { Select } from '@fairgarden/design/forms/select'
import { Separator } from '@fairgarden/design/foundations/separator'
import { Popover, PopoverPopup, PopoverTrigger } from '@fairgarden/design/overlays/popover'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LANGUAGE_OPTIONS, type LanguageTag } from '@fairgarden/procedure/lib/languages'
import { useLocale, useSetLocale } from '@fairgarden/procedure/lib/link'
import { PersonGlyph } from './PersonGlyph'
import { ThemeChoice } from './ThemeChoice'
import styles from './account-menu.module.css'

/** Who is signed in, and where each thing about them is: all of it but the membership is the id service's. */
export interface AccountLinks {
  who: string | null
  services: string
  account: string
  signOut: string
}

/** The language this browser shows the site in, on a line of its own. */
function LanguageChoice() {
  const locale = useLocale()
  const setLocale = useSetLocale()
  return (
    <Field className={styles.preference}>
      <FieldLabel nativeLabel={false} className={styles.label}>
        <Locale.Language />
      </FieldLabel>
      <Select<LanguageTag>
        variant="underline"
        items={LANGUAGE_OPTIONS}
        value={locale}
        onValueChange={(next) => {
          if (next) setLocale(next)
        }}
      />
    </Field>
  )
}

/**
 * Who is signed in, their account, the way out, and how this browser shows
 * the site, from every page. A Popover rather than a Menu: it holds links and
 * choices, and a menu is for actions alone.
 */
export function AccountMenu({ who, services, account, signOut }: AccountLinks) {
  const label = useText(Locale.AccountMenu)
  return (
    <Popover>
      <PopoverTrigger variant="text" size="sm" className={styles.trigger} aria-label={label}>
        <Avatar size="sm" className={styles.avatar}>
          <AvatarFallback>
            <PersonGlyph />
          </AvatarFallback>
        </Avatar>
      </PopoverTrigger>
      <PopoverPopup align="end" aria-label={label}>
        <div className={styles.menu}>
          {who ? (
            <p className={styles.who}>
              <bdi>{who}</bdi>
            </p>
          ) : null}
          <ul className={styles.links}>
            <li>
              <TextLink kind="nav" list className={styles.link} href={services}>
                <Locale.YourServices />
              </TextLink>
            </li>
            <li>
              <TextLink kind="nav" list className={styles.link} href={account}>
                <Locale.YourAccount />
              </TextLink>
            </li>
            <li>
              <form method="post" action={signOut}>
                <Button type="submit" variant="text" className={styles.leave}>
                  <Locale.SignOut />
                </Button>
              </form>
            </li>
          </ul>
          <Separator />
          {LANGUAGE_OPTIONS.length > 1 ? <LanguageChoice /> : null}
          <ThemeChoice />
        </div>
      </PopoverPopup>
    </Popover>
  )
}
