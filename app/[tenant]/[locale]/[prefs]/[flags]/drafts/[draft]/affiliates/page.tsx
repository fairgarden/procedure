import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { AffiliatesEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AffiliatesEditor'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { StartBinding } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BindingEditor'
import { saveAffiliates, startBinding } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { documentsToBind, whomToBind } from '@fairgarden/procedure/lib/binding-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { bindingsIn } from '@fairgarden/procedure/lib/handbook/bindings'
import { headingTitles } from '@fairgarden/procedure/lib/handbook/headings'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { BindingItems } from '@fairgarden/procedure/lib/ui/BindingSections'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Affiliates.text() }
}

/** The organizations affiliated with this one, and what in the documents makes them so. */
export default async function AffiliatesPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, draft, handbook } = await editorOf({ params, searchParams }, '/affiliates')
  const [affiliations, affiliates] = [Object.values(handbook.affiliations), Object.values(handbook.affiliates)]
  const [theirs, those] = [affiliations.filter(({ id }) => isFixed(handbook, { kind: 'affiliations', id })), affiliates.filter(({ id }) => isFixed(handbook, { kind: 'affiliates', id }))]
  const used = new Set(affiliations.map(({ setIn }) => setIn as string | undefined))
  const headings = [...headingTitles(handbook)].flatMap(([value, label]) => (value.split('/').length <= 3 || used.has(value) ? [{ value, label }] : []))
  const kept = [...theirs, ...those].map(({ name }) => name)
  const [bindings, each] = [bindingsIn(handbook), await Locale.BindingEach.text({ name: '%' })]
  const within = handbook.pnp.changes.affiliatesWithin ?? null
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.Affiliates />} lede={<LocaleDrafts.AffiliatesLede />}>
      {kept.length > 0 ? (
        <Note>
          <LocaleDrafts.RepositoryStructure titles={new Intl.ListFormat(place.locale).format(kept)} />
        </Note>
      ) : null}
      <AffiliatesEditor
        affiliations={affiliations.filter((one) => !theirs.includes(one))}
        known={affiliations}
        affiliates={affiliates.filter((one) => !those.includes(one))}
        headings={headings}
        // Of no use until there is somebody it is for.
        within={isFixed(handbook, 'pnp/changes') || (affiliates.length === 0 && within === null) ? undefined : within}
        action={saveAffiliates.bind(null, place, draft.id)}
      />
      {affiliates.length > 0 ? (
        <Section title={<LocaleDrafts.Bindings />}>
          <Note>
            <LocaleDrafts.BindingsNote />
          </Note>
          {bindings.length > 0 ? <BindingItems handbook={handbook} bindings={bindings} from={`/drafts/${draft.id}`} /> : null}
          <StartBinding
            key={bindings.length}
            whos={whomToBind(handbook, (name) => each.replace('%', name))}
            documents={documentsToBind(handbook)}
            action={startBinding.bind(null, place, draft.id, await Locale.Affiliates.text())}
          />
        </Section>
      ) : null}
    </Page>
  )
}
