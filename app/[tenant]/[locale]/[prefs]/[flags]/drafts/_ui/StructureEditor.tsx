'use client'

import { useState } from 'react'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { boardName, hasBoard, hasExecutive } from '@fairgarden/procedure/lib/handbook/bodies'
import { capitalize, monthName, seasonInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { headAsWas, headTitle, listOf, madeByOn } from '@fairgarden/procedure/lib/handbook/committee-names'
import { headingTitles } from '@fairgarden/procedure/lib/handbook/headings'
import { ON_LIST } from '@fairgarden/procedure/lib/handbook/limits'
import type { Clash } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { MONTHS, type Committee, type Handbook, type Position } from '@fairgarden/procedure/lib/handbook/model'
import { isInASeason, LENGTHS, minutesFrom, OFTEN_PICKED, OFTENER_PICKED, PAIR_PICKED, seasonMet, WEEK_PICKED, WEEKDAYS, whenInEnglish } from '@fairgarden/procedure/lib/handbook/regular-days'
import { isFixed } from '@fairgarden/procedure/lib/handbook/repository'
import { EditorForm, IntentButton, RowControls, SaveButton, useAnswer } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Fold, Folded, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { wholeTimes } from '@fairgarden/procedure/lib/ui/whole-times'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import { Part } from './PolicyEditor'

/** The positions that sit on a committee: one of them heads it, and one may keep its minutes. */
const seatedOn = (committee: Committee, positions: readonly Position[]) => positions.filter((position) => position.on.includes(`committee:${committee.id}`)).map(({ id, title }) => ({ value: id, label: title || id }))

/** The first line of what was written of something, to say of it in a line. */
const firstLine = (text: string | undefined) =>
  text
    ?.split('\n')
    .map((line) => line.trim())
    .find(Boolean)

const picked = (words: Readonly<Record<string, string>>) => Object.entries(words).map(([value, label]) => ({ value, label }))
const [WEEKS_OF_IT, PAIRS_OF_IT, DAYS_OF_IT, OFTEN] = [WEEK_PICKED, PAIR_PICKED, WEEKDAYS, { ...OFTENER_PICKED, ...OFTEN_PICKED }].map(picked)
const MONTHS_OF_IT = MONTHS.map((value) => ({ value, label: monthName(value) }))

/** Whether a committee meets all year, or from one month to another. Months that were picked one by one, by hand, are neither, and are kept as they are until one of the two is picked. */
function MeetsAllYear({ name, meets }: { name: string; meets: NonNullable<Committee['meets']> }) {
  const [all, some] = [useText(LocaleDraft.CommitteeMeetsAllYear), useText(LocaleDraft.CommitteeMeetsSomeMonths)]
  const season = seasonMet(meets)
  const byHand = useText(LocaleDraft.CommitteeMeetsTheseMonths, { months: seasonInEnglish(meets.months ?? []).words })
  const inSeason = isInASeason(meets.often)
  const isByHand = Boolean(meets.months && !season)
  if (!inSeason && !isByHand) return null
  return (
    <>
      <SelectField
        saves
        name={`${name}.year`}
        label={<LocaleDraft.CommitteeMeetsYear />}
        items={[{ value: 'all', label: all }, ...(inSeason ? [{ value: 'some', label: some }] : []), ...(isByHand ? [{ value: 'by-hand', label: byHand }] : [])]}
        defaultValue={isByHand ? 'by-hand' : season ? 'some' : 'all'}
      />
      {season ? (
        // Of every second month, the last is the last of those, whichever was picked.
        <div key={season.join(' ')} className={styles.columns}>
          <SelectField name={`${name}.first-month`} label={<LocaleDraft.CommitteeMeetsFirstMonth />} items={MONTHS_OF_IT} defaultValue={season[0]} />
          <SelectField name={`${name}.last-month`} label={<LocaleDraft.CommitteeMeetsLastMonth />} items={MONTHS_OF_IT} defaultValue={season[1]} />
        </div>
      ) : null}
    </>
  )
}

/** When a committee has its regular meeting: how often, and then the day, which starts from one that is free. A clash is one with the members' or the board's. */
function Meets({ name, meets, clashes }: { name: string; meets: Committee['meets']; clashes: readonly Clash[] }) {
  const [none, open] = [useText(LocaleDraft.CommitteeMeetsNone), useText(LocaleDraft.CommitteeMeetsOpen)]
  const lasts = meets?.starts && meets.ends ? minutesFrom(meets.starts, meets.ends) : undefined
  // One written by hand can be planned for as long as they like.
  const other = useText(LocaleDraft.CommitteeMeetsMinutes, { minutes: lasts ?? 0 })
  const lengths = picked(LENGTHS)
  return (
    <>
      <SelectField saves name={`${name}.often`} label={<LocaleDraft.CommitteeMeets />} note={<LocaleDraft.CommitteeMeetsNote />} items={[{ value: '', label: none }, ...OFTEN]} defaultValue={meets?.often ?? ''} />
      {meets ? (
        <>
          <MeetsAllYear name={name} meets={meets} />
          <div className={styles.columns}>
            {meets.often === 'weekly' ? null : (
              <SelectField key={meets.often} name={`${name}.week`} label={<LocaleDraft.CommitteeMeetsWeek />} items={meets.often === 'twice-a-month' ? PAIRS_OF_IT : WEEKS_OF_IT} defaultValue={meets.week} />
            )}
            <SelectField name={`${name}.day`} label={<LocaleDraft.CommitteeMeetsDay />} items={DAYS_OF_IT} defaultValue={meets.day} />
          </div>
          <div className={styles.columns}>
            <TextField name={`${name}.starts`} type="time" chars={12} label={<LocaleDraft.CommitteeMeetsStarts />} optional defaultValue={meets.starts} />
            <SelectField
              name={`${name}.lasts`}
              label={<LocaleDraft.CommitteeMeetsLasts />}
              items={[...lengths, ...(lasts === undefined || Object.hasOwn(LENGTHS, lasts) ? [] : [{ value: String(lasts), label: other }]), { value: '', label: open }]}
              defaultValue={lasts === undefined ? '' : String(lasts)}
            />
          </div>
          {clashes.map(({ theirs, other: title = '' }) => (
            <Note key={theirs.policy}>
              <LocaleDraft.CommitteeMeetsClash title={title} when={wholeTimes(whenInEnglish(theirs))} />
            </Note>
          ))}
        </>
      ) : null}
    </>
  )
}

/** The positions there are, what each does and sits on, and the committees. There is nowhere in it to say who. */
export function StructureEditor({ handbook, clashes, action, seen }: { handbook: Handbook; /** The regular meetings somebody would have to be at two of. */ clashes: readonly Clash[]; action: EditorAction; seen: string }) {
  return (
    <EditorForm action={action} seen={seen}>
      <Structure handbook={handbook} clashes={clashes} />
    </EditorForm>
  )
}

/** What is in the form: inside it, to open the row its action says was added. */
function Structure({ handbook, clashes }: { handbook: Handbook; clashes: readonly Clash[] }) {
  const words = {
    position: useText(LocaleDraft.NewPositionExample),
    committee: useText(LocaleDraft.NewCommitteeExample),
    executive: useText(LocaleDrafts.GroupExecutive),
    steering: useText(LocaleDraft.ExecutiveNameExample),
    noHead: useText(LocaleDraft.CommitteeHeadNone),
    noSecretary: useText(LocaleDraft.CommitteeSecretaryNone),
    byBylaws: useText(Locale.KindOrganization),
    unmade: useText(LocaleDraft.CommitteeMadeByUnsaid),
    officers: useText(LocaleDrafts.GroupOfficers),
    unsaid: useText(LocaleDraft.RowUnsaid),
    unnamed: useText(LocaleDraft.RowUnnamed),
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
  const joining = [
    { value: '', label: useText(LocaleDraft.CommitteeJoiningUnsaid) },
    { value: 'open', label: useText(LocaleDraft.CommitteeJoiningOpen) },
    { value: 'head', label: useText(LocaleDraft.CommitteeJoiningHead) },
    { value: 'vote', label: useText(LocaleDraft.CommitteeJoiningVote) },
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
    { value: 'officers', label: words.officers },
    ...(hasBoard(organization) ? [{ value: 'board', label: boardName(organization) }] : []),
    ...(hasExecutive(organization) ? [{ value: 'executive', label: organization.executive ?? words.executive }] : []),
    ...everyCommittee.map(({ id, name }) => ({ value: `committee:${id}`, label: name || id })),
  ]
  // Each is a line until it is opened. One with no name yet is open, to be given one; and one that is added opens,
  // wherever among the others it is kept, while those somebody had open stay so.
  const answer = useAnswer()
  const [open, setOpen] = useState(() => ({ positions: positions.filter(({ title }) => !title).map(({ id }) => id), committees: committees.filter(({ name }) => !name).map(({ id }) => id) }))
  // None yet: a page that comes back from the form before its JavaScript has loaded has the answer in it already.
  const [answered, setAnswered] = useState<number>()
  if (answer.at !== answered) {
    setAnswered(answer.at)
    const { added, row } = answer
    if (row && (added === 'positions' || added === 'committees') && !open[added].includes(row)) setOpen({ ...open, [added]: [...open[added], row] })
  }
  return (
    <>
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
        <Folds rows="positions" held={{ open: open.positions, onChange: (ids) => setOpen((all) => ({ ...all, positions: ids })) }}>
          {positions.map((position, index) => {
            const sits = bodies.filter(({ value }) => (position.on as readonly string[]).includes(value)).map(({ label }) => label)
            const said = [ways.find(({ value }) => value && value === position.chosen)?.label, sits.join(', ')].filter(Boolean)
            return (
              <Fold key={position.id} value={position.id} level={2} title={position.title || words.unnamed} note={said.length > 0 ? said.join(' · ') : (firstLine(position.duties) ?? words.unsaid)}>
                <input type="hidden" name={`positions.${index}.id`} value={position.id} />
                <div className={styles.columns}>
                  <TextField name={`positions.${index}.title`} label={<LocaleDraft.PositionTitle />} defaultValue={position.title} />
                  <SelectField name={`positions.${index}.chosen`} label={<LocaleDraft.PositionChosen />} items={ways} defaultValue={position.chosen ?? ''} />
                </div>
                <TextField name={`positions.${index}.duties`} label={<LocaleDraft.PositionDuties />} optional lines={3} defaultValue={position.duties} />
                <ChecksField name={`positions.${index}.on`} label={<LocaleDraft.PositionOn />} items={bodies} defaultValue={position.on} />
                <Folded title={<LocaleDraft.RowMore />} open={position.signs === true}>
                  <ChecksField
                    name={`positions.${index}.signs`}
                    label={<LocaleDraft.PositionSigns />}
                    note={<LocaleDraft.PositionSignsNote />}
                    items={[{ value: 'yes', label: <LocaleDraft.PositionSignsYes /> }]}
                    defaultValue={position.signs ? ['yes'] : []}
                  />
                </Folded>
                <RowControls path="positions" index={index} count={1} />
              </Fold>
            )
          })}
        </Folds>
        <div key={`positions-${positions.length}`} className={styles.line}>
          <TextField name="wanted.position" label={<LocaleDraft.NewPosition />} optional example={words.position} />
          <IntentButton icon="add" intent="add:positions">
            <LocaleDraft.AddPosition />
          </IntentButton>
        </div>
      </Part>

      <Part title={<Locale.Committees />} note={<LocaleDraft.CommitteesNote voters={votersOf(organization).many} />}>
        <Folds rows="committees" held={{ open: open.committees, onChange: (ids) => setOpen((all) => ({ ...all, committees: ids })) }}>
          {committees.map((committee, index) => {
            const made = [...kinds, ...sections].find(({ value }) => value === madeByOn(committee))?.label
            const seated = seatedOn(committee, positions)
            const said = [made, seated.find(({ value }) => value === committee.head)?.label].filter(Boolean)
            const asWas = headAsWas({ positions: Object.fromEntries(positions.map((position) => [position.id, position])) }, committee)
            return (
              <Fold key={committee.id} value={committee.id} level={2} title={committee.name || words.unnamed} note={said.length > 0 ? said.join(' · ') : (firstLine(committee.purpose) ?? committee.handles?.find(Boolean) ?? words.unsaid)}>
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
                {committee.taskForce ? (
                  <TextField name={`committees.${index}.reportsBy`} type="date" label={<LocaleDraft.CommitteeReportsBy />} note={<LocaleDraft.CommitteeReportsByNote />} optional defaultValue={committee.reportsBy} />
                ) : null}
                <TextField
                  name={`committees.${index}.handles`}
                  label={<LocaleDraft.CommitteeHandles />}
                  note={<LocaleDraft.CommitteeHandlesNote />}
                  optional
                  lines={4}
                  defaultValue={committee.handles?.join('\n')}
                />
                <SelectField name={`committees.${index}.head`} label={<LocaleDraft.CommitteeHead />} note={<LocaleDraft.CommitteeHeadNote />} items={[{ value: '', label: words.noHead }, ...seated]} defaultValue={committee.head ?? ''} />
                {asWas ? (
                  <Stack tight>
                    <Note>
                      <LocaleDraft.CommitteeHeadAsWas title={asWas.title} />
                    </Note>
                    <Stack row>
                      <IntentButton intent={`retitle:committees.${index}`}>
                        <LocaleDraft.CommitteeHeadRetitle title={headTitle(committee.name)} />
                      </IntentButton>
                    </Stack>
                  </Stack>
                ) : null}
                <Folded title={<LocaleDraft.RowMore />} open={Boolean(committee.secretary ?? committee.joining ?? committee.meets)}>
                  <SelectField
                    name={`committees.${index}.secretary`}
                    label={<LocaleDraft.CommitteeSecretary />}
                    note={<LocaleDraft.CommitteeSecretaryNote />}
                    items={[{ value: '', label: words.noSecretary }, ...seated]}
                    defaultValue={committee.secretary ?? ''}
                  />
                  <SelectField name={`committees.${index}.joining`} label={<LocaleDraft.CommitteeJoining />} note={<LocaleDraft.CommitteeJoiningNote />} items={joining} defaultValue={committee.joining ?? ''} />
                  <Meets name={`committees.${index}.meets`} meets={committee.meets} clashes={clashes.filter(({ ours }) => 'committee' in ours && ours.committee === committee.id)} />
                </Folded>
                <RowControls path="committees" index={index} count={1} />
              </Fold>
            )
          })}
        </Folds>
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
    </>
  )
}
