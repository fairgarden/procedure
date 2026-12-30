'use client'

import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LONGEST_NAME } from '@fairgarden/procedure/lib/handbook/limits'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { EditorForm, IntentButton, RowControls, SaveButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { RadioField, SelectField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { sectionPlace } from './places'
import { Part } from './PolicyEditor'
import type { KnownPolicy } from './ProcedureEditor'
import { ShareField } from './ShareField'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** The bylaws: articles and their sections, some of them policies; and what it takes to change any of it. */
export function BylawsEditor({
  bylaws,
  after = 0,
  changing = true,
  policies,
  prompts,
  draft,
  action,
  seen,
}: {
  bylaws: Handbook['bylaws']
  /** How many articles there are before these, which are not to be changed here: they are numbered on from there. */
  after?: number
  /** Whether what it takes to change them can be changed here. */
  changing?: boolean
  /** For each of the basics, what a section settling it could say. */
  prompts: Readonly<Record<string, string>>
  policies: readonly KnownPolicy[]
  draft: string
  action: EditorAction
  seen: string
}) {
  const words = { write: useText(LocaleDrafts.WritePolicyExample) }
  const kinds = [
    { value: 'permission', label: useText(LocaleDrafts.KindPermission) },
    { value: 'choice', label: useText(LocaleDrafts.KindChoice) },
    { value: 'statement', label: useText(LocaleDrafts.KindStatement) },
  ]
  const known = new Map(policies.map((policy) => [policy.id, policy]))
  const { articles, changes } = bylaws

  return (
    <EditorForm action={action} seen={seen}>
      <ol className={styles.rows} data-rows="articles">
        {articles.map((article, index) => {
          const name = `articles.${index}`
          return (
            <li key={article.id} className={styles.row}>
              <Part title={<LocaleDrafts.Article number={after + index + 1} />}>
                <input type="hidden" name={`${name}.id`} value={article.id} />
                <TextField name={`${name}.title`} label={<LocaleDrafts.ArticleTitle />} defaultValue={article.title} />
                <ol className={styles.rows} data-rows={`${name}.sections`}>
                  {article.sections.map((section, at) => {
                    const policy = section.policy ? known.get(section.policy) : undefined
                    return (
                      <li key={section.id} id={sectionPlace(article.id, section.id)} className={styles.exception}>
                        <input type="hidden" name={`${name}.sections.${at}.id`} value={section.id} />
                        {section.policy ? <input type="hidden" name={`${name}.sections.${at}.policy`} value={section.policy} /> : null}
                        <TextField name={`${name}.sections.${at}.title`} label={<LocaleDrafts.Section number={`${after + index + 1}.${at + 1}`} />} defaultValue={section.title} />
                        {policy ? (
                          <p className={type.typeBodyUi}>
                            <LocaleDrafts.SectionHasPolicy />{' '}
                            <TextLink render={<Link href={`/drafts/${draft}/policies/${policy.id}`} />}>{policy.title}</TextLink>
                          </p>
                        ) : null}
                        <TextField
                          name={`${name}.sections.${at}.text`}
                          label={<LocaleDrafts.SectionText />}
                          // Words here are printed, and binding, in place of the rule's own: an empty box under a rule is not bylaws with nothing in them, and one with words in it is no extra.
                          note={policy ? section.text ? <LocaleDrafts.SectionTextBinding /> : <LocaleDrafts.SectionTextInstead /> : section.covers && prompts[section.covers] ? <LocaleDrafts.SectionPrompts prompts={prompts[section.covers]} /> : undefined}
                          optional={Boolean(policy)}
                          lines={4}
                          defaultValue={section.text}
                        />
                        <RowControls path={`${name}.sections`} index={at} count={article.sections.length} />
                      </li>
                    )
                  })}
                </ol>
                <div>
                  <IntentButton icon="add" intent={`add:${name}.sections`}>
                    <LocaleDrafts.AddSection />
                  </IntentButton>
                </div>
              </Part>
              <RowControls path="articles" index={index} count={articles.length} />
            </li>
          )
        })}
      </ol>
      <div>
        <IntentButton icon="add" intent="add:articles">
          <LocaleDrafts.AddArticle />
        </IntentButton>
      </div>

      {articles.length > 0 ? (
        <Part title={<LocaleDrafts.NewSectionPolicy />}>
          <div className={styles.columns}>
            <TextField name="write.title" label={<LocaleDrafts.WritePolicyTitle />} optional example={words.write} />
            <SelectField name="write.kind" label={<LocaleDrafts.WritePolicyKind />} items={kinds} defaultValue="permission" />
            <SelectField
              key={articles.map(({ id }) => id).join()}
              name="write.article"
              label={<LocaleDrafts.InArticle />}
              items={articles.map(({ id, title }, index) => ({ value: id, label: title || String(after + index + 1) }))}
              defaultValue={articles.at(-1)!.id}
            />
          </div>
          <div>
            <IntentButton intent="write:section">
              <LocaleDrafts.Write />
            </IntentButton>
          </div>
        </Part>
      ) : null}

      {changing ? (
        <Part title={<LocaleDrafts.ChangesTitle />} note={<LocaleDrafts.ChangesNote />}>
          <TextField name="changes.noticeDays" label={<LocaleDrafts.NoticeDays />} numeric chars={4} defaultValue={changes.noticeDays} />
          <div className={styles.columns}>
            <RadioField
              name="changes.votes.rule"
              label={<LocaleDrafts.VotesNeeded />}
              items={[
                { value: 'more-than', label: <LocaleDrafts.VotesMoreThan /> },
                { value: 'at-least', label: <LocaleDrafts.VotesAtLeast /> },
              ]}
              defaultValue={changes.votes.atLeast ? 'at-least' : 'more-than'}
            />
            <ShareField name="changes.votes" label={<LocaleDrafts.VotesShare />} value={changes.votes} />
          </div>
          <div className={styles.columns}>
            <RadioField
              name="changes.quorate"
              label={<LocaleDrafts.Quorum />}
              items={[
                { value: 'yes', label: <LocaleDrafts.QuorumYes /> },
                { value: 'no', label: <LocaleDrafts.QuorumNo /> },
              ]}
              defaultValue={changes.quorum ? 'yes' : 'no'}
            />
            <ShareField name="changes.quorum" label={<LocaleDrafts.QuorumShare />} value={changes.quorum ?? { numerator: 1, denominator: 10 }} />
          </div>
          <div className={styles.columns}>
            <RadioField
              name="changes.unannounced"
              label={<LocaleDrafts.Unannounced />}
              items={[
                { value: 'yes', label: <LocaleDrafts.UnannouncedYes /> },
                { value: 'no', label: <LocaleDrafts.QuorumNo /> },
              ]}
              defaultValue={changes.withoutNotice ? 'yes' : 'no'}
            />
            <ShareField name="changes.withoutNotice" label={<LocaleDrafts.UnannouncedShare />} value={changes.withoutNotice ?? { numerator: 1, denominator: 2 }} />
          </div>
          <RadioField
            name="changes.atMeeting"
            label={<LocaleDrafts.AtMeeting />}
            note={<LocaleDrafts.AtMeetingNote />}
            items={[
              { value: 'as-sent', label: <LocaleDrafts.AtMeetingAsSent /> },
              { value: 'within', label: <LocaleDrafts.AtMeetingWithin /> },
            ]}
            defaultValue={changes.atMeeting}
          />
          <TextField name="changes.consent" most={LONGEST_NAME} label={<LocaleDrafts.ChangesConsent />} note={<LocaleDrafts.ChangesConsentNote />} optional defaultValue={changes.consent} />
        </Part>
      ) : null}
      <SaveButton>
        <LocaleDrafts.Save />
      </SaveButton>
    </EditorForm>
  )
}
