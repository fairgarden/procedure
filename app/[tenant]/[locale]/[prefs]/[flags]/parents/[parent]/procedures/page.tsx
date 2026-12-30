import type { Metadata } from 'next'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { followedOf } from '@fairgarden/procedure/lib/followed-page'
import { ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { BoundHere, FollowedSince } from '@fairgarden/procedure/lib/ui/Followed'
import { Note, Page } from '@fairgarden/procedure/lib/ui/Page'
import { WaitingNotice } from '@fairgarden/procedure/lib/ui/Waiting'
import type { PageProps } from '@fairgarden/procedure/lib/viewer'

type Props = PageProps<{ parent: string }>

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/** The policies and procedures of an organization that this one follows, as this site has them. */
export default async function ParentProceduresPage({ params, searchParams }: Props) {
  const { site, parent, from } = await followedOf({ params, searchParams }, '/procedures')
  const { handbook, name } = parent
  const { organization } = (await inForce(site.tenant)).handbook
  return (
    <Page
      title={<Locale.PoliciesAndProceduresOf organization={name} />}
      lede={<FollowedSince parent={parent} />}
    >
      <WaitingNotice parent={parent} organization={organization} now={new Date()} />
      <BoundHere parent={parent} />
      {handbook.pnp.chapters.length > 0 ? (
        // Who else is affiliated with it is not known here, and what this group is to it is said above.
        <ProceduresDocument handbook={{ ...handbook, affiliates: {} }} hrefOf={(kind, id) => `${from}/${kind}/${id}`} theirs={name} />
      ) : (
        <Note>
          <Locale.ProceduresEmpty />
        </Note>
      )}
    </Page>
  )
}
