import type { Metadata } from 'next'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { AgentSteps } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AgentSteps'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.AgentReview.text() }
}

/** Finding where the documents disagree with themselves, with an AI agent: it changes none of their words, and notes what it finds for the group to settle. */
export default async function AgentReviewPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, standing, draft } = await draftOf({ params, searchParams }, '/agent/review', { editing: true })
  return (
    <Page trail={trailOf(draft, { label: <LocaleDrafts.Agent />, href: `/drafts/${draft.id}/agent` })} title={<LocaleDrafts.AgentReview />} lede={<LocaleDrafts.AgentReviewLede />}>
      <AgentSteps place={place} draft={draft} person={standing.sub} prompt={`/drafts/${draft.id}/agent/review/prompt`} copied={<LocaleDrafts.AgentReviewCopied />} note={<LocaleDrafts.AgentReviewNote />} talk={<LocaleDrafts.AgentReviewStep />}>
        <LocaleDrafts.AgentReviewStepNote />
      </AgentSteps>
    </Page>
  )
}
