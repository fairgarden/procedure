import { Alert } from '@fairgarden/design/feedback/alert'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_locales'
import type { Form } from '@fairgarden/procedure/lib/handbook/checklist'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Question } from '@fairgarden/procedure/lib/handbook/questions'
import { leftOut } from '@fairgarden/procedure/lib/handbook/readback'

/**
 * Before a template's questions: where answering them would write over a rule
 * of the group's own and leave out something it goes by, or a statement and
 * something it says, what that is. The group can still answer, and put it back
 * by hand, or keep theirs as it is.
 */
export async function LeftOut({ handbook, form, questions }: { handbook: Handbook; form: Form; questions: readonly Question[] }) {
  const lost = leftOut(handbook, questions, form.build)
  if (lost.length === 0) return null
  return lost.map(({ policy, title, facts, statement }) => (
    <Alert key={policy} status="warning" statusLabel={<LocaleDrafts.LeftOutStatus />} title={statement ? <LocaleDrafts.LeftOutTitleSays title={title} /> : <LocaleDrafts.LeftOutTitle title={title} />}>
      <p>{statement ? <LocaleDrafts.LeftOutNoteSays /> : <LocaleDrafts.LeftOutNote />}</p>
      <ul>
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
    </Alert>
  ))
}
