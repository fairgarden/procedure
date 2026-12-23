'use client'

import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { DecidingPolicy, Example, FactValue, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, FactFields, RadioField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** A permission's yes or no, in its own words: "May borrow a tool", "Is not in good standing". */
function Verdict({ policy: { verb, action }, yes }: { policy: PermissionPolicy; yes: boolean }) {
  if (verb === 'is') return yes ? <LocaleDrafts.TheyAre action={action} /> : <LocaleDrafts.TheyAreNot action={action} />
  if (verb === 'are') return yes ? <LocaleDrafts.TheyArePlural action={action} /> : <LocaleDrafts.TheyAreNotPlural action={action} />
  return yes ? <LocaleDrafts.TheyMay action={action} /> : <LocaleDrafts.TheyMayNot action={action} />
}

/** A situation, and what should happen in it. `reasons` are its requirements, in words. */
export function ExampleForm({
  policy,
  currency,
  example,
  reasons,
  action,
  seen,
}: {
  policy: DecidingPolicy
  currency: string
  example?: Example
  reasons: readonly { value: string; label: string }[]
  action: EditorAction
  seen: string
}) {
  const named = useText(LocaleDrafts.ExampleTitleExample)
  const { expect } = example ?? {}
  const answer = expect && ('allow' in expect ? (expect.allow ? 'yes' : 'no') : expect.outcome)
  return (
    <EditorForm action={action} seen={seen}>
      <TextField name="title" label={<LocaleDrafts.ExampleTitle />} example={named} defaultValue={example?.title} />
      <FactFields facts={policy.facts} currency={currency} values={example?.facts} prefix="facts" />
      <RadioField
        name="answer"
        label={<LocaleDrafts.ExampleAnswer />}
        items={
          policy.kind === 'permission'
            ? [
                { value: 'yes', label: <Verdict policy={policy} yes /> },
                { value: 'no', label: <Verdict policy={policy} yes={false} /> },
              ]
            : policy.outcomes.map(({ id, label }) => ({ value: id, label }))
        }
        defaultValue={answer}
      />
      {/* Only once it is a no: before that there is nothing to give a reason for. */}
      {answer === 'no' && reasons.length > 1 && expect && 'allow' in expect ? (
        <ChecksField name="because" label={<LocaleDrafts.ExampleBecause />} note={<LocaleDrafts.ExampleBecauseNote />} items={reasons} defaultValue={expect.because} />
      ) : null}
      <SaveButton>
        <LocaleDrafts.SaveExample />
      </SaveButton>
      {example ? (
        <div>
          <IntentButton icon="delete" intent="remove" variant="text">
            <Locale.Remove />
          </IntentButton>
        </div>
      ) : null}
    </EditorForm>
  )
}

/**
 * A situation suggested for a policy, to be answered: what should happen is
 * the one thing it does not say, for whoever is writing to decide.
 */
export function SuggestedExample({
  policy,
  title,
  facts,
  situation,
  action,
  seen,
}: {
  policy: DecidingPolicy
  title: string
  facts: Readonly<Record<string, FactValue>>
  situation: string
  action: EditorAction
  seen: string
}) {
  return (
    <EditorForm action={action} seen={seen} quiet>
      <input type="hidden" name="title" value={title} />
      {Object.entries(facts).map(([id, value]) => (
        <input key={id} type="hidden" name={`facts.${id}`} value={typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value)} />
      ))}
      <p className={styles.situation}>{situation}</p>
      <div className={styles.buttons}>
        {policy.kind === 'permission' ? (
          <>
            <IntentButton intent="answer:yes">
              <Verdict policy={policy} yes />
            </IntentButton>
            <IntentButton intent="answer:no">
              <Verdict policy={policy} yes={false} />
            </IntentButton>
          </>
        ) : (
          policy.outcomes.map(({ id, label }) => (
            <IntentButton key={id} intent={`answer:${id}`}>
              {label}
            </IntentButton>
          ))
        )}
      </div>
    </EditorForm>
  )
}
