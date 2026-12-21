import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { keepUp } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Handbook, Id, Organization } from '@fairgarden/procedure/lib/handbook/model'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { monthsAfter, monthsBetweenReviews, type KeptKind, type Upkeep } from '@fairgarden/procedure/lib/handbook/upkeep'
import type { Place } from '@fairgarden/procedure/lib/href'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { upkeepOf } from '@fairgarden/procedure/lib/upkeep'
import { IntentButton } from './EditorForm'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import { OneButton } from './OneButton'
import { Section } from './Page'

/** Change it, or say that it is right as it is: the two things looking a policy over comes to. */
async function UpkeepButtons({ place, kind, id, title, small = false }: { place: Place; kind: KeptKind; id: Id; title: string; small?: boolean }) {
  return (
    <OneButton
      action={keepUp.bind(null, place, kind, id, await Locale.UpkeepDraftTitle.text({ title }))}
      intent="change"
      small={small}
      beside={
        <IntentButton intent="right" size={small ? 'sm' : 'md'}>
          <Locale.UpkeepRight />
        </IntentButton>
      }
    >
      <Locale.UpkeepChange />
    </OneButton>
  )
}

/** When a policy in force last changed, and who last looked it over; and, for whoever can, what to do about it. */
export async function UpkeepSection({ tenant, place, handbook, kind, id, title, writes }: { tenant: string; place: Place; handbook: Handbook; kind: KeptKind; id: Id; title: string; /** Whether whoever is reading can start a draft. */ writes: boolean }) {
  const { changes, looked } = await upkeepOf(tenant, kind, id)
  const [last] = changes
  if (!last) return null
  const { organization } = handbook
  const lookedSince = looked && looked.at > last.adoptedAt ? looked : undefined
  const months = monthsBetweenReviews(handbook)
  const names = lookedSince ? await namesOf(tenant, [lookedSince.by], await Locale.Unnamed.text()) : undefined
  const due = monthsAfter(lookedSince?.at ?? last.adoptedAt, months) <= new Date()
  return (
    <Section title={<Locale.UpkeepTitle />}>
      <p>
        <Locale.UpkeepChanged date={localTo(organization, last.adoptedAt)} number={last.number} title={last.title} />{' '}
        {lookedSince ? <Locale.UpkeepLooked name={names!.get(lookedSince.by) ?? ''} date={localTo(organization, lookedSince.at)} /> : null} {due ? <Locale.UpkeepDue months={months} /> : null}
      </p>
      {writes ? <UpkeepButtons place={place} kind={kind} id={id} title={title} /> : null}
      {changes.length > 1 ? (
        <Folded title={<Locale.UpkeepVersions count={changes.length} />}>
          <Items>
            {changes.map(({ number, title: named, adoptedAt }) => (
              <Item key={number} href={`/versions/${number}`} title={named} meta={<Locale.InForceSince number={number} date={localTo(organization, adoptedAt)} />} />
            ))}
          </Items>
        </Folded>
      ) : null}
    </Section>
  )
}

/** What nobody has looked at for a while, a few at a time. */
export function UpkeepList({ due, place, organization }: { due: readonly Upkeep[]; place: Place; organization: Pick<Organization, 'timeZone'> }) {
  return (
    <Items>
      {due.map(({ kind, id, title, since }) => (
        <Item key={`${kind}/${id}`} href={`/${kind}/${id}`} title={title} action={<UpkeepButtons small place={place} kind={kind} id={id} title={title} />}>
          <Locale.UpkeepSince date={localTo(organization, since)} />
        </Item>
      ))}
    </Items>
  )
}

