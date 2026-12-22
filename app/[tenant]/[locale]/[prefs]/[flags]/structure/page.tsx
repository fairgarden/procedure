import type { Metadata } from 'next'
import { Badge } from '@fairgarden/design/feedback/badge'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/documents'
import { adHocRef } from '@fairgarden/procedure/lib/groups'
import { WHO_DOES_WHAT } from '@fairgarden/procedure/lib/handbook/authority'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { askPolicy } from '../policies/actions'
import { Link } from '@fairgarden/procedure/lib/link'
import { TryPolicy } from '@fairgarden/procedure/lib/ui/TryPolicy'
import { boardName, hasBoard, hasExecutive } from '@fairgarden/procedure/lib/handbook/bodies'
import { positionsOn } from '@fairgarden/procedure/lib/handbook/positions'
import { adHocGroupsOf } from '@fairgarden/procedure/lib/people'
import { Affiliates, hasAffiliates } from '@fairgarden/procedure/lib/ui/Affiliates'
import { Handles } from '@fairgarden/procedure/lib/ui/Handles'
import { EndGroup, NewGroup } from '@fairgarden/procedure/lib/ui/NewGroup'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Positions } from '@fairgarden/procedure/lib/ui/Positions'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'
import { finishGroup, startGroup } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Structure.text() }
}

/**
 * The positions there are and the bodies they sit on: what an organization is
 * made of, whoever is in it. Nobody is named here but whoever is looking, who
 * is told what they hold.
 */
export default async function StructurePage({ params }: PageProps) {
  const { site, place, standing } = await readerOf(params, '/structure')
  const [{ adoption, handbook }, groups] = await Promise.all([inForce(site.tenant), adHocGroupsOf(site.tenant)])
  const { organization, committees, pnp } = handbook
  const officers = positionsOn(handbook, 'officers')
  const whose = adoption && simulationOf(handbook, WHO_DOES_WHAT)
  const [board, executive] = [positionsOn(handbook, 'board'), positionsOn(handbook, 'executive')]
  const direct = board.filter(({ on }) => on.includes('officers')).map(({ title }) => title)
  const working = groups.filter(({ endedAt }) => endedAt === null)
  const held = [
    ...standing.positions.map(({ title }) => title),
    ...standing.committees.flatMap((id) => (standing.positions.some(({ on }) => on.includes(`committee:${id}`)) ? [] : (committees[id]?.name ?? []))),
    ...(standing.officer && !standing.positions.some(({ on }) => on.includes('officers')) ? [await Locale.Officers.text()] : []),
  ]

  return (
    <Page title={<Locale.Structure />} lede={<Locale.StructureLede />}>
      <Note>
        <Locale.StructureWho />
      </Note>
      <p>{held.length > 0 ? <Locale.YouHold positions={held.join(', ')} /> : <Locale.YouHoldNothing />}</p>

      {whose && whose.policy.kind === 'choice' ? (
        <Section title={<Locale.WhoseIsIt />}>
          <Note>
            <Locale.WhoseIsItNote />
          </Note>
          <TryPolicy policy={WHO_DOES_WHAT} asking={whose.asking} titles={whose.titles} currency={organization.currency} action={askPolicy.bind(null, place, WHO_DOES_WHAT)} />
          <p>
            <Link href={`/policies/${WHO_DOES_WHAT}`}>
              <Locale.WhoseIsItAll />
            </Link>
          </p>
        </Section>
      ) : null}

      <Section title={<Locale.Officers />}>
        <Note>
          <Locale.OfficersNote />
        </Note>
        {officers.length > 0 ? (
          <Positions positions={officers} named />
        ) : (
          <Note>
            <Locale.NoPositions />
          </Note>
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
              <Positions positions={board.filter(({ on }) => !on.includes('officers'))} named />
              {direct.length > 0 ? (
                <p>
                  <Locale.AlsoOn positions={direct.join(', ')} />
                </p>
              ) : null}
            </>
          ) : (
            <Note>
              <Locale.NoPositions />
            </Note>
          )}
        </Section>
      ) : null}

      {hasExecutive(organization) ? (
        <Section title={organization.executive ?? <Locale.ExecutiveCommittee />}>
          <Note>{hasBoard(organization) ? <Locale.ExecutiveOfBoardNote /> : <Locale.ExecutiveNote />}</Note>
          {executive.length > 0 ? (
            <p>{executive.map(({ title }) => title).join(', ')}</p>
          ) : (
            <Note>
              <Locale.NoPositions />
            </Note>
          )}
        </Section>
      ) : null}

      <Section title={<Locale.Committees />}>
        <Note>
          <Locale.CommitteesNote />
        </Note>
        {Object.keys(committees).length === 0 ? (
          <Note>
            <Locale.NoCommittees />
          </Note>
        ) : null}
        {Object.values(committees).map((committee) => {
          const { id, name, purpose } = committee
          const chapters = pnp.chapters.filter(({ owner }) => owner === id).map(({ title }) => title)
          return (
            <Stack tight key={id}>
              <h3 className={type.typeSubhead}>{name}</h3>
              {committee.of ? (
                <Note>
                  <Locale.OfTheBoard name={boardName(organization)} />
                </Note>
              ) : null}
              <Prose>{purpose}</Prose>
              <Handles committee={committee} />
              {chapters.length > 0 ? (
                <Note>
                  <Locale.LooksAfter chapters={chapters.join(', ')} />
                </Note>
              ) : null}
              <Note>
                <Locale.KnownAs /> <code>{id}</code>
              </Note>
              <Positions positions={positionsOn(handbook, `committee:${id}`)} named />
            </Stack>
          )
        })}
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
        {working.map(({ id, kind, name, purpose }) => (
          <Stack tight key={id}>
            <h3 className={type.typeSubhead}>
              {name} <Badge variant="static">{kind === 'task_force' ? <Locale.KindTaskForce /> : <Locale.KindWorkingGroup />}</Badge>
            </h3>
            <Prose>{purpose ?? undefined}</Prose>
            <Note>
              <Locale.KnownAs /> <code>{id}</code>
            </Note>
            {standing.officer || standing.groups.includes(adHocRef(id)) ? <EndGroup action={finishGroup.bind(null, place, id)} /> : null}
          </Stack>
        ))}
        {standing.drafts ? (
          <Stack tight>
            <h3 className={type.typeSubhead}>
              <Locale.NewAdHoc />
            </h3>
            <NewGroup key={groups.length} action={startGroup.bind(null, place)} />
          </Stack>
        ) : null}
      </Section>

      <Section title={<Locale.Membership />}>
        <Note>
          <Locale.MembershipNote />
        </Note>
      </Section>
    </Page>
  )
}
