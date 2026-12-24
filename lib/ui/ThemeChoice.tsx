'use client'

import { useId } from 'react'
import { Toggle } from '@fairgarden/design/actions/toggle'
import { ToggleGroup } from '@fairgarden/design/actions/toggle-group'
import { AccountMenuPreference } from '@fairgarden/design/navigation/account-menu'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useTheme } from '@fairgarden/procedure/lib/theme'

const SYSTEM = 'system'

/** The theme, for this browser alone. */
export function ThemeChoice() {
  const [theme, setTheme] = useTheme()
  const id = useId()
  return (
    <AccountMenuPreference
      label={
        <span id={id}>
          <Locale.Theme />
        </span>
      }
    >
      {/* A preference's label names a field's control, and this is a group of buttons: it is pointed at. */}
      <ToggleGroup
        variant="segmented"
        aria-labelledby={id}
        value={[theme ?? SYSTEM]}
        onValueChange={([next]) => {
          // Pressing the one in use takes it away, and there is always one.
          if (next) setTheme(next === SYSTEM ? undefined : (next as 'light' | 'dark'))
        }}
      >
        <Toggle size="sm" value={SYSTEM}>
          <Locale.ThemeSystem />
        </Toggle>
        <Toggle size="sm" value="light">
          <Locale.ThemeLight />
        </Toggle>
        <Toggle size="sm" value="dark">
          <Locale.ThemeDark />
        </Toggle>
      </ToggleGroup>
    </AccountMenuPreference>
  )
}
