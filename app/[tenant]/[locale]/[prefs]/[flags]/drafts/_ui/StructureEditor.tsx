'use client'

import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { boardName, hasBoard, hasExecutive } from '@fairgarden/procedure/lib/handbook/bodies'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import { Part } from './PolicyEditor'

/** The positions there are, what each does and sits on, and the committees. There is nowhere in it to say who. */
export function StructureEditor({ handbook, action, seen }: { handbook: Handbook; action: EditorAction; seen: string }) {
  const words = {
    position: useText(LocaleDrafts.NewPositionExample),
    committee: useText(LocaleDrafts.NewCommitteeExample),
    executive: useText(LocaleDrafts.GroupExecutive),
    steering: useText(LocaleDrafts.ExecutiveNameExample),
  }
  const ways = [
    { value: '', label: useText(LocaleDrafts.ChosenUnsaid) },
    { value: 'elected', label: useText(LocaleDrafts.ChosenElected) },
    { value: 'appointed', label: useText(LocaleDrafts.ChosenAppointed) },
    { value: 'volunteers', label: useText(LocaleDrafts.ChosenVolunteers) },
  ]
  const leads = [
    { value: 'executive', label: useText(LocaleDrafts.LeadsExecutive) },
    { value: 'board', label: useText(LocaleDrafts.LeadsBoard) },
    { value: 'both', label: useText(LocaleDrafts.LeadsBoth) },
  ]
  const { organization } = handbook
  const positions = Object.values(handbook.positions)
  const committees = Object.values(handbook.committees)
  const bodies = [
    { value: 'officers', label: <LocaleDrafts.GroupOfficers /> },
    ...(hasBoard(organization) ? [{ value: 'board', label: boardName(organization) }] : []),
    ...(hasExecutive(organization) ? [{ value: 'executive', label: organization.executive ?? words.executive }] : []),
    ...committees.map(({ id, name }) => ({ value: `committee:${id}`, label: name || id })),
  ]
  return (
    <EditorForm action={action} seen={seen}>
      <Part title={<LocaleDrafts.Leads />} note={<LocaleDrafts.LeadsNote />}>
        <SelectField saves name="organization.leads" label={<LocaleDrafts.LeadsWho />} items={leads} defaultValue={organization.leads ?? 'executive'} />
        <div className={styles.columns}>
          {hasBoard(organization) ? <TextField name="organization.board" label={<LocaleDrafts.BoardName />} defaultValue={boardName(organization)} /> : null}
          {hasExecutive(organization) ? (
            <TextField name="organization.executive" label={<LocaleDrafts.ExecutiveName />} note={<LocaleDrafts.ExecutiveNameNote />} optional example={words.steering} defaultValue={organization.executive} />
          ) : null}
        </div>
      </Part>

      <Part title={<LocaleDrafts.Positions />} note={<LocaleDrafts.PositionsNote />}>
        <ul className={styles.rows}>
          {positions.map((position, index) => (
            <li key={position.id} className={styles.row}>
              <input type="hidden" name={`positions.${index}.id`} value={position.id} />
              <div className={styles.columns}>
                <TextField name={`positions.${index}.title`} label={<LocaleDrafts.PositionTitle />} defaultValue={position.title} />
                <SelectField name={`positions.${index}.chosen`} label={<LocaleDrafts.PositionChosen />} items={ways} defaultValue={position.chosen ?? ''} />
              </div>
              <TextField name={`positions.${index}.duties`} label={<LocaleDrafts.PositionDuties />} optional lines={3} defaultValue={position.duties} />
              <ChecksField key={bodies.map(({ value }) => value).join()} name={`positions.${index}.on`} label={<LocaleDrafts.PositionOn />} items={bodies} defaultValue={position.on} />
              <RowControls path="positions" index={index} count={1} />
            </li>
          ))}
        </ul>
        <div key={`positions-${positions.length}`} className={styles.line}>
          <TextField name="wanted.position" label={<LocaleDrafts.NewPosition />} optional example={words.position} />
          <IntentButton intent="add:positions">
            <LocaleDrafts.AddPosition />
          </IntentButton>
        </div>
      </Part>

      <Part title={<Locale.Committees />} note={<LocaleDrafts.CommitteesNote />}>
        <ul className={styles.rows}>
          {committees.map((committee, index) => (
            <li key={committee.id} className={styles.row}>
              <input type="hidden" name={`committees.${index}.id`} value={committee.id} />
              <TextField name={`committees.${index}.name`} label={<LocaleDrafts.CommitteeName />} defaultValue={committee.name} />
              {hasBoard(organization) ? (
                <RadioField
                  name={`committees.${index}.of`}
                  label={<LocaleDrafts.CommitteeOf />}
                  items={[
                    { value: 'organization', label: <LocaleDrafts.CommitteeOfOrganization /> },
                    { value: 'board', label: <LocaleDrafts.CommitteeOfBoard /> },
                  ]}
                  defaultValue={committee.of ?? 'organization'}
                />
              ) : null}
              <TextField name={`committees.${index}.purpose`} label={<LocaleDrafts.CommitteePurpose />} optional lines={3} defaultValue={committee.purpose} />
              <TextField
                name={`committees.${index}.handles`}
                label={<LocaleDrafts.CommitteeHandles />}
                note={<LocaleDrafts.CommitteeHandlesNote />}
                optional
                lines={4}
                defaultValue={committee.handles?.join('\n')}
              />
              <RowControls path="committees" index={index} count={1} />
            </li>
          ))}
        </ul>
        <div key={`committees-${committees.length}`} className={styles.line}>
          <TextField name="wanted.committee" label={<LocaleDrafts.NewCommittee />} optional example={words.committee} />
          <IntentButton intent="add:committees">
            <LocaleDrafts.AddCommittee />
          </IntentButton>
        </div>
      </Part>
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
