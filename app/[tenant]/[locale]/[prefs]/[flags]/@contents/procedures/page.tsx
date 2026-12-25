import { inForceHere } from '@fairgarden/procedure/lib/reading'
import { Contents } from '@fairgarden/procedure/lib/ui/Contents'
import { contentsOf } from '@fairgarden/procedure/lib/ui/contents-of'
import { viewerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

/** The contents of the policies and procedures in force, beside them. Who may read them is the page's to say: nobody else is given their headings. */
export default async function ProceduresContents({ params }: PageProps) {
  const { site, session } = await viewerOf((await params).tenant)
  return session ? <Contents {...await contentsOf((await inForceHere(site.tenant)).handbook, 'procedures')} /> : null
}
