import styles from './policy-text.module.css'
import { wholeTimes } from './whole-times'

/** What a policy says as `policyText` has it, line by line, in the words of a choice: those to look at are strong. */
export function PolicyLines({ lines }: { lines: readonly { text: string; differs: boolean }[] }) {
  return lines.map(({ text, differs }, index) => (
    <span key={index} className={`${styles.line} ${/^\s/.test(text) ? styles.inner : ''}`}>
      {differs ? <strong>{wholeTimes(text.trim())}</strong> : wholeTimes(text.trim())}
    </span>
  ))
}
