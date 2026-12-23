import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { CopyButton } from './CopyButton'
import { Note, Stack } from './Page'

/** A prompt for an AI agent, to copy, or to have as a file where it is too long to paste. */
export function PromptButtons({
  from,
  copied,
  note = <Locale.PromptNote />,
}: {
  /** Where the prompt is: see `lib/prompts.ts`. */
  from: string
  /** What to do with it once it is copied. */
  copied: ReactNode
  /** What is in it, and who gets to see that. */
  note?: ReactNode
}) {
  return (
    <>
      <Stack row>
        <CopyButton from={from} copied={copied} solid>
          <Locale.CopyPrompt />
        </CopyButton>
        {/* A file rather than a page, so never `Link`, which would fetch it. */}
        <Button variant="text" icon="download" render={<a href={from} download />} nativeButton={false}>
          <Locale.DownloadPrompt />
        </Button>
      </Stack>
      <Note>{note}</Note>
    </>
  )
}
