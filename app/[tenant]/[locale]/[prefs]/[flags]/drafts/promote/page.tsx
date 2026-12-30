import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { promoteDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { DRAFTS } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { adoptionsOf, canPromote, draftsOf } from '@fairgarden/procedure/lib/drafts'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Promote.text() }
}

/** Drafts put into force with one button, to try things out locally. There is no such page anywhere else. */
export default async function PromotePage({ params, searchParams }: PageProps) {
  if (!canPromote()) notFound()
  const { site, place } = await readerOf({ params, searchParams }, '/drafts/promote')
  const [drafts, adoptions] = await Promise.all([draftsOf(site.tenant), adoptionsOf(site.tenant, { limit: 10 })])
  return (
    <Page trail={[DRAFTS]} title={<LocaleDrafts.Promote />} lede={<LocaleDrafts.PromoteLede />}>
      {drafts.length > 0 ? (
        <Items>
          {drafts.map((draft) => (
            <Item
              key={draft.id}
              href={`/drafts/${draft.id}`}
              title={draft.title}
              meta={
                <>
                  <DraftState state={draft.state} /> {draft.working ? <LocaleDrafts.PromoteUnsaved /> : null}
                </>
              }
              action={
                <OneButton action={promoteDraft.bind(null, place, draft.id)} intent="promote" small>
                  <LocaleDrafts.PromoteButton />
                </OneButton>
              }
            />
          ))}
        </Items>
      ) : (
        <Note>
          <LocaleDrafts.NoDrafts />
        </Note>
      )}
      {adoptions.length > 0 ? (
        <Section title={<LocaleDrafts.Promoted />}>
          <Items>
            {adoptions.map(({ number, title }) => (
              <Item key={number} href={`/versions/${number}`} title={<LocaleDrafts.PromotedVersion number={number} title={title} />} />
            ))}
          </Items>
        </Section>
      ) : null}
    </Page>
  )
}
