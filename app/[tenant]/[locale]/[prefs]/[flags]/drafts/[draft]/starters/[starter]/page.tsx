import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BasicForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BasicForm'
import { writeStarter } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { inTheirWords } from '@fairgarden/procedure/lib/handbook/bodies'
import { BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { formFor, named, questionsIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { WillBeRead } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadBy'
import { LeftOut } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/LeftOut'
import { readersWritten, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { whoThereIs } from '@fairgarden/procedure/lib/handbook/who'
import { Link } from '@fairgarden/procedure/lib/link'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Page, Section } from '@fairgarden/procedure/lib/ui/Page'
import { LocaleDrafts } from '../../../_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'

type Props = { params: Promise<DraftParams & { starter: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDraft.StartersTitle.text() }
}

/** One example, or a blank one to fill in: its questions, and what they wrote the last time. */
export default async function StarterPage({ params }: Props) {
  const { starter: id } = await params
  const { place, draft, handbook } = await editorOf(params, `/starters/${encodeURIComponent(id)}`)
  // In this group's own words, as it would be written.
  const blank = inTheirWords(handbook, BLANKS.find((candidate) => candidate.id === id))
  const example = STARTERS.find((candidate) => candidate.id === id)
  const starter = example && named(handbook, example)
  const form = starter && formFor(starter)
  const about = blank ?? (form ? starter : undefined)
  if (!about) notFound()
  const written = starter ? starter.procedures.filter((procedure) => Object.hasOwn(handbook.procedures, procedure.id)) : []
  const rules = starter ? starter.policies.filter((policy) => Object.hasOwn(handbook.policies, policy.id)) : []
  return (
    <Page
      eyebrow={
        <Link href={`/drafts/${draft.id}/starters`}>
          <LocaleDraft.StartersTitle />
        </Link>
      }
      title={about.title}
      lede={about.description}
    >
      {written.length + rules.length > 0 ? (
        <Section title={<LocaleDrafts.ItemWritten />}>
          <Items>
            {written.map((procedure) => (
              <Item key={procedure.id} href={`/drafts/${draft.id}/procedures/${procedure.id}`} title={handbook.procedures[procedure.id].title} />
            ))}
            {rules.map((policy) => (
              <Item key={policy.id} href={`/drafts/${draft.id}/policies/${policy.id}`} title={handbook.policies[policy.id].title} />
            ))}
          </Items>
        </Section>
      ) : null}
      {starter ? <WillBeRead readers={readersWritten(starter.policies)} /> : null}
      {form ? <LeftOut handbook={handbook} form={form} questions={questionsIn(handbook, form)} /> : null}
      <BasicForm
        // Afresh once it is written: the answers are the ones it has now.
        key={written.length}
        questions={form ? questionsIn(handbook, form) : blank!.questions}
        currency={handbook.organization.currency}
        who={whoThereIs(handbook)}
        action={writeStarter.bind(null, place, draft.id, id)}
      />
    </Page>
  )
}
