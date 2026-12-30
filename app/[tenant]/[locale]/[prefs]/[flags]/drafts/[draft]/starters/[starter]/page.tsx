import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { BasicForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BasicForm'
import { writeStarter } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { baseHandbook } from '@fairgarden/procedure/lib/drafts'
import { canonical } from '@fairgarden/procedure/lib/handbook/files'
import { inTheirWords } from '@fairgarden/procedure/lib/handbook/bodies'
import { BLANKS } from '@fairgarden/procedure/lib/handbook/blanks'
import { formFor, named, questionsIn } from '@fairgarden/procedure/lib/handbook/checklist'
import { WillBeRead } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadBy'
import { LeftOut } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/LeftOut'
import { readersWritten, STARTERS, writtenByStarter } from '@fairgarden/procedure/lib/handbook/starters'
import { compareOn } from '@fairgarden/procedure/lib/comparing'
import { whoThereIs } from '@fairgarden/procedure/lib/handbook/who'
import { Link } from '@fairgarden/procedure/lib/link'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { FindingList } from '@fairgarden/procedure/lib/ui/Inconsistencies'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts } from '../../../_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'

type Props = PageProps<DraftParams & { starter: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDraft.StartersTitle.text() }
}

/** One example, or a blank one to fill in: its questions, and what they wrote the last time. */
export default async function StarterPage({ params, searchParams }: Props) {
  const { starter: id } = await params
  const { site, place, draft, handbook } = await editorOf({ params, searchParams }, `/starters/${encodeURIComponent(id)}`)
  // In this group's own words, as it would be written.
  const blank = inTheirWords(handbook, BLANKS.find((candidate) => candidate.id === id))
  const example = STARTERS.find((candidate) => candidate.id === id)
  const starter = example && named(handbook, example)
  const form = starter && formFor(starter)
  const about = blank ?? (form ? starter : undefined)
  if (!about) notFound()
  const written = starter ? starter.procedures.filter((procedure) => Object.hasOwn(handbook.procedures, procedure.id)) : []
  // With what the answers brought: the usual ones do not write everything that it can.
  const rules = starter ? [...new Set([...starter.policies.map((policy) => policy.id), ...writtenByStarter(handbook, starter)])].filter((policy) => Object.hasOwn(handbook.policies, policy)) : []
  // Something it wrote does not go with the rest of the documents, such as what is in a month without a meeting: what becomes of it is asked again, in view.
  const findings = (await compareOn(site, handbook)).findings.filter((finding) => rules.includes(finding.in))
  // Done here only where this draft wrote it: something it is noted to have written is new, or other than the draft found it. One that was in force already is here to be changed, and whatever an answer leaves out is not missing.
  const base = await baseHandbook(draft)
  const done = Object.entries(handbook.written ?? {}).some(([path, note]) => {
    const before = base.written?.[path]
    return note.by === `starter:${id}` && (before === undefined || canonical(before) !== canonical(note))
  })
  const questions = (
    <BasicForm
      // Afresh once it is written: the answers are the ones it has now.
      key={`${written.length} ${done}`}
      questions={form ? questionsIn(handbook, form) : blank!.questions}
      currency={handbook.organization.currency}
      who={whoThereIs(handbook)}
      action={writeStarter.bind(null, place, draft.id, id)}
    />
  )
  // What there is of it, to open: under the word that it is done, or over the questions that change it.
  const writtenDown =
    written.length + rules.length > 0 ? (
      <Section title={<LocaleDrafts.ItemWritten />}>
        <Items>
          {written.map((procedure) => (
            <Item key={procedure.id} href={`/drafts/${draft.id}/procedures/${procedure.id}`} title={handbook.procedures[procedure.id].title} />
          ))}
          {rules.map((policy) => (
            <Item key={policy} href={`/drafts/${draft.id}/policies/${policy}`} title={handbook.policies[policy].title} />
          ))}
        </Items>
      </Section>
    ) : null
  return (
    <Page
      trail={trailOf(draft, { label: <LocaleDraft.StartersTitle />, href: `/drafts/${draft.id}/starters` })}
      title={about.title}
      lede={about.description}
    >
      {done ? (
        <>
          {/* It is done: where to go from here, before what it wrote and the questions that wrote it. */}
          <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleDraft.StarterDone title={about.title} />}>
            <Stack row>
              <Button variant="solid" icon="chevron_left" render={<Link href={`/drafts/${draft.id}`} />} nativeButton={false}>
                <LocaleDrafts.ItemBack />
              </Button>
              <Button icon="search" render={<Link href={`/drafts/${draft.id}/starters`} />} nativeButton={false}>
                <LocaleDraft.StarterAnother />
              </Button>
            </Stack>
          </Alert>
          {writtenDown}
          {findings.length > 0 ? (
            <Section title={<Locale.DisagreementsTitle />}>
              <FindingList findings={findings} handbook={handbook} />
            </Section>
          ) : null}
          <Section>
            <Folded title={<LocaleDrafts.ItemAgain />} open={findings.length > 0}>
              <Note>
                <LocaleDrafts.ItemAgainNote />
              </Note>
              {form ? <LeftOut handbook={handbook} form={form} questions={questionsIn(handbook, form)} /> : null}
              {questions}
            </Folded>
          </Section>
        </>
      ) : (
        <>
          {writtenDown}
          {starter ? <WillBeRead readers={readersWritten(starter.policies)} /> : null}
          {form ? <LeftOut handbook={handbook} form={form} questions={questionsIn(handbook, form)} /> : null}
          {questions}
        </>
      )}
    </Page>
  )
}
