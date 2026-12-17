'use client'

import { useId } from 'react'
import { Toggle } from '@fairgarden/design/actions/toggle'
import { ToggleGroup } from '@fairgarden/design/actions/toggle-group'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { useTheme } from '@fairgarden/procedure/lib/theme'
import styles from './account-menu.module.css'

const SYSTEM = 'system'

/** The theme, for this browser alone, on a line of its own. */
export function ThemeChoice() {
  const [theme, setTheme] = useTheme()
  const label = useId()
  return (
    <div className={styles.preference}>
      <span id={label} className={type.typeFieldLabel}>
        <Locale.Theme />
      </span>
      <ToggleGroup
        variant="segmented"
        aria-labelledby={label}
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
    </div>
  )
}
