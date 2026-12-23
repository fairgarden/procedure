'use client'

import type from '@fairgarden/design/utils/type.module.css'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Policy, Procedure } from '@fairgarden/procedure/lib/handbook/model'
import type { Who } from '@fairgarden/procedure/lib/handbook/who'
import { Link } from '@fairgarden/procedure/lib/link'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Part } from './PolicyEditor'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** What a step needs to know of a policy: the documents hold the rest. */
export type KnownPolicy = Pick<Policy, 'id' | 'title' | 'kind'>

/**
 * A procedure, written the way it happens: who does what, and then what. Each
 * step asks whether anything has to be decided there, and that is where a
 * policy comes from; nobody has to sit down and think of one.
 */
export function ProcedureEditor({
  procedure,
  policies,
  who,
  draft,
  action,
  seen,
}: {
  procedure: Procedure
  policies: readonly KnownPolicy[]
  /** Whoever there is to do a step, and the parts other steps have somebody play. */
  who: Who
  draft: string
  action: EditorAction
  seen: string
}) {
  const words = {
    trigger: useText(LocaleDrafts.TriggerExample),
    outcome: useText(LocaleDrafts.OutcomeExample),
    actor: useText(LocaleDrafts.StepActorExample),
    action: useText(LocaleDrafts.StepActionExample),
    write: useText(LocaleDrafts.WritePolicyExample),
    otherwise: useText(LocaleDrafts.OtherwiseExample),
    choose: useText(LocaleDrafts.ChoosePolicy),
    next: useText(LocaleDrafts.GoToNext),
    end: useText(LocaleDrafts.GoToEnd),
  }
  const kinds = [
    { value: 'permission', label: useText(LocaleDrafts.KindPermission) },
    { value: 'choice', label: useText(LocaleDrafts.KindChoice) },
    { value: 'statement', label: useText(LocaleDrafts.KindStatement) },
  ]
  const known = new Map(policies.map((policy) => [policy.id, policy]))
  const { steps } = procedure

  return (
    <EditorForm action={action} seen={seen}>
      <TextField name="title" label={<LocaleDrafts.Title />} defaultValue={procedure.title} />
      <Part title={<LocaleDrafts.Steps />} note={<LocaleDrafts.StepsNote />}>
        <ol className={styles.rows} data-rows="steps">
          {steps.map((step, index) => {
            const name = `steps.${index}`
            const free = policies.filter(({ id }) => !step.policies.some(({ policy }) => policy === id))
            return (
              <li key={step.id} className={styles.row}>
                <input type="hidden" name={`${name}.id`} value={step.id} />
                <p className={type.typeSubhead}>
                  <LocaleDrafts.Step number={index + 1} />
                </p>
                <div className={styles.inner}>
                  <TextField name={`${name}.actor`} label={<LocaleDrafts.StepActor />} note={index === 0 ? <LocaleDrafts.StepActorNote /> : undefined} who={who} example={words.actor} defaultValue={step.actor} />
                  <TextField name={`${name}.action`} label={<LocaleDrafts.StepAction />} lines={2} example={words.action} defaultValue={step.action} />
                </div>
                {step.policies.length > 0 ? (
                  <p className={styles.note}>
                    <LocaleDrafts.StepTurnsOn policies={step.policies.map(({ policy }) => known.get(policy)?.title ?? policy).join(', ')} />
                  </p>
                ) : null}
                {/* Open for somebody writing it from nothing, whose next thing to say is in there. */}
                <Folded title={<LocaleDrafts.StepMore />} open={!step.action}>
                  <TextField name={`${name}.details`} label={<LocaleDrafts.StepDetails />} optional lines={3} defaultValue={step.details} />
                  <div className={styles.exception}>
                    <p className={type.typeFieldLabel}>
                      <LocaleDrafts.StepPolicies />
                    </p>
                    {step.policies.map((used, at) => (
                      <div key={used.policy} className={styles.inner}>
                        <input type="hidden" name={`${name}.policies.${at}.policy`} value={used.policy} />
                        <p>
                          <TextLink render={<Link href={`/drafts/${draft}/policies/${used.policy}`} />}>{known.get(used.policy)?.title ?? used.policy}</TextLink>
                        </p>
                        {known.get(used.policy)?.kind === 'permission' ? (
                          <div className={styles.columns}>
                            <TextField
                              name={`${name}.policies.${at}.otherwise`}
                              label={<LocaleDrafts.Otherwise />}
                              example={words.otherwise}
                              defaultValue={used.otherwise}
                            />
                            <SelectField
                              name={`${name}.policies.${at}.goTo`}
                              label={<LocaleDrafts.GoTo />}
                              items={[
                                { value: '', label: words.next },
                                { value: 'end', label: words.end },
                                ...steps.flatMap((other, to) => (other.id === step.id ? [] : [{ value: other.id, label: `${to + 1}. ${other.actor} ${other.action}` }])),
                              ]}
                              defaultValue={used.goTo ?? ''}
                            />
                          </div>
                        ) : null}
                        <RowControls path={`${name}.policies`} index={at} count={1} />
                      </div>
                    ))}
                    <p className={`${type.typeBodyUi} ${styles.note}`}>
                      <LocaleDrafts.StepAsks />
                    </p>
                    <div className={styles.columns}>
                      <TextField name={`${name}.write.title`} label={<LocaleDrafts.WritePolicyTitle />} optional example={words.write} />
                      <SelectField name={`${name}.write.kind`} label={<LocaleDrafts.WritePolicyKind />} items={kinds} defaultValue="permission" />
                    </div>
                    <div>
                      <IntentButton intent={`write:${name}`}>
                        <LocaleDrafts.WritePolicy />
                      </IntentButton>
                    </div>
                    {free.length > 0 ? (
                      <div className={styles.line}>
                        <SelectField
                          // Chosen once: what was used is not offered again.
                          key={free.map(({ id }) => id).join()}
                          name={`${name}.use.policy`}
                          label={<LocaleDrafts.UsePolicy />}
                          placeholder={words.choose}
                          items={free.map(({ id, title }) => ({ value: id, label: title }))}
                        />
                        <IntentButton intent={`use:${name}.policies`}>
                          <LocaleDrafts.Use />
                        </IntentButton>
                      </div>
                    ) : null}
                  </div>
                </Folded>
                <RowControls path="steps" index={index} count={steps.length} />
              </li>
            )
          })}
        </ol>
        <div>
          <IntentButton icon="add" intent="add:steps">
            <LocaleDrafts.AddStep />
          </IntentButton>
        </div>
      </Part>

      <Folded title={<LocaleDrafts.ProcedureMore />}>
        <TextField name="trigger" label={<LocaleDrafts.Trigger />} optional example={words.trigger} defaultValue={procedure.trigger} />
        <TextField name="outcome" label={<LocaleDrafts.Outcome />} optional example={words.outcome} defaultValue={procedure.outcome} />
        <TextField name="purpose" label={<LocaleDrafts.Purpose />} optional lines={3} defaultValue={procedure.purpose} />
      </Folded>
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
