'use client'

import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Affiliate, Affiliation } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, SelectField, TextField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Part } from './PolicyEditor'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** What another organization can be to this one, each by the words that make it so; and those that are. */
export function AffiliatesEditor({
  affiliations,
  known,
  affiliates,
  headings,
  within,
  action,
}: {
  /** Those that can be changed here. */
  affiliations: readonly Affiliation[]
  /** Every one there is, to pick from. */
  known: readonly Affiliation[]
  affiliates: readonly Affiliate[]
  /** Every heading of the documents, as something can be set in it. */
  headings: readonly Option[]
  /** The days they have to go by a change, where that can be said here: null while none is. */
  within?: number | null
  action: EditorAction
}) {
  const [unsaid, affiliation, affiliate] = [useText(LocaleDrafts.AffiliationSetInUnsaid), useText(LocaleDrafts.NewAffiliationExample), useText(LocaleDrafts.NewAffiliateExample)]
  return (
    <EditorForm action={action}>
      <Part title={<LocaleDrafts.WhoIsAffiliated />} note={<LocaleDrafts.WhoIsAffiliatedNote />}>
        <ol className={styles.rows}>
          {affiliates.map(({ id, name, affiliations: is, url }, index) => (
            <li key={id} className={styles.row}>
              <input type="hidden" name={`affiliates.${index}.id`} value={id} />
              <TextField name={`affiliates.${index}.name`} label={<LocaleDrafts.AffiliateName />} defaultValue={name} />
              {known.length > 0 ? (
                <ChecksField
                  key={known.map((one) => one.id).join()}
                  name={`affiliates.${index}.affiliations`}
                  label={<LocaleDrafts.AffiliateIs />}
                  items={known.map((one) => ({ value: one.id, label: one.name || one.id }))}
                  defaultValue={is}
                />
              ) : (
                <p className={`${type.typeSmall} ${styles.note}`}>
                  <LocaleDrafts.AffiliateIsUnsaid />
                </p>
              )}
              <TextField name={`affiliates.${index}.url`} label={<LocaleDrafts.AffiliateUrl />} note={<LocaleDrafts.AffiliateUrlNote />} optional defaultValue={url} />
              <RowControls path="affiliates" index={index} count={1} />
            </li>
          ))}
        </ol>
        <div key={`affiliates-${affiliates.length}`} className={styles.line}>
          <TextField name="wanted.affiliate" label={affiliates.length > 0 ? <LocaleDrafts.NewAffiliate /> : <LocaleDrafts.FirstAffiliate />} optional example={affiliate} />
          <IntentButton icon="add" intent="add:affiliates">
            <LocaleDrafts.AddAffiliate />
          </IntentButton>
        </div>
      </Part>

      {/* What few need to look at twice: which of them each organization is, is ticked beside its name. */}
      <Folded title={<LocaleDrafts.Affiliations />}>
        <p className={`${type.typeBodyUi} ${styles.note}`}>
          <LocaleDrafts.AffiliationsNote />
        </p>
        <ol className={styles.rows}>
          {affiliations.map(({ id, name, setIn }, index) => (
            <li key={id} className={styles.row}>
              <input type="hidden" name={`affiliations.${index}.id`} value={id} />
              <div className={styles.columns}>
                <TextField name={`affiliations.${index}.name`} label={<LocaleDrafts.AffiliationName />} defaultValue={name} />
                <SelectField name={`affiliations.${index}.setIn`} label={<LocaleDrafts.AffiliationSetIn />} items={[{ value: '', label: unsaid }, ...headings]} defaultValue={setIn ?? ''} />
              </div>
              <RowControls path="affiliations" index={index} count={1} />
            </li>
          ))}
        </ol>
        <div key={`affiliations-${affiliations.length}`} className={styles.line}>
          <TextField name="wanted.affiliation" label={affiliations.length > 0 ? <LocaleDrafts.NewAffiliation /> : <LocaleDrafts.AffiliationName />} optional example={affiliation} />
          <IntentButton icon="add" intent="add:affiliations">
            <LocaleDrafts.AddAffiliation />
          </IntentButton>
        </div>
      </Folded>

      {within !== undefined ? (
        <TextField name="changes.affiliatesWithin" label={<LocaleDrafts.PnpAffiliatesWithin />} note={<LocaleDrafts.PnpAffiliatesWithinNote />} optional numeric chars={4} defaultValue={within ?? undefined} />
      ) : null}
      {affiliations.length + affiliates.length > 0 || within !== undefined ? (
        <SaveButton>
          <LocaleDrafts.Save />
        </SaveButton>
      ) : null}
    </EditorForm>
  )
}
