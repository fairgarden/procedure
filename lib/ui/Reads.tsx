import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './editor.module.css'

/** An editor, with what is being written beside it as everyone else will read it. */
export function Reads({ title, reads, children }: { title: ReactNode; reads: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.editor}>
      <div>{children}</div>
      <aside className={styles.reads}>
        <h2 className={type.typeFieldLabel}>{title}</h2>
        {reads}
      </aside>
    </div>
  )
}
