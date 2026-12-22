import { useId } from 'react'
import styles from './signatures.module.css'

/** Long names are drawn closer together rather than left off. */
const ROUND = 218
const WIDTH = 6.4

/** An organization's seal, drawn from its name: what a stamp on paper would have. */
export function Seal({ name, label }: { name: string; /** What it is, for whoever hears it. */ label: string }) {
  const ring = useId()
  const wide = name.length * WIDTH > ROUND
  return (
    <svg className={styles.seal} viewBox="0 0 120 120" role="img" aria-label={label}>
      <circle cx="60" cy="60" r="57" />
      <circle cx="60" cy="60" r="33" />
      {/* Clockwise from the bottom left, so that the name reads across the top. */}
      <path id={ring} d="M 32.4 87.6 A 39 39 0 1 1 87.6 87.6" />
      <text textAnchor="middle" {...(wide ? { textLength: ROUND * 0.8, lengthAdjust: 'spacingAndGlyphs' as const } : {})}>
        <textPath href={`#${ring}`} startOffset="50%">
          {name}
        </textPath>
      </text>
      <path className={styles.star} d="M60 44 l4.7 10.6 11.5 1.1 -8.7 7.6 2.6 11.3 -10.1 -6 -10.1 6 2.6 -11.3 -8.7 -7.6 11.5 -1.1 Z" />
    </svg>
  )
}
