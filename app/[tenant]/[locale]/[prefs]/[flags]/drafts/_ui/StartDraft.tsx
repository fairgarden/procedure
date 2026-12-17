'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Autocomplete } from '@fairgarden/design/forms/autocomplete'
import { Button } from '@fairgarden/design/actions/button'
import { Field, FieldDescription, FieldLabel } from '@fairgarden/design/forms/field'
import type from '@fairgarden/design/utils/type.module.css'
import { useText } from '@fairgarden/localization/locale'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { suggest, type Candidate } from '@fairgarden/procedure/lib/handbook/suggest'
import { EditorForm } from '@fairgarden/procedure/lib/ui/EditorForm'
import { ChecksField, TextField } from '@fairgarden/procedure/lib/ui/fields'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'
import items from '@fairgarden/procedure/lib/ui/items.module.css'

/** How many are in view without opening the list. */
const SHOWN = 3

/**
 * Starting a draft. What it is about is typed, and what there is already about
 * that comes up as it is: questions to answer, or an example. Picking one
 * starts from it; anything else starts blank.
 */
export function StartDraft({
  action,
  candidates,
  blanks,
  groups,
}: {
  action: EditorAction
  candidates: readonly Candidate[]
  /** To fill in, for something nothing else is about. */
  blanks: readonly Candidate[]
  groups: readonly { value: string; label: ReactNode }[]
}) {
  const [title, setTitle] = useState('')
  const [picked, setPicked] = useState<Candidate>()
  const example = useText(LocaleDrafts.DraftTitleExample)
  const found = useMemo(() => suggest(title, candidates), [title, candidates])
  const options = useMemo(() => found.map((candidate) => ({ value: candidate.title })), [found])

  return (
    <EditorForm action={action}>
      <Field name="title">
        <FieldLabel>
          <LocaleDrafts.DraftTitle />
        </FieldLabel>
        <Autocomplete
          // Ranked already, by more than the letters in it.
          items={options}
          filter={null}
          value={title}
          onValueChange={(value, { reason }) => {
            setTitle(value)
            // Picked from the list, rather than typed the same.
            if (reason === 'item-press') setPicked(candidates.find((candidate) => candidate.title === value))
          }}
          placeholder={example}
          clearLabel={<LocaleDrafts.DraftTitleClear />}
          emptyText={<LocaleDrafts.DraftTitleNone />}
        />
        <FieldDescription>
          <LocaleDrafts.DraftTitleNote />
        </FieldDescription>
      </Field>
      {picked ? (
        <div className={styles.seat}>
          <input type="hidden" name="start" value={picked.start} />
          <strong>
            <LocaleDrafts.DraftStartsWith title={picked.title} />
          </strong>
          <Button type="button" variant="text" size="sm" onClick={() => setPicked(undefined)}>
            <LocaleDrafts.DraftStartsBlank />
          </Button>
        </div>
      ) : null}
      {/* In view before anything is typed, and each a way to start by itself: the rest can be said later. */}
      {picked ? null : (
        <div className={styles.inner}>
          <h3 className={type.typeSubhead}>{found.length > 0 ? <LocaleDrafts.DraftSuggested /> : <LocaleDrafts.DraftShapes />}</h3>
          <ul className={items.items}>
            {(found.length > 0 ? found : blanks).slice(0, SHOWN).map((candidate) => (
              <li key={candidate.start} className={items.item}>
                <div className={items.offer}>
                  <div className={items.text}>
                    <p className={items.title}>{candidate.title}</p>
                    <p className={items.about}>{candidate.about}</p>
                  </div>
                  <Button type="submit" name="start" value={candidate.start} size="sm">
                    <LocaleDrafts.DraftStartWith />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Folded title={<LocaleDrafts.DraftMore />}>
        <TextField name="summary" label={<LocaleDrafts.DraftSummary />} note={<LocaleDrafts.DraftSummaryNote />} optional lines={3} />
        <ChecksField name="groups" label={<LocaleDrafts.DraftGroups />} note={<LocaleDrafts.DraftGroupsNote />} items={groups} />
      </Folded>
      <div className={styles.buttons}>
        <Button type="submit" variant="solid">
          <LocaleDrafts.CreateDraft />
        </Button>
        <Button type="submit" name="with" value="agent">
          <LocaleDrafts.CreateDraftWithAgent />
        </Button>
      </div>
    </EditorForm>
  )
}
