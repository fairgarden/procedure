import { Alert } from '@fairgarden/design/feedback/alert'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { hasOwnAdditions } from '@fairgarden/procedure/lib/handbook/repository'
import { Note } from './Page'
import { PublicBadge } from './PublicBadge'

/**
 * What an organization keeps in its repository reads as anything else in
 * force does. These say where it is kept, for whoever would change it.
 */

/** That it is the repository's, which says that it is public where that is; and what that means, pressed. */
export function RepositoryBadge({ handbook: { repository } }: { handbook: Pick<Handbook, 'repository'> }) {
  return <PublicBadge isPublic={repository?.public === true} changeable={repository?.changeable === true} url={repository?.url} />
}

/** The badge once, over documents that are the repository's from end to end: where some of it was adopted here, each part says so itself. */
export const wholeBadge = (handbook: Handbook) => (handbook.repository && !hasOwnAdditions(handbook) ? <RepositoryBadge handbook={handbook} /> : undefined)

/** Where it is changed, since that is not here, with a link there if the repository says where it is. */
export function ChangedThere({ handbook }: { handbook: Pick<Handbook, 'repository'> }) {
  const url = handbook.repository?.url
  return (
    <>
      <Locale.InRepositoryNote />
      {url ? (
        <>
          {' '}
          <TextLink href={url} rel="noreferrer">
            <Locale.InRepositorySee />
          </TextLink>
        </>
      ) : null}
    </>
  )
}

/** Nothing to say where it is changed here, as anything else is: the badge says where it is kept. */
export function RepositoryNote({ handbook }: { handbook: Pick<Handbook, 'repository'> }) {
  if (handbook.repository?.changeable) return null
  return (
    <Note>
      <ChangedThere handbook={handbook} />
    </Note>
  )
}

/** Over something of the repository's where one's own would be changed. */
export function RepositoryAlert({ handbook }: { handbook: Pick<Handbook, 'repository'> }) {
  return (
    <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<Locale.InRepository />}>
      <ChangedThere handbook={handbook} />
    </Alert>
  )
}
