'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Field, FieldDescription, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { suggest, suggestOurs, type Candidate } from '@fairgarden/procedure/lib/handbook/suggest'
import { MOST } from '@fairgarden/procedure/lib/forms/limits'
import { EditorForm } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import items from '@fairgarden/procedure/lib/ui/items.module.css'

/** How many are in view without opening the list. */
const SHOWN = 3

/** Some of them, each a way to start by itself. */
function Offers({ title, candidates, button }: { title: ReactNode; candidates: readonly Candidate[]; button: ReactNode }) {
  return (
    <>
      <h3 className={type.typeSubhead}>{title}</h3>
      <ul className={items.items}>
        {candidates.map((candidate) => (
          <li key={candidate.start} className={items.item}>
            <div className={items.offer}>
              <div className={items.text}>
                <p className={items.title}>{candidate.title}</p>
                <p className={items.about}>{candidate.about}</p>
              </div>
              <Button type="submit" name="start" value={candidate.start} size="sm">
                {button}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * Starting a draft. What it is about is typed, and what there is already about
 * that comes up under it as it is: what the group has, to change, and then
 * questions to answer, or an example. Anything else starts blank.
 */
export function StartDraft({
  action,
  ours,
  candidates,
  blanks,
  groups,
}: {
  action: EditorAction
  /** What the group has already, to change. */
  ours: readonly Candidate[]
  candidates: readonly Candidate[]
  /** To fill in, for something nothing else is about. */
  blanks: readonly Candidate[]
  groups: readonly { value: string; label: ReactNode }[]
}) {
  const [title, setTitle] = useState('')
  const example = useText(LocaleDrafts.DraftTitleExample)
  const found = useMemo(() => suggest(title, candidates), [title, candidates])
  // What they have comes before what they could add: most drafts, after the first, change something.
  const had = useMemo(() => suggestOurs(title, ours), [title, ours])
  const offered = found.length > 0 || had.length > 0 ? found : blanks

  return (
    <EditorForm action={action}>
      <Field name="title">
        <FieldLabel>
          <LocaleDrafts.DraftTitle />
        </FieldLabel>
        <Input value={title} onChange={(event) => setTitle(event.currentTarget.value)} placeholder={example} autoComplete="off" />
        <FieldDescription>
          <LocaleDrafts.DraftTitleNote />
        </FieldDescription>
      </Field>
      {/* In view before anything is typed, and each a way to start by itself: the rest can be said later. */}
      <div className={styles.inner}>
        {had.length > 0 ? <Offers title={<LocaleDrafts.DraftHad />} candidates={had} button={<LocaleDrafts.DraftChangeThis />} /> : null}
        {offered.length > 0 ? (
          <Offers
            title={had.length > 0 ? <LocaleDrafts.DraftToAdd /> : found.length > 0 ? <LocaleDrafts.DraftSuggested /> : <LocaleDrafts.DraftShapes />}
            candidates={offered.slice(0, SHOWN)}
            button={<LocaleDrafts.DraftStartWith />}
          />
        ) : null}
      </div>
      <Folded title={<LocaleDrafts.DraftMore />}>
        <TextField name="summary" label={<LocaleDrafts.DraftSummary />} note={<LocaleDrafts.DraftSummaryNote />} optional lines={3} most={MOST.summary} />
        <ChecksField name="groups" label={<LocaleDrafts.DraftGroups />} note={<LocaleDrafts.DraftGroupsNote />} items={groups} />
      </Folded>
      <div className={styles.buttons}>
        <Button type="submit" variant="solid">
          <LocaleDrafts.CreateDraft />
        </Button>
        <Button icon="smart_toy" type="submit" name="with" value="agent">
          <LocaleDrafts.CreateDraftWithAgent />
        </Button>
      </div>
    </EditorForm>
  )
}
