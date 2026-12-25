import type { ReactNode } from 'react'
import { Badge, type BadgeProps } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ChangeKind } from '@fairgarden/procedure/lib/handbook/files'

/** What came of something: new, changed or removed. */
export const CHANGES: Record<ChangeKind, ReactNode> = {
  added: <Locale.ChangeAdded />,
  changed: <Locale.ChangeChanged />,
  removed: <Locale.ChangeRemoved />,
}

/** New is the green of what a redline puts in, and removed the red of what it takes out: see Text Diff. Changed is neither of those, nor the yellow of what was commented on. */
const SCALES: Record<ChangeKind, BadgeProps['secondary']> = { added: 'green', changed: 'cyan', removed: 'red' }

/** The same, beside what it is of. It says what kind of change that is, and no state of it: so there is no sign with the word. */
export const ChangeBadge = ({ change }: { change: ChangeKind }) => (
  <Badge variant="static" secondary={SCALES[change]}>
    {CHANGES[change]}
  </Badge>
)
