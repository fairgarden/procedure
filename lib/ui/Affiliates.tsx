import { Tag } from '@fairgarden/design/feedback/tag'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { affiliatesIn, affiliationsOf } from '@fairgarden/procedure/lib/handbook/affiliates'
import { bindingsOn } from '@fairgarden/procedure/lib/handbook/bindings'
import { headingTitles, hrefOfHeading } from '@fairgarden/procedure/lib/handbook/headings'
import type { Affiliate, Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { BindingState } from './Binding'
import { Citation } from './Citation'
import { Note } from './Page'
import styles from './positions.module.css'

/** Whether there is anybody to show: what somebody could be, and nobody is, is not worth a heading. */
export const hasAffiliates = ({ affiliates }: Pick<Handbook, 'affiliates'>): boolean => Object.keys(affiliates).length > 0

/** The policies that bind one, each with whether it is in effect yet. */
function BoundByThese({ handbook, affiliate, linked }: { handbook: Handbook; affiliate: Affiliate; linked: boolean }) {
  const those = bindingsOn(handbook, affiliate)
  if (those.length === 0) return null
  return (
    <ul className={styles.positions}>
      {those.map((binding) => (
        <li key={binding.id}>
          <p className={styles.name}>
            {linked ? (
              <Citation handbook={handbook} kind="policies" id={binding.id} href={`/policies/${binding.id}`}>
                {binding.title}
              </Citation>
            ) : (
              binding.title
            )}{' '}
            <BindingState binding={binding} />
          </p>
        </li>
      ))}
    </ul>
  )
}

/** The organizations affiliated with this one, with what each is to it; and the words that make them so, linked to where there is somewhere to go. */
export function Affiliates({ handbook, linked = false }: { handbook: Handbook; linked?: boolean }) {
  const those = affiliatesIn(handbook)
  const used = Object.values(handbook.affiliations).filter(({ id }) => those.some(({ affiliations }) => affiliations.includes(id)))
  const titles = headingTitles(handbook)
  return (
    <>
      <ul className={styles.positions}>
        {those.map((affiliate) => (
          <li key={affiliate.id}>
            <p>
              <strong>{affiliate.name}</strong>
              {affiliationsOf(handbook, affiliate).map((name) => (
                <span key={name}>
                  {' '}
                  <Tag>{name}</Tag>
                </span>
              ))}
            </p>
            <BoundByThese handbook={handbook} affiliate={affiliate} linked={linked} />
          </li>
        ))}
      </ul>
      {used.map(({ id, name, setIn }) =>
        setIn && titles.has(setIn) ? (
          <Note key={id}>
            <Locale.AffiliationSetIn name={name} /> {linked ? <Link href={hrefOfHeading(setIn)}>{titles.get(setIn)}</Link> : titles.get(setIn)}
          </Note>
        ) : null
      )}
    </>
  )
}
