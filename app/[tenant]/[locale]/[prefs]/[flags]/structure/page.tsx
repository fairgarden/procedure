import { Button } from '@fairgarden/design/actions/button'
import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/documents'
import { adHocRef } from '@fairgarden/procedure/lib/groups'
import { WHO_DOES_WHAT } from '@fairgarden/procedure/lib/handbook/authority'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { askPolicy } from '../policies/actions'
import { Link } from '@fairgarden/procedure/lib/link'
import { TryPolicy } from '@fairgarden/procedure/lib/ui/TryPolicy'
import { LEADING_BASIC } from '@fairgarden/procedure/lib/handbook/basics/board'
import { OFFICERS_BASIC } from '@fairgarden/procedure/lib/handbook/basics/officers'
import { boardName, hasBoard, hasExecutive } from '@fairgarden/procedure/lib/handbook/bodies'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { COMMITTEE_KINDS, committeeKind, JOINING_SAID } from '@fairgarden/procedure/lib/handbook/committee-names'
import { YOUR_COMMITTEES } from '@fairgarden/procedure/lib/handbook/limits'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { meetsSaid } from '@fairgarden/procedure/lib/handbook/regular-days'
import type { Committee, Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { positionsOn, rolesThereAre } from '@fairgarden/procedure/lib/handbook/positions'
import { adHocGroupsOf, advisorsOf, type AdHocGroup } from '@fairgarden/procedure/lib/people'
import { Affiliates, hasAffiliates } from '@fairgarden/procedure/lib/ui/Affiliates'
import { Handles } from '@fairgarden/procedure/lib/ui/Handles'
import { CommitteeKind } from '@fairgarden/procedure/lib/ui/CommitteeKind'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { EndGroup, EndTaskForce, NewGroup } from '@fairgarden/procedure/lib/ui/NewGroup'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Positions } from '@fairgarden/procedure/lib/ui/Positions'
import styles from '@fairgarden/procedure/lib/ui/positions.module.css'
import { wholeTimes } from '@fairgarden/procedure/lib/ui/whole-times'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { startFinishing, type EditorAction } from '../drafts/actions'
import { finishGroup, startGroup } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Structure.text() }
}

/** A committee, or a task force, as the documents have it. */
function OneCommittee({ handbook, committee, children }: { handbook: Handbook; committee: Committee; children?: ReactNode }) {
  const { id, name, purpose, reportsBy, joining, meets } = committee
  const chapters = handbook.pnp.chapters.filter(({ owner }) => owner === id).map(({ title }) => title)
  return (
    <Stack tight>
      <h3 className={type.typeSubhead}>
        {name} <CommitteeKind organization={handbook.organization} committee={committee} />
      </h3>
      <Prose>{purpose}</Prose>
      <Handles committee={committee} />
      {/* What somebody who thinks of joining it asks first: how, and when it meets. */}
      {joining || meets ? (
        <p>
          {joining ? JOINING_SAID[joining] : null} {meets ? wholeTimes(meetsSaid(meets)) : null}
        </p>
      ) : null}
      {reportsBy ? (
        <Note>
          <Locale.ReportsBy date={localTo({}, new Date(reportsBy))} />
        </Note>
      ) : null}
      {chapters.length > 0 ? (
        <Note>
          <Locale.LooksAfter chapters={chapters.join(', ')} />
        </Note>
      ) : null}
      <Positions positions={positionsOn(handbook, `committee:${id}`)} />
      {children}
    </Stack>
  )
}

/** A group that is in no document. */
function OneGroup({ group: { name, purpose }, end }: { group: AdHocGroup; end?: EditorAction }) {
  return (
    <Stack tight>
      <h3 className={type.typeSubhead}>{name}</h3>
      <Prose>{purpose ?? undefined}</Prose>
      {end ? <EndGroup action={end} /> : null}
    </Stack>
  )
}

/**
 * The positions there are and the bodies they sit on: what an organization is
 * made of, whoever is in it. Nobody is named here but whoever is looking, who
 * is told what they hold.
 */
export default async function StructurePage({ params, searchParams }: PageProps) {
  const { site, place, standing } = await readerOf({ params, searchParams }, '/structure')
  const [{ adoption, handbook }, groups, advisors] = await Promise.all([inForce(site.tenant), adHocGroupsOf(site.tenant), advisorsOf(site.tenant)])
  const { organization, committees } = handbook
  const officers = positionsOn(handbook, 'officers')
  const whose = adoption && simulationOf(handbook, WHO_DOES_WHAT)
  const [board, executive] = [positionsOn(handbook, 'board'), positionsOn(handbook, 'executive')]
  const direct = board.filter(({ on }) => on.includes('officers')).map(({ title }) => title)
  const [before, working] = (['task_force', 'working_group'] as const).map((kind) => groups.filter((group) => group.kind === kind && group.endedAt === null))
  const ends = (id: string) => standing.officer || standing.groups.includes(adHocRef(id))
  const withBoard = hasBoard(organization) && !organization.boardRun
  const kinds = Object.values(committees).map((committee) => ({ committee, kind: COMMITTEE_KINDS.indexOf(committeeKind(organization, committee)) })).sort((one, other) => one.kind - other.kind)
  const standingOnes = kinds.flatMap(({ committee }) => (committee.taskForce ? [] : [committee]))
  const taskForces = await Promise.all(kinds.flatMap(({ committee }) => (committee.taskForce ? [committee] : [])).map(async (committee) => ({ committee, title: await Locale.TaskForceDoneTitle.text({ name: committee.name }) })))
  const unnamed = await Locale.Unnamed.text()
  // What whoever is looking is here: the positions they hold, the committees they are on besides, and an officer where no position says so.
  const list = new Intl.ListFormat(place.locale)
  const holds = standing.positions.map(({ title }) => title)
  const sitsOn = standing.committees.flatMap((id) => (standing.positions.some(({ on }) => on.includes(`committee:${id}`)) ? [] : (committees[id]?.name ?? [])))
  const officer = standing.officer && !standing.positions.some(({ on }) => on.includes('officers'))

  const known = rolesThereAre(handbook, [...before, ...working])
  const none = (item: string) => (
    <Note>
      <Locale.NoPositions />{' '}
      {standing.drafts ? (
        <Link href={`/drafts/new/${item}`}>
          <Locale.NoPositionsAdd />
        </Link>
      ) : null}
    </Note>
  )

  return (
    <Page title={<Locale.Structure />} lede={<Locale.StructureLede />}>
      <p>
        {holds.length > 0 ? <Locale.YouHold positions={list.format(holds)} /> : null} {officer ? <Locale.YouAreOfficer /> : null} {sitsOn.length > 0 ? <Locale.YouSitOn committees={list.format(sitsOn)} /> : null}
        {holds.length + sitsOn.length > 0 || officer ? null : standing.advisor ? <Locale.YouAdvise /> : <Locale.YouHoldNothing />}
      </p>

      <Section title={<Locale.Officers />}>
        <Note>
          <Locale.OfficersNote />
        </Note>
        {officers.length > 0 ? (
          <Positions positions={officers} />
        ) : (
          none(OFFICERS_BASIC.id)
        )}
      </Section>

      {hasBoard(organization) ? (
        <Section title={boardName(organization)}>
          <Note>
            <Locale.BoardNote />
          </Note>
          {board.length > 0 ? (
            <>
              {/* The officers are told of above: here it is only that they are on it. */}
              <Positions positions={board.filter(({ on }) => !on.includes('officers'))} />
              {direct.length > 0 ? (
                <p>
                  <Locale.AlsoOn positions={direct.join(', ')} />
                </p>
              ) : null}
            </>
          ) : (
            none(LEADING_BASIC.id)
          )}
        </Section>
      ) : null}

      {hasExecutive(organization) ? (
        <Section title={organization.executive ?? <Locale.ExecutiveCommittee />}>
          <Note>{hasBoard(organization) ? <Locale.ExecutiveOfBoardNote /> : <Locale.ExecutiveNote />}</Note>
          {executive.length > 0 ? (
            <p>{executive.map(({ title }) => title).join(', ')}</p>
          ) : (
            none(LEADING_BASIC.id)
          )}
        </Section>
      ) : null}

      <Section title={<Locale.Committees />}>
        <Note>
          <Locale.CommitteesNote /> {withBoard ? <Locale.KindsWithBoardNote voter={votersOf(organization).one} voters={votersOf(organization).many} /> : organization.boardRun ? null : <Locale.KindsNote voters={votersOf(organization).many} />}
        </Note>
        {standingOnes.length === 0 ? (
          <Note>
            <Locale.NoCommittees />{' '}
            {standing.drafts ? (
              <Link href={`/drafts/new/${YOUR_COMMITTEES}`}>
                <Locale.NoPositionsAdd />
              </Link>
            ) : null}
          </Note>
        ) : null}
        {standingOnes.map((committee) => (
          <OneCommittee key={committee.id} handbook={handbook} committee={committee} />
        ))}
      </Section>

      <Section title={<Locale.TaskForces />}>
        <Note>{withBoard ? <Locale.TaskForcesWithBoardNote voters={votersOf(organization).many} /> : <Locale.TaskForcesNote voters={votersOf(organization).many} />}</Note>
        {taskForces.length + before.length === 0 ? (
          <Note>
            <Locale.NoTaskForces />
          </Note>
        ) : null}
        {taskForces.map(({ committee, title }) => (
          <OneCommittee key={committee.id} handbook={handbook} committee={committee}>
            {standing.drafts && !isFixed(handbook, { kind: 'committees', id: committee.id }) ? <EndTaskForce action={startFinishing.bind(null, place, committee.id, title)} /> : null}
          </OneCommittee>
        ))}
        {/* From before they were in the documents. */}
        {before.map((group) => (
          <OneGroup key={group.id} group={group} end={ends(group.id) ? finishGroup.bind(null, place, group.id) : undefined} />
        ))}
        {standing.drafts ? (
          <Stack row>
            <Button icon="add" render={<Link href={`/drafts/new/${YOUR_COMMITTEES}`} />} nativeButton={false}>
              <Locale.StartTaskForce />
            </Button>
          </Stack>
        ) : null}
      </Section>

      {hasAffiliates(handbook) ? (
        <Section title={<Locale.Affiliates />}>
          <Note>
            <Locale.AffiliatesNote />
          </Note>
          <Affiliates handbook={handbook} linked />
        </Section>
      ) : null}

      <Section title={<Locale.AdHoc />}>
        <Note>
          <Locale.AdHocNote />
        </Note>
        {working.length === 0 ? (
          <Note>
            <Locale.NoAdHoc />
          </Note>
        ) : null}
        {working.map((group) => (
          <OneGroup key={group.id} group={group} end={ends(group.id) ? finishGroup.bind(null, place, group.id) : undefined} />
        ))}
        {standing.drafts && !standing.advisor ? (
          <Folded title={<Locale.NewAdHoc />}>
            <NewGroup key={groups.length} action={startGroup.bind(null, place)} />
          </Folded>
        ) : null}
      </Section>

      <Section title={<Locale.Membership />}>
        <Note>
          <Locale.MembershipNote />
        </Note>
      </Section>

      {whose && whose.policy.kind === 'choice' ? (
        <Section title={<Locale.WhoseIsIt />}>
          <Folded title={<Locale.WhoseIsItNote />}>
            <TryPolicy policy={WHO_DOES_WHAT} asking={whose.asking} titles={whose.titles} currency={organization.currency} action={askPolicy.bind(null, place, WHO_DOES_WHAT)} />
          </Folded>
          <p>
            <Link href={`/policies/${WHO_DOES_WHAT}`}>
              <Locale.WhoseIsItAll />
            </Link>
          </p>
        </Section>
      ) : null}

      {/* Of the people here, only these are named: they are from outside, and read all of this. */}
      {advisors.length > 0 ? (
        <Section title={<Locale.Advisors />}>
          <Note>
            <Locale.AdvisorsNote />
          </Note>
          <p>{advisors.map(({ name }) => name ?? unnamed).join(', ')}</p>
        </Section>
      ) : null}
      {known.length > 0 ? (
        <Section id="names">
          <Folded title={<Locale.KnownAsTitle />}>
            <Note>
              <Locale.StructureWho />
            </Note>
            <ul className={styles.known}>
              {known.map(({ id, name, as }) => (
                <li key={id}>{as ? <Locale.KnownAsRole name={name} role={as} /> : name}</li>
              ))}
            </ul>
          </Folded>
        </Section>
      ) : null}
    </Page>
  )
}
