import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { Contents, ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { BoundHere, FollowedSince } from '@fairgarden/procedure/lib/ui/Followed'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { WaitingNotice } from '@fairgarden/procedure/lib/ui/Waiting'

type Props = { params: Promise<{ tenant: string; locale: string; parent: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** The policies and procedures of an organization that this one follows, as this site has them. */
export default async function ParentProceduresPage({ params }: Props) {
  const { site, parent, from } = await followedOf(params, '/procedures')
  const { handbook, name } = parent
  const { organization } = (await inForce(site.tenant)).handbook
  return (
    <Page
      eyebrow={<Locale.FromParent name={name} />}
      title={<Locale.PoliciesAndProceduresOf organization={name} />}
      lede={<FollowedSince parent={parent} />}
    >
      <WaitingNotice parent={parent} organization={organization} now={new Date()} />
      <BoundHere parent={parent} />
      {handbook.pnp.chapters.length > 0 ? (
        <>
          <Contents handbook={handbook} document="procedures" />
          {/* Who else is affiliated with it is not known here, and what this group is to it is said above. */}
          <ProceduresDocument handbook={{ ...handbook, affiliates: {} }} hrefOf={(kind, id) => `${from}/${kind}/${id}`} />
        </>
      ) : (
        <Note>
          <Locale.ProceduresEmpty />
        </Note>
      )}
    </Page>
  )
}
