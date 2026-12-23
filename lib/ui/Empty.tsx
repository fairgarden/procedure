import type { ReactNode } from 'react'
import { EmptyState, EmptyStateAction, EmptyStateHeading, EmptyStateText } from '@fairgarden/design/content/empty-state'

/** A page with nothing on it yet: what would be here, and one thing to do about it. */
export function Empty({ title, action, children }: { title: ReactNode; /** The next step, as a button. */ action?: ReactNode; children?: ReactNode }) {
  return (
    <EmptyState>
      <EmptyStateHeading render={<h2 />}>{title}</EmptyStateHeading>
      {children ? <EmptyStateText>{children}</EmptyStateText> : null}
      {action ? <EmptyStateAction>{action}</EmptyStateAction> : null}
    </EmptyState>
  )
}
