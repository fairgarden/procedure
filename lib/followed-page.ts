import { notFound } from 'next/navigation'
import type { Place } from './href.ts'
import { followedBy, type FollowedOrganization } from './parents.ts'
import type { Session } from './session.ts'
import type { Standing } from './people.ts'
import type { Site } from './site.ts'
import { readerOf } from './viewer.ts'

/** The documents of an organization that this one follows, as a page of them is asked for. Not found, for one it does not. */
export const followedOf = async (
  params: Promise<{ tenant: string; locale: string; parent: string }>,
  page: string
): Promise<{ site: Site; place: Place; session: Session; standing: Standing; parent: FollowedOrganization; from: string }> => {
  const { parent: id } = await params
  const { site, place, session, standing } = await readerOf(params, `/parents/${encodeURIComponent(id)}${page}`)
  const { organizations } = await followedBy(site)
  const parent = organizations.find((organization) => organization.id === id) ?? notFound()
  return { site, place, session, standing, parent, from: `/parents/${parent.id}` }
}
