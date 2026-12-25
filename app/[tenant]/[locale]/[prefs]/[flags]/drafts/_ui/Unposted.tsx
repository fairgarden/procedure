'use client'

import { createContext, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DockedPanel } from '@fairgarden/design/overlays/docked-panel'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'

/** A box somebody wrote in that is no longer on the page: the same one again, with what was in it and nothing to post it with. Under it is why. */
type Again = (why: ReactNode) => ReactNode

interface Unposted {
  /** Whether something is there that was not posted. */
  isOpen: boolean
  /** As a box goes with something in it. */
  goes: (again: Again) => void
  /** Once something in one that is gone was refused for good. Whether it is taken care of: not on another page. */
  refused: (again: Again, why: ReactNode) => boolean
}

export const UnpostedContext = createContext<Unposted>({ isOpen: false, goes: () => {}, refused: () => false })

/**
 * Around all of a draft's page, whichever that is by now. Once nobody can say
 * anything of the draft any more, which somebody else's doing can bring about
 * while one is writing, every box to write in goes from the page: what was in
 * theirs stays in a panel until they close it, for them to copy.
 */
export function KeepUnposted({ over, children }: { /** Why nobody can, or whoever is looking cannot; not there, while they can. */ over: ReactNode; children: ReactNode }) {
  const [kept, setKept] = useState<{ again: Again; why?: ReactNode } | undefined>()
  /** The box that has gone in what is being drawn now: only then can it be for its being over. */
  const going = useRef<Again | undefined>(undefined)
  const isOver = over !== undefined
  useLayoutEffect(() => {
    if (isOver && going.current) setKept({ again: going.current })
  }, [isOver])
  const goes = useCallback((again: Again) => {
    going.current = again
    queueMicrotask(() => (going.current = undefined))
  }, [])
  const isHere = useRef(false)
  useLayoutEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
    }
  }, [])
  const refused = useCallback((again: Again, why: ReactNode) => {
    if (isHere.current) setKept({ again, why })
    return isHere.current
  }, [])
  const unposted = useMemo<Unposted>(() => ({ isOpen: kept !== undefined, goes, refused }), [kept, goes, refused])
  return (
    <UnpostedContext value={unposted}>
      {children}
      <DockedPanel open={kept !== undefined} onOpenChange={() => setKept(undefined)} title={<LocaleDrafts.CommentNotPosted />} closeLabel={<LocaleDrafts.CommentClose />} initialFocus="field">
        {kept?.again(
          <>
            {over ?? kept.why} <LocaleDrafts.CommentToCopy />
          </>
        )}
      </DockedPanel>
    </UnpostedContext>
  )
}
