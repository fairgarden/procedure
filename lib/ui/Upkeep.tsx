import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { keepUp } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { monthsAfter, monthsBetweenReviews, type KeptKind, type Upkeep } from '@fairgarden/procedure/lib/handbook/upkeep'
import { inRepository } from '@fairgarden/procedure/lib/handbook/repository'
import type { Place } from '@fairgarden/procedure/lib/href'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { upkeepOf } from '@fairgarden/procedure/lib/upkeep'
import { IntentButton } from './EditorForm'
import { Folded } from './Folds'
import { RepositoryNote } from './InRepository'
import { Item, Items } from './Items'
import { OneButton } from './OneButton'
import { Section } from './Page'

/** Change it, or say that it is right as it is: the two things looking a policy over comes to. The second is for one of the group to say. */
async function UpkeepButtons({ place, handbook, kind, id, title, confirms, small = false }: { confirms: boolean; place: Place; /** As the page shows it: what somebody says is right is what they read. */ handbook: Handbook; kind: KeptKind; id: Id; title: string; small?: boolean }) {
  return (
    <OneButton
      action={keepUp.bind(null, place, kind, id, await Locale.UpkeepDraftTitle.text({ title }), digestOf(handbook[kind][id]))}
      intent="change"
      small={small}
      beside={
        confirms ? (
          <IntentButton intent="right" size={small ? 'sm' : 'md'}>
            <Locale.UpkeepRight />
          </IntentButton>
        ) : undefined
      }
    >
      <Locale.UpkeepChange />
    </OneButton>
  )
}

/** When a policy in force last changed, and who last looked it over; and, for whoever can, what to do about it. */
export async function UpkeepSection({ tenant, place, handbook, kind, id, title, writes, confirms }: { tenant: string; place: Place; handbook: Handbook; kind: KeptKind; id: Id; title: string; /** Whether whoever is reading can start a draft. */ writes: boolean; /** Whether they are of the group, and can say it is right as it is. */ confirms: boolean }) {
  const { changes, looked } = await upkeepOf(tenant, kind, id)
  const [last] = changes
  if (!last) return null
  const { organization } = handbook
  const lookedSince = looked && looked.at > last.adoptedAt ? looked : undefined
  const cameWith = await Locale.VersionFromRepositoryTitle.text()
  const months = monthsBetweenReviews(handbook)
  const names = lookedSince ? await namesOf(tenant, [lookedSince.by], await Locale.Unnamed.text()) : undefined
  const due = monthsAfter(lookedSince?.at ?? last.adoptedAt, months) <= new Date()
  return (
    <Section title={<Locale.UpkeepTitle />}>
      <p>
        <Locale.UpkeepChanged date={localTo(organization, last.adoptedAt)} number={last.number} title={last.title ?? cameWith} />{' '}
        {lookedSince ? <Locale.UpkeepLooked name={names!.get(lookedSince.by) ?? ''} date={localTo(organization, lookedSince.at)} /> : null} {due ? <Locale.UpkeepDue months={months} /> : null}
      </p>
      {inRepository(handbook, { kind, id }) ? <RepositoryNote handbook={handbook} /> : null}
      {writes ? <UpkeepButtons confirms={confirms} place={place} handbook={handbook} kind={kind} id={id} title={title} /> : null}
      {changes.length > 1 ? (
        <Folded title={<Locale.UpkeepVersions count={changes.length} />}>
          <Items>
            {changes.map(({ number, title: named, adoptedAt }) => (
              <Item key={number} href={`/versions/${number}`} title={named ?? cameWith} meta={<Locale.InForceSince number={number} date={localTo(organization, adoptedAt)} />} />
            ))}
          </Items>
        </Folded>
      ) : null}
    </Section>
  )
}

/** What nobody has looked at for a while, a few at a time. */
export function UpkeepList({ due, place, handbook, confirms }: { due: readonly Upkeep[]; place: Place; handbook: Handbook; confirms: boolean }) {
  return (
    <Items>
      {due.map(({ kind, id, title, since }) => (
        <Item key={`${kind}/${id}`} href={`/${kind}/${id}`} title={title} action={<UpkeepButtons small confirms={confirms} place={place} handbook={handbook} kind={kind} id={id} title={title} />}>
          <Locale.UpkeepSince date={localTo(handbook.organization, since)} />
        </Item>
      ))}
    </Items>
  )
}

