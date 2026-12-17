import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { BOARD, EXECUTIVE, groupName, MEMBERSHIP, OFFICERS, type KnownGroups } from '@fairgarden/procedure/lib/groups'

/** One that is gone is still named where it did something, by what it was kept under. */
const named = (group: string, known: KnownGroups) => groupName(group, known) ?? group.slice(group.indexOf(':') + 1)

/** What a group is called. */
export function GroupName({ group, known }: { group: string; known: KnownGroups }) {
  if (group === MEMBERSHIP) return <LocaleDrafts.GroupMembership />
  if (group === OFFICERS) return <LocaleDrafts.GroupOfficers />
  if (group === EXECUTIVE && !known.executive?.name) return <LocaleDrafts.GroupExecutive />
  return named(group, known)
}

/** The same, as it goes in the middle of a sentence. */
export const groupInSentence = async (group: string, known: KnownGroups): Promise<string> => {
  if (group === MEMBERSHIP) return LocaleDrafts.GroupMembershipInSentence.text()
  if (group === OFFICERS) return LocaleDrafts.GroupOfficersInSentence.text()
  if (group === EXECUTIVE && !known.executive?.name) return LocaleDrafts.GroupExecutiveInSentence.text()
  return LocaleDrafts.GroupInSentence.text({ name: named(group, known) })
}

/** Every group a draft can be given to. */
export const groupsIn = ({ committees, adHoc, board, executive }: KnownGroups): string[] => [
  ...Object.keys(committees).map((id) => `committee:${id}`),
  ...adHoc.filter(({ endedAt }) => endedAt === null).map(({ id }) => `group:${id}`),
  OFFICERS,
  ...(board ? [BOARD] : []),
  ...(executive ? [EXECUTIVE] : []),
  MEMBERSHIP,
]
