import { SpecList, SpecListItem } from '@fairgarden/design/data/spec-list'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { termValue, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { Note } from './Page'

/** What a policy settles, as another program is told it: the values its own words are written with. */
export function Terms({ policy }: { policy: Policy }) {
  if (!policy.terms?.length) {
    return (
      <Note>
        <Locale.NoTerms />
      </Note>
    )
  }
  return (
    <SpecList>
      {policy.terms.map((term) => {
        const value = termValue(term)
        return (
          <SpecListItem key={term.id} label={term.label}>
            <code>
              {typeof value === 'string'
                ? value
                : Array.isArray(value)
                  ? value.join(', ')
                  : typeof value === 'object'
                    ? 'numerator' in value
                      ? `${value.numerator}/${value.denominator}`
                      : 'amount' in value
                        ? `${value.flow} ${value.amount}${value.category ? ` (${value.category})` : ''}${value['spent-by'] ? `, ${value['spent-by']}` : ''}`
                        : 'asks' in value
                          ? value.answer
                          : 'starts' in value
                          ? `${value.starts} to ${value.ends}`
                          : `${value.every} ${value.unit}${value.months ? ` (${value.months.join(', ')})` : ''}`
                    : String(value)}
            </code>
            {term.type === 'number' && term.unit ? ` ${term.unit}` : null}
          </SpecListItem>
        )
      })}
    </SpecList>
  )
}
