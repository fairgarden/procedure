import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { pasteReply } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { hasReply } from '@fairgarden/procedure/lib/replies'
import type { Draft } from '@fairgarden/procedure/lib/schema'
import { Section } from '@fairgarden/procedure/lib/ui/Page'
import { PromptButtons } from '@fairgarden/procedure/lib/ui/PromptButtons'
import { PasteReply } from './AgentForms'

/** There and back: a prompt to take to an AI agent, what to do with it there, and where what it gives somebody goes. */
export async function AgentSteps({
  place,
  draft,
  person,
  prompt,
  copied,
  note,
  talk,
  children,
}: {
  place: Place
  draft: Draft
  person: string
  /** Where the prompt is. */
  prompt: string
  copied: ReactNode
  note?: ReactNode
  /** What the step in the middle is called, and how it goes. */
  talk: ReactNode
  children: ReactNode
}) {
  return (
    <>
      {(await hasReply(draft, person)) ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDrafts.AgentWaiting />}>
          <Link href={`/drafts/${draft.id}/agent/changes`}>
            <LocaleDrafts.AgentWaitingLook />
          </Link>
        </Alert>
      ) : null}
      <Section title={<LocaleDrafts.AgentStepCopy />}>
        <PromptButtons from={href(prompt, place)} copied={copied} note={note} />
      </Section>
      <Section title={talk}>
        <p>{children}</p>
      </Section>
      <Section title={<LocaleDrafts.AgentStepPaste />}>
        <PasteReply action={pasteReply.bind(null, place, draft.id)} />
      </Section>
    </>
  )
}
