import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { AgentSteps } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AgentSteps'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { PromptButtons } from '@fairgarden/procedure/lib/ui/PromptButtons'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.Agent.text() }
}

/**
 * Working on a draft with whatever AI agent somebody uses. Nothing here talks
 * to one: they take it a prompt, and bring back what it gives them. Somebody
 * who can only read the draft can ask about it the same way.
 */
export default async function AgentPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, standing, draft, editable } = await draftOf({ params, searchParams }, '/agent')
  const at = `/drafts/${draft.id}/agent`
  const asking = <PromptButtons from={href(`${at}/questions`, place)} copied={<Locale.PromptCopiedAsk />} />
  if (!editable) {
    return (
      <Page trail={trailOf(draft)} title={<LocaleDrafts.AgentAsk />} lede={<LocaleDrafts.AgentAskLede />}>
        {asking}
      </Page>
    )
  }
  return (
    <Page trail={trailOf(draft)} title={<LocaleDrafts.Agent />} lede={<LocaleDrafts.AgentLede />}>
      <Note>
        <LocaleDrafts.AgentHave />{' '}
        <Link href={`${at}/import`}>
          <LocaleDrafts.AgentHaveLink />
        </Link>
      </Note>
      <Note>
        <LocaleDrafts.AgentDisagree />{' '}
        <Link href={`${at}/review`}>
          <LocaleDrafts.AgentDisagreeLink />
        </Link>
      </Note>
      <AgentSteps place={place} draft={draft} person={standing.sub} prompt={`${at}/prompt`} copied={<LocaleDrafts.AgentCopied />} talk={<LocaleDrafts.AgentStepTalk />}>
        <LocaleDrafts.AgentStepTalkNote />
      </AgentSteps>
      <Folded title={<LocaleDrafts.AgentOnlyAsk />}>
        <p>
          <LocaleDrafts.AgentAskLede />
        </p>
        {asking}
      </Folded>
    </Page>
  )
}
