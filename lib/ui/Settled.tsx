'use client'

import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import styles from './settled.module.css'

type Said = Map<string, string>

/** Whether it is the whole of one, which somebody was taken to. */
export const isSettled = (element: Element): boolean => element.hasAttribute('data-settled')

/** What each of them on a page said last. */
const SaidContext = createContext<RefObject<Said> | undefined>(undefined)

/** Around a page that is drawn anew as what it is about gets further: what was said on it before is known then too. */
export function KeepSettled({ children }: { children: ReactNode }) {
  const said = useRef<Said>(new Map())
  return <SaidContext value={said}>{children}</SaidContext>
}

/**
 * What there is now, where a button was that did it: that it is done, or what
 * comes next. Whoever pressed it is taken there, since the button is gone by
 * then, and with it where they were on the page. Somebody who is anywhere else
 * on it is left there, and so is whoever comes to it as it is.
 *
 * `now` is what it has come to, by any name: as that becomes another, it says
 * something else.
 */
export function Settled({ name = '', now, apart = false, children }: { /** Which it is, where a page has more than one. */ name?: string; now: string; /** As far apart as what is on a page, and not as in a form. */ apart?: boolean; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const its = useRef<Said>(new Map())
  const said = useContext(SaidContext) ?? its
  useEffect(() => {
    const before = said.current.get(name)
    said.current.set(name, now)
    if (before === undefined || before === now) return
    const { activeElement, body } = document
    if (activeElement && activeElement !== body) return
    // Nobody comes to it by the keyboard otherwise: there is nothing to do with it.
    root.current?.setAttribute('tabindex', '-1')
    root.current?.focus()
  }, [said, name, now])
  return (
    <div ref={root} data-settled="" className={apart ? styles.apart : styles.part}>
      {children}
    </div>
  )
}
