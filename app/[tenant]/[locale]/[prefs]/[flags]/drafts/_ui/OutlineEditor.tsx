'use client'

import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import { LocaleDrafts as LocaleDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { boardName, hasBoard } from '@fairgarden/procedure/lib/handbook/bodies'
import { BOARD_ADOPTS, MEMBERS_ADOPT } from '@fairgarden/procedure/lib/handbook/limits'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Part } from './PolicyEditor'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** How the P&P is laid out, and which committee looks after what. */
export function OutlineEditor({
  handbook,
  naming = true,
  changing = true,
  timeZones,
  action,
  seen,
}: {
  handbook: Handbook
  /** Whether what the organization is called can be changed here. */
  naming?: boolean
  /** And whether what it takes to change the P&P can. */
  changing?: boolean
  /** Every one there is, from the server: a browser may know of others, and the page would not match. */
  timeZones: readonly string[]
  action: EditorAction
  seen: string
}) {
  const executive = useText(LocaleDrafts.GroupExecutive)
  const everyone = useText(LocaleDraft.ChapterOwnerEveryone)
  const [referredBack, referredDecide] = [useText(LocaleDraft.PnpReferredBack), useText(LocaleDraft.PnpReferredDecide)]
  const onlyBoard = useText(LocaleDraft.ChapterOwnerBoard, { board: boardName(handbook.organization) })
  const { organization } = handbook
  // Whoever leads, by its own name.
  const nobody = (hasBoard(organization) ? boardName(organization) : organization.executive) ?? executive
  const zones = timeZones.map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }))
  const committees = Object.values(handbook.committees)
  const { chapters, changes } = handbook.pnp
  const into = chapters.map(({ id, title }, index) => ({ value: id, label: title || String(index + 1) }))

  return (
    <EditorForm action={action} seen={seen}>
      {naming ? (
        <div className={styles.columns}>
          <TextField name="organization.name" label={<LocaleDraft.OrganizationName />} note={<LocaleDraft.OrganizationNameNote />} defaultValue={handbook.organization.name} />
          <TextField name="organization.currency" label={<LocaleDraft.Currency />} chars={5} defaultValue={handbook.organization.currency} />
          <SelectField name="organization.timeZone" label={<LocaleDraft.TimeZone />} items={zones} defaultValue={handbook.organization.timeZone} />
        </div>
      ) : null}

      <Part title={<LocaleDraft.Chapters />}>
        <ol className={styles.rows}>
          {chapters.map((chapter, index) => {
            const name = `chapters.${index}`
            return (
              <li key={chapter.id} className={styles.row}>
                <input type="hidden" name={`${name}.id`} value={chapter.id} />
                <div className={styles.columns}>
                  <TextField name={`${name}.title`} label={<LocaleDraft.ChapterTitle />} defaultValue={chapter.title} />
                  <SelectField
                    key={committees.map(({ id }) => id).join()}
                    name={`${name}.owner`}
                    label={<LocaleDraft.ChapterOwner />}
                    items={[{ value: '', label: nobody }, { value: MEMBERS_ADOPT, label: everyone }, ...(hasBoard(organization) ? [{ value: BOARD_ADOPTS, label: onlyBoard }] : []), ...committees.map(({ id, name: called }) => ({ value: id, label: called || id }))]}
                    defaultValue={chapter.adoptedBy === 'membership' ? MEMBERS_ADOPT : chapter.adoptedBy === 'board' ? BOARD_ADOPTS : (chapter.owner ?? '')}
                  />
                </div>
                <ChecksField name={`${name}.program`} label={<LocaleDraft.ChapterKind />} items={[{ value: 'yes', label: <LocaleDraft.ChapterIsProgram /> }]} defaultValue={chapter.program ? ['yes'] : []} />
                <TextField name={`${name}.intro`} label={<LocaleDraft.ChapterIntro />} optional lines={3} defaultValue={chapter.intro} />
                {(['procedures', 'policies'] as const).map((kind) =>
                  chapter[kind].length > 0 ? (
                    <div key={kind} className={styles.exception}>
                      <p className={type.typeFieldLabel}>{kind === 'procedures' ? <LocaleDraft.WriteProcedures /> : <LocaleDraft.WritePolicies />}</p>
                      {chapter[kind].map((id, at) => (
                        <div key={id} className={styles.line}>
                          <p className={type.typeBodyUi}>{handbook[kind][id]?.title ?? id}</p>
                          {into.length > 1 ? (
                            <SelectField key={chapter.id} name={`moves.${kind}.${id}`} label={<LocaleDraft.MoveTo />} items={into} defaultValue={chapter.id} />
                          ) : null}
                          {chapter[kind].length > 1 ? (
                            <div>
                              <IntentButton intent={`up:${name}.${kind}.${at}`} variant="text" disabled={at === 0}>
                                <Locale.MoveUp />
                              </IntentButton>
                              <IntentButton intent={`down:${name}.${kind}.${at}`} variant="text" disabled={at === chapter[kind].length - 1}>
                                <Locale.MoveDown />
                              </IntentButton>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null
                )}
                {chapter.procedures.length + chapter.policies.length === 0 ? (
                  <>
                    <p className={`${type.typeBodyUi} ${styles.note}`}>
                      <LocaleDraft.ChapterEmpty />
                    </p>
                    <RowControls path="chapters" index={index} count={chapters.length} />
                  </>
                ) : chapters.length > 1 ? (
                  <div>
                    <IntentButton intent={`up:chapters.${index}`} variant="text" disabled={index === 0}>
                      <Locale.MoveUp />
                    </IntentButton>
                    <IntentButton intent={`down:chapters.${index}`} variant="text" disabled={index === chapters.length - 1}>
                      <Locale.MoveDown />
                    </IntentButton>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
        <div key={`chapters-${chapters.length}`} className={styles.line}>
          <TextField name="wanted.chapter" label={<LocaleDraft.NewChapter />} optional />
          <IntentButton intent="add:chapters">
            <LocaleDraft.AddChapter />
          </IntentButton>
        </div>
      </Part>

      {changing ? <TextField name="changes.approvals" label={<LocaleDraft.PnpApprovals />} numeric chars={4} defaultValue={changes.approvals} /> : null}
      {changing && committees.length > 1 ? (
        <SelectField
          name="changes.referred"
          label={<LocaleDraft.PnpReferred />}
          note={<LocaleDraft.PnpReferredNote />}
          items={[{ value: 'back', label: referredBack }, { value: 'decide', label: referredDecide }]}
          defaultValue={changes.referredDecide ? 'decide' : 'back'}
        />
      ) : null}
      <SaveButton>
        <LocaleDraft.Save />
      </SaveButton>
    </EditorForm>
  )
}
