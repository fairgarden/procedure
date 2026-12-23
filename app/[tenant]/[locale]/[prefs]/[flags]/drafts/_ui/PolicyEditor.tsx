'use client'

import type { ReactNode } from 'react'
import { Fieldset, FieldsetLegend } from '@fairgarden/design/forms/fieldset'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import {
  saysWhatIs,
  TOPICS,
  type Comparison,
  type Condition,
  type Fact,
  type Policy,
  type Quantity,
  type Test,
  type Topic,
} from '@fairgarden/procedure/lib/handbook/model'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { asLabel, ChecksField, RadioField, SelectField, TextField, type Option } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { ShareField } from './ShareField'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** Words for the choices every row offers: read once, for a Select takes strings. */
const useWords = () => ({
  topics: {
    membership: useText(LocaleDrafts.TopicMembership),
    voting: useText(LocaleDrafts.TopicVoting),
    officers: useText(LocaleDrafts.TopicOfficers),
    meetings: useText(LocaleDrafts.TopicMeetings),
    amendments: useText(LocaleDrafts.TopicAmendments),
    grievances: useText(LocaleDrafts.TopicGrievances),
    money: useText(LocaleDrafts.TopicMoney),
    staff: useText(LocaleDrafts.TopicStaff),
    programs: useText(LocaleDrafts.TopicPrograms),
    conduct: useText(LocaleDrafts.TopicConduct),
    safety: useText(LocaleDrafts.TopicSafety),
    events: useText(LocaleDrafts.TopicEvents),
    spaces: useText(LocaleDrafts.TopicSpaces),
    volunteers: useText(LocaleDrafts.TopicVolunteers),
    records: useText(LocaleDrafts.TopicRecords),
    communications: useText(LocaleDrafts.TopicCommunications),
    other: useText(LocaleDrafts.TopicOther),
  } satisfies Record<Topic, string>,
  compare: {
    'at-least': useText(LocaleDrafts.CompareAtLeast),
    'more-than': useText(LocaleDrafts.CompareMoreThan),
    'at-most': useText(LocaleDrafts.CompareAtMost),
    'less-than': useText(LocaleDrafts.CompareLessThan),
    equals: useText(LocaleDrafts.CompareEquals),
  } satisfies Record<Comparison, string>,
  types: {
    'yes-no': useText(LocaleDrafts.FactYesNo),
    number: useText(LocaleDrafts.FactNumber),
    money: useText(LocaleDrafts.FactMoney),
    choice: useText(LocaleDrafts.FactChoice),
  } satisfies Record<Fact['type'], string>,
  against: {
    number: useText(LocaleDrafts.AgainstNumber),
    fact: useText(LocaleDrafts.AgainstFact),
    share: useText(LocaleDrafts.AgainstShare),
  },
  labels: {
    'yes-no': useText(LocaleDrafts.FactLabelYesNoExample),
    number: useText(LocaleDrafts.FactLabelNumberExample),
    money: useText(LocaleDrafts.FactLabelMoneyExample),
    choice: useText(LocaleDrafts.FactLabelChoiceExample),
  } satisfies Record<Fact['type'], string>,
  negative: useText(LocaleDrafts.FactNegativeExample),
  unit: useText(LocaleDrafts.FactUnitExample),
  nobody: useText(LocaleDrafts.FactPolicyNone),
  subject: useText(LocaleDrafts.SubjectExample),
  action: useText(LocaleDrafts.ActionExample),
  state: useText(LocaleDrafts.IsWhatExample),
  says: { may: useText(LocaleDrafts.SaysMay), is: useText(LocaleDrafts.SaysIs), are: useText(LocaleDrafts.SaysAre) },
  lead: useText(LocaleDrafts.LeadExample),
  outcome: useText(LocaleDrafts.OutcomeLabelExample),
})
type Words = ReturnType<typeof useWords>

const options = (words: Record<string, string>): Option[] => Object.entries(words).map(([value, label]) => ({ value, label }))

/** A titled part of the form, and what to think about while filling it in. */
export function Part({ title, note, children }: { title: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <Fieldset className={styles.part}>
      <FieldsetLegend>{title}</FieldsetLegend>
      {note ? <p className={`${type.typeBodyUi} ${styles.note}`}>{note}</p> : null}
      {children}
    </Fieldset>
  )
}

function FactRow({ fact, index, count, others, currency, words }: { fact: Fact; index: number; count: number; others: readonly Option[]; currency: string; words: Words }) {
  const name = `facts.${index}`
  return (
    <li className={styles.row}>
      <input type="hidden" name={`${name}.id`} value={fact.id} />
      <div className={styles.columns}>
        <SelectField saves name={`${name}.type`} label={<LocaleDrafts.FactType />} items={options(words.types)} defaultValue={fact.type} />
        <TextField
          name={`${name}.label`}
          label={fact.type === 'yes-no' ? <LocaleDrafts.FactLabelYesNo /> : <LocaleDrafts.FactLabel />}
          example={words.labels[fact.type]}
          defaultValue={fact.label}
        />
        {fact.type === 'yes-no' ? (
          <TextField name={`${name}.negative`} label={<LocaleDrafts.FactNegative />} example={words.negative} defaultValue={fact.negative} />
        ) : null}
        {fact.type === 'number' ? (
          <TextField name={`${name}.unit`} label={<LocaleDrafts.FactUnit />} optional example={words.unit} defaultValue={fact.unit} />
        ) : null}
        {fact.type === 'money' ? <p className={`${type.typeData} ${styles.note}`}>{currency}</p> : null}
      </div>
      {fact.type === 'choice' ? (
        <div className={styles.inner}>
          <p className={type.typeFieldLabel}>
            <LocaleDrafts.FactChoices />
          </p>
          <ul className={styles.rows} data-rows={`${name}.choices`}>
            {fact.choices.map((choice, at) => (
              <li key={choice.id} className={styles.line}>
                <input type="hidden" name={`${name}.choices.${at}.id`} value={choice.id} />
                <TextField name={`${name}.choices.${at}.label`} label={<LocaleDrafts.FactChoiceLabel number={at + 1} />} defaultValue={choice.label} />
                <RowControls path={`${name}.choices`} index={at} count={fact.choices.length} />
              </li>
            ))}
          </ul>
          <div>
            <IntentButton icon="add" intent={`add:${name}.choices`}>
              <LocaleDrafts.AddChoice />
            </IntentButton>
          </div>
        </div>
      ) : null}
      {fact.type === 'yes-no' && others.length > 0 ? (
        <SelectField name={`${name}.policy`} label={<LocaleDrafts.FactPolicy />} note={<LocaleDrafts.FactPolicyNote />} items={[{ value: '', label: words.nobody }, ...others]} defaultValue={fact.policy ?? ''} />
      ) : null}
      <TextField name={`${name}.help`} label={<LocaleDrafts.FactHelp />} optional defaultValue={fact.help} />
      <RowControls path="facts" index={index} count={count} />
    </li>
  )
}

/** What a number is held against, with every way of saying it in the form: which one is read goes by the first choice. */
function QuantityFields({ name, fact, facts, quantity, currency, words }: { name: string; fact: Fact; facts: Fact[]; quantity: Quantity; currency: string; words: Words }) {
  const others = facts.filter(({ id, type }) => id !== fact.id && type === fact.type)
  const kind = 'fact' in quantity ? 'fact' : 'share' in quantity ? 'share' : 'number'
  const of = 'fact' in quantity ? quantity.fact : 'share' in quantity ? quantity.share.of : undefined
  const suffix = fact.type === 'money' ? currency : fact.type === 'number' ? fact.unit : undefined
  return (
    <>
      {others.length > 0 ? (
        <SelectField saves name={`${name}.kind`} label={<LocaleDrafts.TestAgainst />} items={options(words.against)} defaultValue={kind} />
      ) : null}
      {kind === 'number' ? (
        <TextField
          name={`${name}.number`}
          label={<LocaleDrafts.AgainstAmount />}
          numeric
          chars={8}
          suffix={suffix}
          defaultValue={'number' in quantity ? quantity.number : 0}
        />
      ) : null}
      {kind === 'share' ? (
        <ShareField name={name} label={<LocaleDrafts.SharePicked />} value={'share' in quantity ? quantity.share : { numerator: 1, denominator: 2 }} />
      ) : null}
      {kind === 'number' ? null : (
        <SelectField
          name={`${name}.of`}
          label={kind === 'share' ? <LocaleDrafts.ShareOf /> : <LocaleDrafts.AgainstFact />}
          items={others.map(({ id, label }) => ({ value: id, label: asLabel(label) }))}
          defaultValue={of}
        />
      )}
    </>
  )
}

function TestFields({ name, test, facts, currency, words }: { name: string; test: Test; facts: Fact[]; currency: string; words: Words }) {
  const fact = facts.find(({ id }) => id === test.fact)
  return (
    <div className={styles.columns}>
      <SelectField
        saves
        name={`${name}.fact`}
        label={<LocaleDrafts.TestFact />}
        items={facts.map(({ id, label }) => ({ value: id, label: asLabel(label) || id }))}
        defaultValue={test.fact}
      />
      {/* What it was about when this was drawn: the fields beside it are for that, and for nothing else. */}
      {fact ? <input type="hidden" name={`${name}.was`} value={`${fact.id}:${fact.type}`} /> : null}
      {'is' in test ? (
        <RadioField
          name={`${name}.is`}
          label={<LocaleDrafts.TestCompare />}
          items={[
            { value: 'yes', label: <LocaleDrafts.IsTrue /> },
            { value: 'no', label: <LocaleDrafts.IsFalse /> },
          ]}
          defaultValue={test.is ? 'yes' : 'no'}
        />
      ) : null}
      {'compare' in test && fact ? (
        <>
          <SelectField name={`${name}.compare`} label={<LocaleDrafts.TestCompare />} items={options(words.compare)} defaultValue={test.compare} />
          <QuantityFields name={`${name}.to`} fact={fact} facts={facts} quantity={test.to} currency={currency} words={words} />
        </>
      ) : null}
      {'among' in test && fact?.type === 'choice' ? (
        <>
          <RadioField
            name={`${name}.not`}
            label={<LocaleDrafts.Among />}
            items={[
              { value: 'no', label: <LocaleDrafts.AmongIs /> },
              { value: 'yes', label: <LocaleDrafts.AmongIsNot /> },
            ]}
            defaultValue={test.not ? 'yes' : 'no'}
          />
          <ChecksField
            name={`${name}.among`}
            label={asLabel(fact.label)}
            items={fact.choices.map(({ id, label }) => ({ value: id, label }))}
            defaultValue={test.among}
          />
        </>
      ) : null}
    </div>
  )
}

/** The kind of quantity goes in the key: another kind has other fields. */
const testKey = (test: Test, at: number, facts: Fact[]) =>
  [at, test.fact, facts.find(({ id }) => id === test.fact)?.type, 'to' in test ? Object.keys(test.to)[0] : ''].join(':')

function ConditionFields({ name, path, condition, facts, currency, words }: { name: string; path: string; condition: Condition; facts: Fact[]; currency: string; words: Words }) {
  return (
    <div className={styles.inner}>
      {condition.tests.length > 1 ? (
        <RadioField
          name={`${name}.match`}
          label={<LocaleDrafts.Match />}
          items={[
            { value: 'all', label: <LocaleDrafts.WhenAll /> },
            { value: 'any', label: <LocaleDrafts.WhenAny /> },
          ]}
          defaultValue={condition.match}
        />
      ) : (
        <input type="hidden" name={`${name}.match`} value={condition.match} />
      )}
      <ul className={styles.rows} data-rows={path}>
        {condition.tests.map((test, at) => (
          <li key={testKey(test, at, facts)} className={styles.line}>
            <TestFields name={`${name}.tests.${at}`} test={test} facts={facts} currency={currency} words={words} />
            {condition.tests.length > 1 ? <RowControls path={path} index={at} count={1} /> : null}
          </li>
        ))}
      </ul>
      <div>
        <IntentButton icon="add" intent={`add:${path}`} variant="text">
          <LocaleDrafts.AddTest />
        </IntentButton>
      </div>
    </div>
  )
}

/**
 * A policy, as a form: what it is called and about, what has to be known, and
 * the rules. Nobody is told that the second is a schema and the third Rego.
 */
export function PolicyEditor({
  policy,
  others,
  currency,
  action,
  seen,
}: {
  policy: Policy
  /** The policies that could answer one of its questions. */
  others: readonly Option[]
  currency: string
  action: EditorAction
  seen: string
}) {
  const words = useWords()
  return (
    <EditorForm action={action} seen={seen}>
      <Part title={<LocaleDrafts.TheSentence />}>
        <TextField name="title" label={<LocaleDrafts.Title />} defaultValue={policy.title} />
        {policy.kind === 'permission' ? (
          <>
            <TextField name="subject" label={<LocaleDrafts.Subject />} example={words.subject} defaultValue={policy.subject} />
            <TextField
              name="action"
              label={policy.verb === 'are' ? <LocaleDrafts.AreWhat /> : policy.verb === 'is' ? <LocaleDrafts.IsWhat /> : <LocaleDrafts.Action />}
              prefix={policy.verb === 'are' ? <LocaleDrafts.Are /> : policy.verb === 'is' ? <LocaleDrafts.Is /> : <LocaleDrafts.May />}
              example={saysWhatIs(policy) ? words.state : words.action}
              defaultValue={policy.action}
            />
          </>
        ) : null}
        {policy.kind === 'choice' ? <TextField name="lead" label={<LocaleDrafts.Lead />} example={words.lead} defaultValue={policy.lead} /> : null}
        {policy.kind === 'statement' ? <TextField name="text" label={<LocaleDrafts.StatementText />} note={policy.terms?.length ? <LocaleDrafts.StatementTerms /> : undefined} lines={8} defaultValue={policy.text} /> : null}
        {policy.kind === 'permission' ? (
          <Folded title={<LocaleDrafts.SentenceMore />} open={saysWhatIs(policy)}>
            <SelectField name="topic" label={<LocaleDrafts.Topic />} note={<LocaleDrafts.TopicNote />} items={TOPICS.map((topic) => ({ value: topic, label: words.topics[topic] }))} defaultValue={policy.topic} />
            <SelectField
              saves
              name="verb"
              label={<LocaleDrafts.Says />}
              items={[
                { value: 'may', label: words.says.may },
                { value: 'is', label: words.says.is },
                { value: 'are', label: words.says.are },
              ]}
              defaultValue={policy.verb ?? 'may'}
            />
          </Folded>
        ) : (
          <SelectField name="topic" label={<LocaleDrafts.Topic />} note={<LocaleDrafts.TopicNote />} items={TOPICS.map((topic) => ({ value: topic, label: words.topics[topic] }))} defaultValue={policy.topic} />
        )}
      </Part>

      {policy.kind === 'choice' ? (
        <Part title={<LocaleDrafts.Outcomes />} note={<LocaleDrafts.OutcomesNote />}>
          <ul className={styles.rows} data-rows="outcomes">
            {policy.outcomes.map((outcome, index) => (
              <li key={outcome.id} className={styles.line}>
                <input type="hidden" name={`outcomes.${index}.id`} value={outcome.id} />
                <TextField name={`outcomes.${index}.label`} label={<LocaleDrafts.OutcomeLabel number={index + 1} />} example={words.outcome} defaultValue={outcome.label} />
                <RowControls path="outcomes" index={index} count={policy.outcomes.length} />
              </li>
            ))}
          </ul>
          <div>
            <IntentButton icon="add" intent="add:outcomes">
              <LocaleDrafts.AddOutcome />
            </IntentButton>
          </div>
        </Part>
      ) : null}

      {policy.kind === 'statement' ? null : (
        <>
          <Part title={<LocaleDrafts.Facts />} note={<LocaleDrafts.FactsNote />}>
            <ul className={styles.rows} data-rows="facts">
              {policy.facts.map((fact, index) => (
                <FactRow key={`${fact.id}:${fact.type}`} fact={fact} index={index} count={policy.facts.length} others={others} currency={currency} words={words} />
              ))}
            </ul>
            <div>
              <IntentButton icon="add" intent="add:facts.yes_no">
                <LocaleDrafts.AddFact />
              </IntentButton>
            </div>
          </Part>

          <Part
            title={policy.kind === 'permission' ? <LocaleDrafts.RulesPermission /> : <LocaleDrafts.RulesChoice />}
            note={
              policy.facts.length === 0 ? (
                <LocaleDrafts.RulesNeedFacts />
              ) : policy.kind === 'permission' ? (
                <LocaleDrafts.RulesPermissionNote />
              ) : (
                <LocaleDrafts.RulesChoiceNote />
              )
            }
          >
            <ol className={styles.rows} data-rows="rules">
              {(policy.kind === 'permission' ? policy.requirements : policy.cases).map((rule, index, rules) => {
                const name = `rules.${index}`
                return (
                  <li key={rule.id} className={styles.row}>
                    <input type="hidden" name={`${name}.id`} value={rule.id} />
                    <p className={type.typeSubhead}>
                      {policy.kind === 'permission' ? <LocaleDrafts.Requirement number={index + 1} /> : <LocaleDrafts.Case number={index + 1} />}
                    </p>
                    <ConditionFields name={`${name}.condition`} path={`${name}.tests`} condition={rule.condition} facts={policy.facts} currency={currency} words={words} />
                    {'outcome' in rule && policy.kind === 'choice' ? (
                      <SelectField
                        name={`${name}.outcome`}
                        label={<LocaleDrafts.CaseOutcome />}
                        items={policy.outcomes.map(({ id, label }, at) => ({ value: id, label: label || String(at + 1) }))}
                        defaultValue={rule.outcome}
                      />
                    ) : null}
                    {policy.kind === 'permission' && !('outcome' in rule) ? (
                      <>
                        {rule.unless ? (
                          <div className={styles.exception}>
                            <p className={type.typeFieldLabel}>
                              <LocaleDrafts.Unless />
                            </p>
                            <ConditionFields name={`${name}.unless`} path={`${name}.unless.tests`} condition={rule.unless} facts={policy.facts} currency={currency} words={words} />
                            <div>
                              <IntentButton icon="close" intent={`remove:${name}.unless`} variant="text" destructive>
                                <LocaleDrafts.RemoveException />
                              </IntentButton>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <IntentButton icon="add" intent={`add:${name}.unless`} variant="text">
                              <LocaleDrafts.AddUnless />
                            </IntentButton>
                          </div>
                        )}
                        <TextField name={`${name}.reason`} label={<LocaleDrafts.Reason />} note={<LocaleDrafts.ReasonNote />} optional defaultValue={rule.reason} />
                      </>
                    ) : null}
                    <RowControls path="rules" index={index} count={rules.length} />
                  </li>
                )
              })}
            </ol>
            {policy.facts.length > 0 ? (
              <div>
                <IntentButton icon="add" intent="add:rules">{policy.kind === 'permission' ? <LocaleDrafts.AddRequirement /> : <LocaleDrafts.AddCase />}</IntentButton>
              </div>
            ) : null}
            {policy.kind === 'choice' ? (
              <SelectField
                key={policy.outcomes.map(({ id }) => id).join()}
                name="otherwise"
                label={<LocaleDrafts.OtherwiseOutcome />}
                items={policy.outcomes.map(({ id, label }, at) => ({ value: id, label: label || String(at + 1) }))}
                defaultValue={policy.otherwise}
              />
            ) : null}
          </Part>
        </>
      )}

      <TextField name="purpose" label={<LocaleDrafts.Purpose />} optional lines={3} defaultValue={policy.purpose} />
      <TextField name="notes" label={<LocaleDrafts.Notes />} optional lines={3} defaultValue={policy.notes} />
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
