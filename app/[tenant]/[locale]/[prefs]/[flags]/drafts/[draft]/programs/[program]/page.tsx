import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { NewProcedure } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'
import { ProgramForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ProgramForm'
import { saveProgram, writeProcedure } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { programIn } from '@fairgarden/procedure/lib/forms/outline'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { keeperOf, templateOf } from '@fairgarden/procedure/lib/handbook/programs'
import { Link } from '@fairgarden/procedure/lib/link'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'
import { LocaleDrafts as LocaleDraft } from '../../_locales'

type Props = PageProps<DraftParams & { program: string }>

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { program } = await params
  const { handbook } = await editorOf({ params, searchParams }, `/programs/${encodeURIComponent(program)}`)
  return { title: handbook.pnp.chapters.find(({ id }) => id === program)?.title || (await Locale.Programs.text()) }
}

/** One program in a draft: its questions to answer again, each thing it runs by, who runs it, and ending it. */
export default async function DraftProgramPage({ params, searchParams }: Props) {
  const { program: id } = await params
  const { place, draft, handbook } = await editorOf({ params, searchParams }, `/programs/${encodeURIComponent(id)}`)
  const chapter = handbook.pnp.chapters.find((candidate) => candidate.id === id && candidate.program)
  if (!chapter || isFixed(handbook, { kind: 'chapters', id })) notFound()
  const at = `/drafts/${draft.id}`
  const [template, keeper] = [templateOf(handbook, chapter), keeperOf(handbook, chapter)]
  const action = saveProgram.bind(null, place, draft.id, id)
  return (
    <Page trail={trailOf(draft)} title={chapter.title} lede={keeper ? <Locale.ProgramRunBy committee={keeper} /> : <Locale.ProgramRunByNobody />}>
      <Prose>{chapter.intro}</Prose>
      {template ? (
        <Stack row>
          <Button variant="solid" render={<Link href={`${at}/starters/${template.id}`} />} nativeButton={false}>
            <LocaleDraft.ProgramAnswers />
          </Button>
        </Stack>
      ) : null}
      <Section title={<LocaleDraft.ProgramRunsBy />}>
        <Items>
          {chapter.policies.map((policy) => (Object.hasOwn(handbook.policies, policy) ? <Item key={policy} href={`${at}/policies/${policy}`} title={handbook.policies[policy].title || policy} /> : null))}
          {chapter.procedures.map((procedure) => (Object.hasOwn(handbook.procedures, procedure) ? <Item key={procedure} href={`${at}/procedures/${procedure}`} title={handbook.procedures[procedure].title || procedure} /> : null))}
        </Items>
      </Section>
      <Folds>
        <Fold value="about" title={<LocaleDraft.ProgramAbout />} note={<LocaleDraft.ProgramAboutNote />}>
          <ProgramForm action={action} seen={digestOf(programIn(handbook, id))} program={chapter} committees={Object.values(handbook.committees)} />
        </Fold>
        <Fold value="more" title={<LocaleDraft.ProgramMore />} note={<LocaleDraft.ProgramMoreNote />}>
          <NewProcedure action={writeProcedure.bind(null, place, draft.id, chapter.title)} chapters={[{ value: chapter.id, label: chapter.title }]} />
        </Fold>
        <Fold value="end" title={<LocaleDraft.ProgramEnd />} note={<LocaleDraft.ProgramEndNote />}>
          <Note>
            <LocaleDraft.ProgramEndAbout />
          </Note>
          <OneButton
            action={action}
            intent="end"
            destructive
            icon="delete"
            confirm={{ title: <LocaleDraft.DeleteAsk title={chapter.title} />, about: <LocaleDraft.DeleteAbout />, yes: <LocaleDraft.ProgramEndButton title={chapter.title} />, no: <LocaleDraft.DeleteKeep /> }}
          >
            <LocaleDraft.ProgramEndButton title={chapter.title} />
          </OneButton>
        </Fold>
      </Folds>
    </Page>
  )
}
