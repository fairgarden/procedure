import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { affiliationsOf } from '@fairgarden/procedure/lib/handbook/affiliates'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { newestOf, type Followed, type FollowedOrganization } from '@fairgarden/procedure/lib/parents'
import { bindingsOnUs } from '@fairgarden/procedure/lib/handbook/bindings'
import { BindingState } from './Binding'
import { Item, Items } from './Items'
import { Note, Section } from './Page'

/**
 * The same document of each organization that this one follows, to go to: what
 * its members are held to as well, and nobody here can change.
 */
export function FollowedDocuments({ followed, document }: { followed: Followed; document: 'bylaws' | 'procedures' }) {
  const having = followed.organizations.filter(({ handbook }) => (document === 'bylaws' ? handbook.bylaws.articles : handbook.pnp.chapters).length > 0)
  if (having.length === 0) return null
  return (
    <Section title={<Locale.Followed />}>
      <Note>
        <Locale.FollowedNote />
      </Note>
      <Items>
        {having.map(({ id, name }) => (
          <Item
            key={id}
            href={`/parents/${id}/${document}`}
            title={document === 'bylaws' ? <Locale.BylawsOf organization={name} /> : <Locale.PoliciesAndProceduresOf organization={name} />}
          />
        ))}
      </Items>
    </Section>
  )
}

/**
 * Since when an organization's documents are as they are here: since it adopted
 * them, where its own site says so, or since this one was updated. And what
 * this group is to it, by the newest it has: that is for it alone to say.
 */
export function FollowedSince({ parent: { name, handbook, asOf, version, waiting } }: { parent: FollowedOrganization }) {
  const date = localTo(handbook.organization, asOf)
  const newest = waiting?.handbook ?? handbook
  // It is told of no affiliate but itself.
  const is = Object.values(newest.affiliates).flatMap((itself) => affiliationsOf(newest, itself))
  return (
    <>
      {version !== undefined ? <Locale.FollowedNow name={name} date={date} /> : <Locale.FollowedAsOf name={name} date={date} />}
      {is.length > 0 ? (
        <>
          {' '}
          <Locale.FollowedIs name={name} affiliations={is.join(', ')} />
        </>
      ) : null}
    </>
  )
}

/** What binds this group to those documents, by the newest there is: agreed to and signed, or not yet. */
export function BoundHere({ parent }: { parent: FollowedOrganization }) {
  const those = bindingsOnUs(newestOf(parent))
  if (those.length === 0) return null
  return (
    <Section title={<Locale.BoundHere />}>
      <Items>
        {those.map((binding) => (
          <Item key={binding.id} href={`/parents/${parent.id}/policies/${binding.id}`} title={binding.title} meta={<BindingState binding={binding} />} />
        ))}
      </Items>
    </Section>
  )
}
