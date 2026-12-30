import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { AgentSteps } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AgentSteps'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.AgentImport.text() }
}

/** Bringing in what a group has on paper, with an AI agent: as rules that can be asked, and not only as words. */
export default async function AgentImportPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, standing, draft } = await draftOf({ params, searchParams }, '/agent/import', { editing: true })
  return (
    <Page trail={trailOf(draft, { label: <LocaleDrafts.Agent />, href: `/drafts/${draft.id}/agent` })} title={<LocaleDrafts.AgentImport />} lede={<LocaleDrafts.AgentImportLede />}>
      <AgentSteps place={place} draft={draft} person={standing.sub} prompt={`/drafts/${draft.id}/agent/import/prompt`} copied={<LocaleDrafts.AgentImportCopied />} note={<LocaleDrafts.AgentImportNote />} talk={<LocaleDrafts.AgentImportStep />}>
        <LocaleDrafts.AgentImportStepNote />
      </AgentSteps>
    </Page>
  )
}
