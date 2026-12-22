import { encode } from 'uqr'
import styles from './signatures.module.css'

/** An address as a code to point a phone at. */
export function QrCode({ value, label }: { value: string; /** What it is, for whoever hears it. */ label: string }) {
  const { data, size } = encode(value, { ecc: 'M', border: 4 })
  // Each run of dark squares in a row, as one: fewer edges for a printer or a screen to blur.
  const path = data.flatMap((row, y) => [...row.map((dark) => (dark ? '1' : '0')).join('').matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('')
  return (
    <svg className={styles.code} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={path} fill="currentColor" />
    </svg>
  )
}
