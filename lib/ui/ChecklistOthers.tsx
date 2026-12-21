import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { AboutForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AboutForm'
import type { Listed } from '@fairgarden/procedure/lib/checklist-page'
import type { About } from '@fairgarden/procedure/lib/handbook/model'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import { Note } from './Page'

/** What the list goes by, to say once and change whenever it does. */
export function ChecklistAbout({ about, place }: { about: readonly About[] | undefined; place: Place }) {
  return (
    <Folded title={about ? <Locale.ChecklistAboutChange /> : <Locale.ChecklistAboutSay />}>
      <AboutForm place={place} about={about ?? []} />
    </Folded>
  )
}

/** What is not on the list: no two groups need the same, and one can turn out to need what another does. */
export function ChecklistOthers({ others }: { others: readonly Listed[] }) {
  if (others.length === 0) return null
  return (
    <Folded title={<Locale.ChecklistOthers count={others.length} />}>
      <Note>
        <Locale.ChecklistOthersNote />
      </Note>
      <Items>
        {others.map(({ item, href }) => (
          <Item key={item.id} href={href} title={item.title}>
            {item.asks}
          </Item>
        ))}
      </Items>
    </Folded>
  )
}
