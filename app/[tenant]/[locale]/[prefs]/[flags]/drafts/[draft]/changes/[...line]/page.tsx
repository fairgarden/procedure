import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { mayComment, partsOf } from '@fairgarden/procedure/lib/comments'
import { draftOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { href } from '@fairgarden/procedure/lib/href'
import { keptOf, lineAt, namesOfLines } from '@fairgarden/procedure/lib/lines'
import { keptBy, lineId, reachesOf } from '@fairgarden/procedure/lib/reaches'
import { CommentOnPage } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Commenting'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { changedInWords } from '@fairgarden/procedure/lib/ui/Changes'
import { Page } from '@fairgarden/procedure/lib/ui/Page'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'
import { leaveComment } from '../../../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.CommentPage.text() }
}

/** Whether the page is drawn to answer a form that was sent from it, which has what somebody wrote in it. */
const isAnswer = async () => (await headers()).get('content-type')?.startsWith('multipart/form-data') === true

/** To comment on one line of what a draft changes, for somebody whose JavaScript does not open the form under it. Where it has gone since, or there is nothing they may say, it is what the draft changes that they are shown: unless they have just written something, which they are not to lose for it. */
export default async function CommentPage({ params, searchParams }: PageProps<DraftParams & { line: string[] }>) {
  const address = (await params).line.map(decodeURIComponent)
  const { draft, place, standing } = await draftOf({ params, searchParams }, `/changes/${address.join('/')}`)
  const at = mayComment(standing, draft) ? lineAt(await partsOf(draft), address) : undefined
  if (!at && !(await isAnswer())) redirect(href(`/drafts/${draft.id}#changes`, place))
  const path = at?.part.path ?? `${address.slice(0, -1).join('/')}.json`
  return (
    <Page
      trail={trailOf(draft, { label: <LocaleDrafts.TabChanges />, href: `/drafts/${draft.id}#${at ? lineId(path, at.index) : 'changes'}` })}
      title={<LocaleDrafts.CommentPage />}
      lede={at ? <LocaleDrafts.CommentPageOn part={await changedInWords(path, at.part.title)} /> : undefined}
    >
      <CommentOnPage action={leaveComment.bind(null, place, draft.id)} keepAs={keptBy(`/drafts/${draft.id}/changes`)} path={path} shown={at && { first: at.index, lines: keptOf(at.part, at.index, at.index), reaches: reachesOf(namesOfLines(at.part), at.index) }} />
    </Page>
  )
}
