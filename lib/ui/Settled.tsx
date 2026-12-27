'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import styles from './editor.module.css'

/**
 * What a page is for, and then that it is done, in one place. Whoever did it
 * is taken there: the button they pressed is gone by then, and with it where
 * they were on the page. Whoever comes to it already done is left alone.
 */
export function Settled({ done, children }: { done: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const was = useRef(done)
  useEffect(() => {
    if (was.current === done) return
    was.current = done
    if (done) root.current?.focus()
  }, [done])
  return (
    <div ref={root} tabIndex={done ? -1 : undefined} className={styles.part}>
      {children}
    </div>
  )
}
