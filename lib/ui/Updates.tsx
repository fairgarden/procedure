import { Button } from '@fairgarden/design/actions/button'
import { TextDiff } from '@fairgarden/design/content/text-diff'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { sidesOf } from '@fairgarden/procedure/lib/handbook/text'
import type { Changed, Update } from '@fairgarden/procedure/lib/handbook/updates'
import { Link } from '@fairgarden/procedure/lib/link'
import { IntentButton } from './EditorForm'
import { OneButton } from './OneButton'
import { Note, Section, Stack } from './Page'
import { wholeTimes } from './whole-times'

/** The documents with one thing as it would be written now. */
const withNext = (handbook: Handbook, { kind, id, next }: Changed): Handbook => {
  const after = structuredClone(handbook)
  ;(after[kind] as Record<string, unknown>)[id] = next
  return after
}

const EDITED = {
  no: Locale.UpdateUntouched,
  yes: Locale.UpdateEdited,
  unknown: Locale.UpdateMaybeEdited,
  new: Locale.UpdateAdded,
}

/** One thing as it is, and as it would be written now; to use in a draft, or keep. */
function Thing({ changed, handbook, settle, inDraft }: { changed: Changed; handbook: Handbook; settle: EditorAction; inDraft: boolean }) {
  const Edited = EDITED[changed.edited]
  // Something new is had or not, rather than ours or theirs.
  const added = changed.edited === 'new'
  const keep = added ? <Locale.UpdateLeaveOut /> : <Locale.UpdateKeep />
  return (
    <Stack tight>
      <h3 className={type.typeSubhead}>{changed.title}</h3>
      <Note>
        <Edited />
      </Note>
      <TextDiff
        {...wholeTimes(sidesOf(handbook, withNext(handbook, changed), changed.path))}
        deletedLabel={<Locale.Deleted />}
        insertedLabel={<Locale.Inserted />}
        beforeLabel={<Locale.UpdateNow />}
        afterLabel={<Locale.UpdateNew />}
      />
      {inDraft ? (
        <OneButton action={settle} intent={`take ${changed.path}`} solid beside={<IntentButton intent={`keep ${changed.path}`}>{keep}</IntentButton>}>
          {added ? <Locale.UpdateAdd /> : <Locale.UpdateTake />}
        </OneButton>
      ) : (
        <OneButton action={settle} intent={`keep ${changed.path}`}>
          {keep}
        </OneButton>
      )}
    </Stack>
  )
}

/**
 * What has been improved in the basics and examples some documents were
 * written from, each beside what is there. In a draft each can be used; on
 * the page of what is in force, kept, or looked over in a draft.
 */
export function UpdateList({ updates, handbook, settle, draft }: { updates: readonly Update[]; handbook: Handbook; settle: EditorAction; draft?: string }) {
  if (updates.length === 0) {
    return (
      <Note>
        <Locale.UpdatesNone />
      </Note>
    )
  }
  return updates.map((update) => {
    const answer = draft && update.asked ? (
      <Button render={<Link href={`/drafts/${draft}/${update.asked}`} />} nativeButton={false}>
        {update.questions.length > 0 ? <Locale.UpdateAnswer /> : <Locale.UpdateAnswerAgain />}
      </Button>
    ) : undefined
    return (
      <Section key={update.by} title={update.title}>
        {update.questions.length > 0 ? (
          <Stack tight>
            <p>
              <Locale.UpdateQuestions />
            </p>
            <ul>
              {update.questions.map(({ id, label }) => (
                <li key={id}>{label}</li>
              ))}
            </ul>
            <OneButton action={settle} intent={`usual ${update.by}`} beside={answer}>
              <Locale.UpdateKeepUsual />
            </OneButton>
          </Stack>
        ) : null}
        {update.things.map((changed) => (
          <Thing key={changed.path} changed={changed} handbook={handbook} settle={settle} inDraft={draft !== undefined} />
        ))}
        {answer && update.questions.length === 0 ? <Stack row>{answer}</Stack> : null}
      </Section>
    )
  })
}
