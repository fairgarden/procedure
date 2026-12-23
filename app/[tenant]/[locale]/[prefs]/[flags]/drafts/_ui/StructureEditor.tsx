'use client'

import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { boardName, hasBoard, hasExecutive } from '@fairgarden/procedure/lib/handbook/bodies'
import { capitalize } from '@fairgarden/procedure/lib/handbook/english'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { listOf, madeByOn } from '@fairgarden/procedure/lib/handbook/committee-names'
import { headingTitles } from '@fairgarden/procedure/lib/handbook/headings'
import { ON_LIST } from '@fairgarden/procedure/lib/handbook/limits'
import type { Committee, Handbook, Position } from '@fairgarden/procedure/lib/handbook/model'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import { Part } from './PolicyEditor'

/** Which of the positions on a committee heads it, and which keeps its minutes, where another does. */
function CommitteeRoles({ committee, index, positions, none }: { committee: Committee; index: number; positions: readonly Position[]; none: { head: string; secretary: string } }) {
  const on = positions.filter((position) => position.on.includes(`committee:${committee.id}`)).map(({ id, title }) => ({ value: id, label: title || id }))
  return (
    <div className={styles.columns}>
      <SelectField name={`committees.${index}.head`} label={<LocaleDraft.CommitteeHead />} note={<LocaleDraft.CommitteeHeadNote />} items={[{ value: '', label: none.head }, ...on]} defaultValue={committee.head ?? ''} />
      <SelectField
        name={`committees.${index}.secretary`}
        label={<LocaleDraft.CommitteeSecretary />}
        note={<LocaleDraft.CommitteeSecretaryNote />}
        items={[{ value: '', label: none.secretary }, ...on]}
        defaultValue={committee.secretary ?? ''}
      />
    </div>
  )
}

/** The positions there are, what each does and sits on, and the committees. There is nowhere in it to say who. */
export function StructureEditor({ handbook, action, seen }: { handbook: Handbook; action: EditorAction; seen: string }) {
  const words = {
    position: useText(LocaleDraft.NewPositionExample),
    committee: useText(LocaleDraft.NewCommitteeExample),
    executive: useText(LocaleDrafts.GroupExecutive),
    steering: useText(LocaleDraft.ExecutiveNameExample),
    noHead: useText(LocaleDraft.CommitteeHeadNone),
    noSecretary: useText(LocaleDraft.CommitteeSecretaryNone),
    byBylaws: useText(Locale.KindOrganization),
    unmade: useText(LocaleDraft.CommitteeMadeByUnsaid),
  }
  const ways = [
    { value: '', label: useText(LocaleDraft.ChosenUnsaid) },
    { value: 'elected', label: useText(LocaleDraft.ChosenElected) },
    { value: 'appointed', label: useText(LocaleDraft.ChosenAppointed) },
    { value: 'volunteers', label: useText(LocaleDraft.ChosenVolunteers) },
  ]
  const leads = [
    { value: 'executive', label: useText(LocaleDraft.LeadsExecutive) },
    { value: 'board', label: useText(LocaleDraft.LeadsBoard) },
    { value: 'both', label: useText(LocaleDraft.LeadsBoth) },
  ]
  const { organization } = handbook
  const voter = capitalize(votersOf(organization).one)
  const members = [
    { value: ON_LIST.members, label: useText(Locale.KindMember, { voter }) },
    { value: ON_LIST['members-task-forces'], label: useText(Locale.KindMemberTaskForce, { voter }) },
  ]
  const boards = [
    { value: ON_LIST.board, label: useText(Locale.KindBoard) },
    { value: ON_LIST['board-task-forces'], label: useText(Locale.KindBoardTaskForce) },
  ]
  // A board that is everybody who votes creates its own as the members of another group do.
  const kinds = organization.boardRun ? boards.map(({ label }, index) => ({ value: members[index].value, label })) : [...members, ...(hasBoard(organization) ? boards : [])]
  const sections = [...headingTitles(handbook)].flatMap(([value, label]) => (value.startsWith('bylaws/') ? [{ value, label: `${words.byBylaws}: ${label}` }] : []))
  const [everyPosition, everyCommittee] = [Object.values(handbook.positions), Object.values(handbook.committees)]
  // Those the repository has are changed there: to sit on, and not to edit.
  const positions = everyPosition.filter(({ id }) => !isFixed(handbook, { kind: 'positions', id }))
  const committees = everyCommittee.filter(({ id }) => !isFixed(handbook, { kind: 'committees', id }))
  const bodies = [
    { value: 'officers', label: <LocaleDrafts.GroupOfficers /> },
    ...(hasBoard(organization) ? [{ value: 'board', label: boardName(organization) }] : []),
    ...(hasExecutive(organization) ? [{ value: 'executive', label: organization.executive ?? words.executive }] : []),
    ...everyCommittee.map(({ id, name }) => ({ value: `committee:${id}`, label: name || id })),
  ]
  return (
    <EditorForm action={action} seen={seen}>
      {isFixed(handbook, 'organization') ? null : (
        <Part title={<LocaleDraft.Leads />} note={<LocaleDraft.LeadsNote />}>
          <SelectField saves name="organization.leads" label={<LocaleDraft.LeadsWho />} items={leads} defaultValue={organization.leads ?? 'executive'} />
          <div className={styles.columns}>
            {hasBoard(organization) ? <TextField name="organization.board" label={<LocaleDraft.BoardName />} defaultValue={boardName(organization)} /> : null}
            {hasExecutive(organization) ? (
              <TextField name="organization.executive" label={<LocaleDraft.ExecutiveName />} note={<LocaleDraft.ExecutiveNameNote />} optional example={words.steering} defaultValue={organization.executive} />
            ) : null}
          </div>
        </Part>
      )}

      <Part title={<LocaleDraft.Positions />} note={<LocaleDraft.PositionsNote />}>
        <ul className={styles.rows}>
          {positions.map((position, index) => (
            <li key={position.id} className={styles.row}>
              <input type="hidden" name={`positions.${index}.id`} value={position.id} />
              <div className={styles.columns}>
                <TextField name={`positions.${index}.title`} label={<LocaleDraft.PositionTitle />} defaultValue={position.title} />
                <SelectField name={`positions.${index}.chosen`} label={<LocaleDraft.PositionChosen />} items={ways} defaultValue={position.chosen ?? ''} />
              </div>
              <TextField name={`positions.${index}.duties`} label={<LocaleDraft.PositionDuties />} optional lines={3} defaultValue={position.duties} />
              <ChecksField key={bodies.map(({ value }) => value).join()} name={`positions.${index}.on`} label={<LocaleDraft.PositionOn />} items={bodies} defaultValue={position.on} />
              <ChecksField
                name={`positions.${index}.signs`}
                label={<LocaleDraft.PositionSigns />}
                note={<LocaleDraft.PositionSignsNote />}
                items={[{ value: 'yes', label: <LocaleDraft.PositionSignsYes /> }]}
                defaultValue={position.signs ? ['yes'] : []}
              />
              <RowControls path="positions" index={index} count={1} />
            </li>
          ))}
        </ul>
        <div key={`positions-${positions.length}`} className={styles.line}>
          <TextField name="wanted.position" label={<LocaleDraft.NewPosition />} optional example={words.position} />
          <IntentButton icon="add" intent="add:positions">
            <LocaleDraft.AddPosition />
          </IntentButton>
        </div>
      </Part>

      <Part title={<Locale.Committees />} note={<LocaleDraft.CommitteesNote voters={votersOf(organization).many} />}>
        <ul className={styles.rows}>
          {committees.map((committee, index) => (
            <li key={committee.id} className={styles.row}>
              <input type="hidden" name={`committees.${index}.id`} value={committee.id} />
              <TextField name={`committees.${index}.name`} label={<LocaleDraft.CommitteeName />} defaultValue={committee.name} />
              <SelectField
                key={`${committee.id}-${committee.setIn ?? ''}-${listOf(committee)}`}
                name={`committees.${index}.madeBy`}
                label={<LocaleDraft.CommitteeMadeBy />}
                note={<LocaleDraft.CommitteeMadeByNote />}
                items={[...(committee.setIn ? [] : [{ value: '', label: words.unmade }]), ...kinds, ...sections]}
                defaultValue={madeByOn(committee)}
                saves
              />
              <TextField name={`committees.${index}.purpose`} label={<LocaleDraft.CommitteePurpose />} optional lines={3} defaultValue={committee.purpose} />
              <TextField
                name={`committees.${index}.handles`}
                label={<LocaleDraft.CommitteeHandles />}
                note={<LocaleDraft.CommitteeHandlesNote />}
                optional
                lines={4}
                defaultValue={committee.handles?.join('\n')}
              />
              {committee.taskForce ? (
                <TextField name={`committees.${index}.reportsBy`} type="date" label={<LocaleDraft.CommitteeReportsBy />} note={<LocaleDraft.CommitteeReportsByNote />} optional defaultValue={committee.reportsBy} />
              ) : null}
              <CommitteeRoles committee={committee} index={index} positions={positions} none={{ head: words.noHead, secretary: words.noSecretary }} />
              <RowControls path="committees" index={index} count={1} />
            </li>
          ))}
        </ul>
        <div key={`committees-${committees.length}`} className={styles.line}>
          <TextField name="wanted.committee" label={<LocaleDraft.NewCommittee />} optional example={words.committee} />
          <IntentButton icon="add" intent="add:committees">
            <LocaleDraft.AddCommittee />
          </IntentButton>
        </div>
      </Part>
      <SaveButton>
        <LocaleDraft.Save />
      </SaveButton>
    </EditorForm>
  )
}
