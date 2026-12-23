'use client'

import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'

/** The browser's own printing, which saves a PDF too. Its menu does the same without this. */
export function PrintButton({ plain = false, children }: { /** Where another button is the one most people want. */ plain?: boolean; children: ReactNode }) {
  return (
    <Button variant={plain ? undefined : 'solid'} icon="description" onClick={() => window.print()}>
      {children}
    </Button>
  )
}
