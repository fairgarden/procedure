import { committeeRef, groupName, knownIn, type KnownGroups } from '@fairgarden/procedure/lib/groups'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook, Organization } from '@fairgarden/procedure/lib/handbook/model'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { GroupName } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Groups'
import { ItsDay } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ItsDay'
import { adHocGroupsOf, namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import type { Draft } from '@fairgarden/procedure/lib/schema'
import { DraftState } from '@fairgarden/procedure/lib/ui/DraftState'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'

/** What a list of drafts says of each: who started it, and who works on it. */
export const saidOf = async (tenant: string, handbook: Handbook, drafts: readonly Draft[]): Promise<{ names: Map<string, string>; known: KnownGroups }> => {
  const [names, adHoc] = await Promise.all([namesOf(tenant, drafts.map(({ author }) => author), await Locale.Unnamed.text()), adHocGroupsOf(tenant)])
  names.set(BY_REPOSITORY, await LocaleDrafts.AnUpdate.text())
  return { names, known: knownIn(handbook, adHoc) }
}

/** `level` is their titles': one below whatever they are listed under. */
export function DraftRows({ drafts, names, known, organization, level }: { drafts: Draft[]; names: Map<string, string>; known: KnownGroups; organization: Organization; level: 2 | 3 }) {
  return (
    <Rows>
      {drafts.map((draft) => (
        <Row
          key={draft.id}
          level={level}
          href={`/drafts/${draft.id}`}
          title={draft.title}
          meta={
            <>
              <DraftState state={draft.state} /> <ItsDay draft={draft} organization={organization} />
              <LocaleDrafts.ByAuthor name={names.get(draft.author) ?? draft.author} /> ·{' '}
              {draft.groups.map((group) => (
                <span key={group}>
                  <GroupName group={group} known={known} /> ·{' '}
                </span>
              ))}
              {draft.referrals.map(({ to }) => (
                <span key={to}>
                  <LocaleDrafts.ReferredTo committee={groupName(committeeRef(to), known) ?? to} /> ·{' '}
                </span>
              ))}
              <LocaleDrafts.Updated date={localTo(organization, draft.updatedAt)} />
            </>
          }
        >
          {draft.summary}
        </Row>
      ))}
    </Rows>
  )
}
