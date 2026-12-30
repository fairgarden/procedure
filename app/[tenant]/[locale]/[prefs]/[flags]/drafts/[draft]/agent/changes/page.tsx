import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { PasteReply, TakeReply } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AgentForms'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { ToFix } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Checks'
import { pasteReply, takeReply } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { tellAgent } from '@fairgarden/procedure/lib/agent/findings'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { href } from '@fairgarden/procedure/lib/href'
import { replyFor } from '@fairgarden/procedure/lib/replies'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { CopyButton } from '@fairgarden/procedure/lib/ui/CopyButton'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.AgentChanges.text() }
}

/**
 * What an agent gave back, beside the draft as it is now: tried out, and not
 * in it yet. Somebody looks it over, as they would what anybody else wrote for
 * them, and puts it in or does not.
 */
export default async function AgentChangesPage({ params, searchParams }: PageProps<DraftParams>) {
  const { place, standing, draft } = await draftOf({ params, searchParams }, '/agent/changes', { editing: true })
  const found = await replyFor(draft, standing.sub)
  if (!found) redirect(href(`/drafts/${draft.id}/agent`, place))
  const { reply, before, after, state, report, bare, findings, over } = found
  const ready = findings.length === 0
  return (
    <Page trail={trailOf(draft, { label: <LocaleDrafts.Agent />, href: `/drafts/${draft.id}/agent` })} title={<LocaleDrafts.AgentChanges />} lede={<LocaleDrafts.AgentChangesLede />}>
      {reply.summary ? (
        <Stack tight>
          <p>
            <strong>
              <LocaleDrafts.AgentSays />
            </strong>
          </p>
          <Prose>{reply.summary}</Prose>
        </Stack>
      ) : null}
      {ready ? (
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleDrafts.AgentReady />}>
          {report.examples.length > 0 ? <LocaleDrafts.AgentReadyNote count={report.examples.length} /> : null}
        </Alert>
      ) : (
        <>
          <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.AgentUnfinished />}>
            <LocaleDrafts.AgentUnfinishedNote />
          </Alert>
          <Stack row>
            <CopyButton text={tellAgent(findings)} copied={<Locale.AgentTellCopied />} solid>
              <Locale.AgentTell />
            </CopyButton>
          </Stack>
          <Folded title={<LocaleDrafts.AgentUnfinishedWhat />} open>
            <ToFix report={report} handbook={after} named />
            {bare.length > 0 ? (
              <ul className={styles.list}>
                {bare.map(({ file, title }) => (
                  <li key={`${file} ${title}`}>
                    <strong>{title}</strong> <LocaleDrafts.AgentOnlyText />
                  </li>
                ))}
              </ul>
            ) : null}
          </Folded>
          <Folded title={<LocaleDrafts.AgentPasteAgain />} open>
            <PasteReply action={pasteReply.bind(null, place, draft.id)} />
          </Folded>
        </>
      )}
      {over === undefined ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDrafts.AgentUnknownBase />}>
          <LocaleDrafts.AgentUnknownBaseNote />
        </Alert>
      ) : over.length > 0 ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.AgentOver />}>
          <LocaleDrafts.AgentOverNote />
          <ul>
            {over.map(({ path, title }) => (
              <li key={path}>{title}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <TakeReply action={takeReply.bind(null, place, draft.id, state)} ready={ready} />
      <Changes before={before} after={after} beforeLabel={<LocaleDrafts.AgentBefore />} afterLabel={<LocaleDrafts.AgentAfter />} nothing={<LocaleDrafts.ChangesNothing />} />
      {/* Again, where somebody has read to the end of it. */}
      <TakeReply action={takeReply.bind(null, place, draft.id, state)} ready={ready} />
    </Page>
  )
}
