import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { saveProcedure } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { inRepository, onlyThere } from '@fairgarden/procedure/lib/handbook/repository'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf, inOrder } from '@fairgarden/procedure/lib/handbook/placement'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { ProcedureSteps } from '@fairgarden/procedure/lib/ui/Documents'
import { askedFor } from '@fairgarden/procedure/lib/handbook/checklist'
import { AskedBefore } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AskedBefore'
import { BackToDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BackToDraft'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { RepositoryAlert, RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Problems } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Problems'
import { ProcedureEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ProcedureEditor'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Reads } from '@fairgarden/procedure/lib/ui/Reads'

type Props = { params: Promise<DraftParams & { procedure: string }>; searchParams: Promise<{ from?: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.EditProcedure.text() }
}

/** "The secretary", for every position, and whatever parts the steps of any procedure have: the same one is then said the same way. */
const rolesIn = ({ positions, committees, procedures }: Handbook): string[] => [
  ...new Set([
    ...Object.values(positions).map(({ title }) => `The ${title.charAt(0).toLowerCase()}${title.slice(1)}`),
    ...Object.values(committees).map(({ name }) => `The ${name}`),
    ...Object.values(procedures).flatMap(({ steps }) => steps.map(({ actor }) => actor)),
  ]),
].filter(Boolean)

/** Writing a procedure, with how it will read beside it. */
export default async function ProcedureEditorPage({ params, searchParams }: Props) {
  const { procedure: id } = await params
  const { place, draft, handbook } = await editorOf(params, `/procedures/${encodeURIComponent(id)}`)
  if (!Object.hasOwn(handbook.procedures, id)) notFound()
  const procedure = handbook.procedures[id]
  const problems = problemsIn(handbook).filter(({ about }) => about.kind === 'procedure' && about.id === id)
  const action = saveProcedure.bind(null, place, draft.id, id)
  if (onlyThere(handbook, { kind: 'procedures', id })) {
    return (
      <Page eyebrow={<BackToDraft draft={draft} />} title={procedure.title}>
        <RepositoryAlert handbook={handbook} />
        <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} />
      </Page>
    )
  }
  const holder = holderOf(handbook, { kind: 'procedures', id })
  if (holder) {
    return (
      <Page eyebrow={<BackToDraft draft={draft} />} title={procedure.title}>
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDrafts.HeldTitle name={holder.name} />}>
          <LocaleDrafts.HeldNote />
        </Alert>
        <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} />
      </Page>
    )
  }
  // One that says something already is read first; one that is being written opens with the editor.
  const simple = procedure.steps.length > 0 && !(await searchParams).from
  const wrong =
    problems.length > 0 ? (
      <Section title={<LocaleDrafts.ToFix />}>
        <Problems problems={problems} handbook={handbook} />
      </Section>
    ) : null
  const reads = <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} hrefOf={(kind, thing) => `/drafts/${draft.id}/${kind}/${thing}`} />
  return (
    <Page
      wide
      eyebrow={
        <>
          <BackToDraft draft={draft} /> {inRepository(handbook, { kind: 'procedures', id }) ? <RepositoryBadge handbook={handbook} /> : null}
        </>
      }
      title={procedure.title || <LocaleDrafts.EditProcedure />}
    >
      <AskedBefore draft={draft.id} at={askedFor(handbook, 'procedures', id)} />
      {simple ? (
        <>
          <Stack tight>{reads}</Stack>
          {wrong}
        </>
      ) : null}
      <Folds open={simple ? [] : ['write']}>
        <Fold value="write" title={simple ? <LocaleDrafts.ChangeSteps /> : <LocaleDrafts.Steps />} note={simple ? <LocaleDrafts.ChangeStepsNote /> : undefined}>
          <Reads
            title={<LocaleDrafts.HowItReads />}
            reads={
              <>
                {reads}
                {simple ? null : wrong}
              </>
            }
          >
            <ProcedureEditor
              procedure={procedure}
              policies={inOrder(handbook, 'policies').map(({ id: policy, title, kind }) => ({ id: policy, title, kind }))}
              roles={rolesIn(handbook)}
              draft={draft.id}
              action={action}
              seen={digestOf(procedure)}
            />
          </Reads>
        </Fold>
      </Folds>
      <Section>
        <OneButton action={action} intent="delete" destructive>
          <LocaleDrafts.DeleteProcedure />
        </OneButton>
      </Section>
    </Page>
  )
}
