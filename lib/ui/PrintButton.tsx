'use client'

import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'

/** The browser's own printing, which saves a PDF too. Its menu does the same without this. */
export function PrintButton({ children }: { children: ReactNode }) {
  return (
    <Button variant="solid" onClick={() => window.print()}>
      {children}
    </Button>
  )
}
