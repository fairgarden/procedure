import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleParents } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/parents/_locales'
import { goByTheirs } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/parents/actions'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { changesBetween } from '@fairgarden/procedure/lib/handbook/changes'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook, Policy } from '@fairgarden/procedure/lib/handbook/model'
import { standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { canPropose } from '@fairgarden/procedure/lib/propose'
import { momentOnItsWay } from '@fairgarden/procedure/lib/pulls'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Citation } from '@fairgarden/procedure/lib/ui/Citation'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { OnItsWay } from '@fairgarden/procedure/lib/ui/OnItsWay'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { WaitingNotice } from '@fairgarden/procedure/lib/ui/Waiting'
import { viewerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ parent: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.WaitingSee.text() }
}

/** This organization's own policies that settle what the changed ones of its parent's do: by the standard both answer. */
const besideIn = (before: Handbook, after: Handbook, own: Handbook): Policy[] => {
  const changed = new Set(changesBetween(before, after).flatMap(({ path }) => /^policies\/(.+)\.json$/.exec(path)?.[1] ?? []))
  const subjects = [before, after].flatMap((theirs) => [...standardsIn(theirs)].flatMap(([standard, { id }]) => (changed.has(id) ? [standard] : [])))
  const ours = standardsIn(own)
  return [...new Set(subjects.flatMap((standard) => ours.get(standard) ?? []))]
}

/** What a parent has changed since what is gone by here, beside this organization's own rules on the same; and the button that goes by it. */
export default async function ParentChangesPage({ params, searchParams }: Props) {
  const { site, place, parent } = await followedOf({ params, searchParams }, '/changes')
  const [{ standing }, { handbook: own }] = await Promise.all([viewerOf((await params).tenant), inForce(site.tenant)])
  const { name, handbook, waiting } = parent
  const { organization } = own
  if (!waiting || !parent.parent) {
    return (
      <Page title={<LocaleParents.ChangesTitle name={name} />}>
        <Note>
          <LocaleParents.ChangesNone name={name} />
        </Note>
      </Page>
    )
  }
  const beside = besideIn(handbook, waiting.handbook, own)
  const moment = waiting.byRepository ? await momentOnItsWay(site.tenant, parent.parent) : undefined
  const underway = moment?.asOf?.getTime() === waiting.adoptedAt.getTime() ? moment : undefined
  return (
    <Page
      title={<LocaleParents.ChangesTitle name={name} />}
      lede={<LocaleParents.ChangesLede adopted={localTo(organization, parent.asOf)} latest={localTo(organization, waiting.adoptedAt)} />}
    >
      {waiting.due ? <WaitingNotice parent={parent} organization={organization} now={new Date()} seeing /> : null}
      <Changes before={handbook} after={waiting.handbook} beforeLabel={<LocaleParents.AsBefore />} afterLabel={<LocaleParents.AsNow />} nothing={<LocaleParents.ChangesNone name={name} />} />
      {beside.length > 0 ? (
        <Section title={<LocaleParents.OursTitle />}>
          <Note>
            <LocaleParents.OursNote />
          </Note>
          <Items>
            {beside.map(({ id, title }) => (
              <Item
                key={id}
                title={
                  <Citation handbook={own} kind="policies" id={id} href={`/policies/${id}`}>
                    {title}
                  </Citation>
                }
              />
            ))}
          </Items>
        </Section>
      ) : null}
      <Section title={<LocaleParents.TakeTitle />}>
        {underway ? (
          <OnItsWay pull={underway} />
        ) : waiting.byRepository && !canPropose() ? (
          <>
            <p>
              <LocaleParents.TakeWithTheSite />
            </p>
            <Folds>
              <Fold value="keepers" title={<LocaleParents.TakeForKeepers />}>
                <p>
                  <LocaleParents.TakeMoment parent={parent.parent} moment={waiting.adoptedAt.toISOString()} />
                </p>
              </Fold>
            </Folds>
          </>
        ) : (
          <>
            <p>
              <LocaleParents.TakeNote />
            </p>
            {standing?.officer || standing?.leads ? (
              <OneButton action={goByTheirs.bind(null, place, parent.parent, waiting.version)} intent="take" solid>
                <LocaleParents.Take />
              </OneButton>
            ) : (
              <Note>
                <LocaleParents.TakeWhose />
              </Note>
            )}
          </>
        )}
      </Section>
    </Page>
  )
}
