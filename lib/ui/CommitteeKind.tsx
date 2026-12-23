import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { committeeKind } from '@fairgarden/procedure/lib/handbook/committee-names'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import type { Committee, Organization } from '@fairgarden/procedure/lib/handbook/model'

/** What kind of committee it is, by who created it: the bylaws, the members or the board; or a task force of one of those. */
export function CommitteeKind({ organization, committee }: { organization: Organization; committee: Committee }) {
  const voter = capitalize(votersOf(organization).one)
  const kind = committeeKind(organization, committee)
  return (
    <Badge variant="static">
      {kind === 'board' ? (
        committee.taskForce ? <Locale.KindBoardTaskForce /> : <Locale.KindBoard />
      ) : committee.taskForce ? (
        <Locale.KindMemberTaskForce voter={voter} />
      ) : kind === 'organization' ? (
        <Locale.KindOrganization />
      ) : (
        <Locale.KindMember voter={voter} />
      )}
    </Badge>
  )
}
