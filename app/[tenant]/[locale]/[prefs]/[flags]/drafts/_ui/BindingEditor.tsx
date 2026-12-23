'use client'

import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import type { Fact, FactValue } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, FactFields, SelectField, TextField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Part } from './PolicyEditor'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

const Signed = ({ defaultValue }: { defaultValue: boolean }) => (
  <ChecksField name="signed" label={<LocaleDrafts.BindingSigned />} note={<LocaleDrafts.BindingSignedNote />} items={[{ value: 'yes', label: <LocaleDrafts.BindingSignedYes /> }]} defaultValue={defaultValue ? ['yes'] : []} />
)

/** Bind somebody: whom, and to what. What is settled for them, in which words, and whether both sign, comes after. */
export function StartBinding({ whos, documents, action }: { /** Every affiliate, and each kind of them. */ whos: readonly Option[]; /** What there is to be bound to. */ documents: readonly Option[]; action: EditorAction }) {
  return (
    <EditorForm action={action} enter="start" quiet>
      {/* As an agreement is, until somebody says on its own page that this one is not. */}
      <input type="hidden" name="signed" value="yes" />
      <div className={styles.columns}>
        <SelectField name="who" label={<LocaleDrafts.BindingStartWho />} items={whos} />
        <SelectField name="to" label={<LocaleDrafts.BindingStartTo />} items={documents} />
      </div>
      <div className={styles.buttons}>
        <IntentButton intent="start" icon="add" size="md">
          <LocaleDrafts.StartBinding />
        </IntentButton>
      </div>
    </EditorForm>
  )
}

/** A policy that binds somebody: whom it binds, to what, what it settles for them, and its words. */
export function BindingEditor({
  binding,
  whos,
  documents,
  policies,
  titles,
  settled,
  open,
  currency,
  action,
  seen,
}: {
  binding: BindingPolicy
  whos: readonly Option[]
  documents: readonly Option[]
  policies: readonly Option[]
  /** What each thing they are bound to is called, in order. */
  titles: readonly string[]
  /** What it settles of what those policies ask, and what it could, by the policy that asks it first. */
  settled: readonly { fact: Fact; value: FactValue }[]
  open: readonly { title: string; facts: readonly Fact[] }[]
  currency: string
  action: EditorAction
  seen: string
}) {
  const { binds, title, text, purpose, notes } = binding
  return (
    <EditorForm action={action} seen={seen}>
      <Part title={<LocaleDrafts.BindingWhoTitle />}>
        <SelectField saves name="who" label={<LocaleDrafts.BindingWho />} items={whos} defaultValue={binds.who} />
        {binds.who.startsWith('affiliate:') ? <Signed key={String(binds.signings !== undefined)} defaultValue={binds.signings !== undefined} /> : null}
      </Part>

      <Part title={<LocaleDrafts.BindingTo />}>
        <ul className={styles.rows}>
          {binds.to.map((to, index) => (
            <li key={to} className={styles.line}>
              <input type="hidden" name={`to.${index}.at`} value={to} />
              <span>{titles[index]}</span>
              {binds.to.length > 1 ? <RowControls path="to" index={index} count={1} /> : null}
            </li>
          ))}
        </ul>
        <Folded title={<LocaleDrafts.BindingMore />}>
          <div key={binds.to.length} className={styles.inner}>
            <div className={styles.line}>
              <SelectField name="wanted.document" label={<LocaleDrafts.BindingMoreDocument />} items={documents} />
              <IntentButton icon="add" intent="add:to.document">
                <LocaleDrafts.BindingAdd />
              </IntentButton>
            </div>
            <div className={styles.line}>
              <SelectField name="wanted.policy" label={<LocaleDrafts.BindingMorePolicy />} items={policies} />
              <IntentButton icon="add" intent="add:to.policy">
                <LocaleDrafts.BindingAdd />
              </IntentButton>
            </div>
          </div>
        </Folded>
      </Part>

      {settled.length + open.length > 0 ? (
        <Part title={<LocaleDrafts.BindingTerms />} note={<LocaleDrafts.BindingTermsNote />}>
          <ul className={styles.rows}>
            {settled.map(({ fact, value }) => (
              <li key={fact.id} className={styles.row}>
                <FactFields facts={[fact]} currency={currency} values={{ [fact.id]: value }} prefix="terms" />
                <div className={styles.buttons}>
                  <IntentButton intent={`clear:${fact.id}`}>
                    <LocaleDrafts.BindingClear />
                  </IntentButton>
                </div>
              </li>
            ))}
          </ul>
          {open.map(({ title: asks, facts }) => (
            <Folded key={asks} title={<LocaleDrafts.BindingSettleMore title={asks} />}>
              <div className={styles.inner}>
                <FactFields facts={facts} currency={currency} prefix="terms" />
                <div className={styles.buttons}>
                  <IntentButton intent="save">
                    <LocaleDrafts.BindingSettle />
                  </IntentButton>
                </div>
              </div>
            </Folded>
          ))}
        </Part>
      ) : null}

      <Part title={<LocaleDrafts.BindingWords />}>
        <TextField key={`title ${title}`} name="title" label={<LocaleDrafts.Title />} defaultValue={title} />
        <TextField key={`text ${text}`} name="text" label={<LocaleDrafts.StatementText />} note={<LocaleDrafts.BindingWordsNote />} lines={8} defaultValue={text} />
        <Folded title={<LocaleDrafts.BindingWhyTitle />}>
          <div className={styles.inner}>
            <TextField name="purpose" label={<LocaleDrafts.Purpose />} optional lines={3} defaultValue={purpose} />
            <TextField name="notes" label={<LocaleDrafts.Notes />} optional lines={3} defaultValue={notes} />
          </div>
        </Folded>
      </Part>
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
