import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { mayComment, partsOf } from '@fairgarden/procedure/lib/comments'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { href } from '@fairgarden/procedure/lib/href'
import { keptOf, lineAt, namesOfLines } from '@fairgarden/procedure/lib/lines'
import { lineId, reachesOf } from '@fairgarden/procedure/lib/reaches'
import { Quoted } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Comments'
import { CommentForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Commenting'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { changedInWords } from '@fairgarden/procedure/lib/ui/Changes'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import { leaveComment } from '../../../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.CommentPage.text() }
}

/** To comment on one line of what a draft changes, for somebody whose JavaScript does not open the form under it. Where it has gone since, or there is nothing they may say, it is what the draft changes that they are shown. */
export default async function CommentPage({ params }: { params: Promise<DraftParams & { line: string[] }> }) {
  const address = (await params).line.map(decodeURIComponent)
  const { draft, place, standing } = await draftOf(params, `/changes/${address.join('/')}`)
  const at = mayComment(standing, draft) ? lineAt(await partsOf(draft), address) : undefined
  if (!at) redirect(href(`/drafts/${draft.id}#changes`, place))
  const { part, index } = at
  const { path, title } = part
  return (
    <Page trail={trailOf(draft, { label: <LocaleDrafts.TabChanges />, href: `/drafts/${draft.id}#${lineId(path, index)}` })} title={<LocaleDrafts.CommentPage />} lede={<LocaleDrafts.CommentPageOn part={await changedInWords(path, title)} />}>
      <Quoted lines={keptOf(part, index, index)} />
      <CommentForm action={leaveComment.bind(null, place, draft.id)} path={path} first={index} reaches={reachesOf(namesOfLines(part), index)} />
    </Page>
  )
}
