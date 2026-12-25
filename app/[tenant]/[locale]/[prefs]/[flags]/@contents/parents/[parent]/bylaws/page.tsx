import { findFollowed } from '@fairgarden/procedure/lib/followed-page'
import { followedHere } from '@fairgarden/procedure/lib/reading'
import { Contents } from '@fairgarden/procedure/lib/ui/Contents'
import { contentsOf } from '@fairgarden/procedure/lib/ui/contents-of'
import { viewerOf } from '@fairgarden/procedure/lib/viewer'

/** The contents of the bylaws of an organization that this one follows, beside them. */
export default async function ParentBylawsContents({ params }: { params: Promise<{ tenant: string; parent: string }> }) {
  const { tenant, parent: id } = await params
  const { site, session } = await viewerOf(tenant)
  const parent = session && findFollowed((await followedHere(site)).organizations, id)
  return parent ? <Contents {...await contentsOf(parent.handbook, 'bylaws')} /> : null
}
