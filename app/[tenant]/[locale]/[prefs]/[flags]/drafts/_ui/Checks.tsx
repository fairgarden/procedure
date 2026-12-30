import { Alert } from '@fairgarden/design/feedback/alert'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Report } from '@fairgarden/procedure/lib/handbook/checks'
import type { Finding } from '@fairgarden/procedure/lib/handbook/consistent'
import type { ExampleResult } from '@fairgarden/procedure/lib/handbook/examples'
import { settledTogether } from '@fairgarden/procedure/lib/handbook/merge'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Problem } from '@fairgarden/procedure/lib/handbook/structure'
import { Note, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Problems } from './Problems'
import styles from '@fairgarden/procedure/lib/ui/editor.module.css'

/** An example the policy disagrees with: what its author said, and what it says. */
async function WrongExample({ result, handbook }: { result: ExampleResult; handbook: Handbook }) {
  const policy = handbook.policies[result.policy]
  if (!policy || policy.kind === 'statement') return null
  const [allowed, refused, nothing] = await Promise.all([
    LocaleDrafts.AnswerAllow.text(),
    LocaleDrafts.AnswerDeny.text(),
    LocaleDrafts.AnswerNothing.text(),
  ])
  const example = policy.examples.find(({ id }) => id === result.example)
  if (!example) return null
  const label = (id: string | null) => (policy.kind === 'choice' && policy.outcomes.find((outcome) => outcome.id === id)?.label) || nothing
  const expected = 'allow' in example.expect ? (example.expect.allow ? allowed : refused) : label(example.expect.outcome)
  const { answer } = result
  const got = !answer || answer.missing.length > 0 ? nothing : answer.kind === 'permission' ? (answer.allow ? allowed : refused) : answer.kind === 'choice' ? label(answer.outcome) : nothing
  return (
    <li>
      <LocaleDrafts.ExampleWrong policy={policy.title} example={example.title} expected={expected} got={got} />
      {/* Refused as it should be, for something else. */}
      {expected === got && answer?.kind === 'permission' ? ` ${Object.values(answer.reasons).join(' ')}` : null}
    </li>
  )
}

/** What has to be put right, with what it is about. `named` is for where there is nowhere to go to put it right. */
export function ToFix({ report, handbook, draft, named }: { report: Report; handbook: Handbook; draft?: string; named?: boolean }) {
  const errors = report.problems.filter(({ level }) => level === 'error')
  const wrong = report.examples.filter(({ passed }) => !passed)
  return (
    <>
      {wrong.length > 0 ? (
        <ul className={styles.list}>
          {wrong.map((result) => (
            <WrongExample key={`${result.policy}/${result.example}`} result={result} handbook={handbook} />
          ))}
        </ul>
      ) : null}
      {errors.length > 0 ? <Problems problems={errors} handbook={handbook} draft={draft} named={named} /> : null}
      {report.compiler ? (
        <Note>
          <LocaleDrafts.CompilerFailed />
        </Note>
      ) : null}
    </>
  )
}

/** What the checks said of a saved version; and what in it does not go together, which is told as it is now: an organization it follows can ask for something else since. */
export function Checks({ report, findings, handbook, draft }: { report: Report; findings: readonly Finding[]; handbook: Handbook; draft?: string }) {
  const errors = report.problems.filter(({ level }) => level === 'error')
  const advice = [
    // Checked before that was told by itself, a version has what was found then.
    ...report.problems.filter(({ level, code }) => level === 'advice' && code !== 'policies-inconsistent'),
    ...findings.map((finding): Problem => ({ code: 'policies-inconsistent', level: 'advice', about: { kind: 'policy', id: finding.in }, what: finding.title, finding })),
  ]
  const wrong = report.examples.filter(({ passed }) => !passed)
  return (
    <Stack tight>
      <Alert
        status={report.passed ? 'success' : 'danger'}
        statusLabel={report.passed ? <Locale.StatusSuccess /> : <Locale.StatusError />}
        title={report.passed ? <LocaleDrafts.ChecksPassed /> : <LocaleDrafts.ChecksFailed />}
      >
        {report.examples.length > 0 ? (
          <LocaleDrafts.ExamplesRun passed={report.examples.length - wrong.length} total={report.examples.length} />
        ) : null}
      </Alert>
      {report.conflicts.length > 0 ? (
        <Note>
          <LocaleDrafts.ConflictsFound count={settledTogether(report.conflicts.map((at) => ({ at }))).length} />
        </Note>
      ) : null}
      {wrong.length > 0 || errors.length > 0 || report.compiler ? (
        <Section title={<LocaleDrafts.ToFix />}>
          <ToFix report={report} handbook={handbook} draft={draft} />
        </Section>
      ) : null}
      {advice.length > 0 ? (
        <Section title={<LocaleDrafts.ToConsider />}>
          <Problems problems={advice} handbook={handbook} draft={draft} />
        </Section>
      ) : null}
    </Stack>
  )
}
