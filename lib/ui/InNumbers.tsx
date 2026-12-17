import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@fairgarden/design/data/table'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { shareOfInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import type { Policy } from '@fairgarden/procedure/lib/handbook/model'
import { sharesIn, SIZES, wholeFor } from '@fairgarden/procedure/lib/handbook/numbers'
import styles from './in-numbers.module.css'

/** What each share a policy asks for comes to, for groups of a few sizes, for whoever wants to see it. Nothing for a policy without one. */
export function InNumbers({ policy }: { policy: Policy }) {
  if (policy.kind === 'statement') return null
  const shares = sharesIn(policy)
  if (shares.length === 0) return null
  return (
    <Collapsible>
      <CollapsibleTrigger>
        <Locale.InNumbers />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <Table density="compact" strategy="fit" className={styles.table}>
          <TableHead>
            <TableRow>
              <TableHeaderCell scope="col">
                <Locale.OutOf />
              </TableHeaderCell>
              {shares.map((share) => (
                <TableHeaderCell key={[share.fact.id, share.compare, share.numerator, share.denominator, share.of.id].join()} scope="col" numeric>
                  {shareOfInEnglish(share)}
                </TableHeaderCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {SIZES.map((size) => (
              <TableRow key={size}>
                <TableHeaderCell scope="row">{size}</TableHeaderCell>
                {shares.map((share) => (
                  <TableCell key={[share.fact.id, share.compare, share.numerator, share.denominator, share.of.id].join()} numeric>
                    {wholeFor(share, size) ?? '—'}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CollapsiblePanel>
    </Collapsible>
  )
}
