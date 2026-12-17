'use client'

import { useActionState } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Form } from '@fairgarden/design/forms/form'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { AskState } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/policies/actions'
import type { Answer } from '@fairgarden/procedure/lib/handbook/model'
import type { Asking } from '@fairgarden/procedure/lib/handbook/simulation'
import { Link } from '@fairgarden/procedure/lib/link'
import { FactFields } from './fields'
import styles from './editor.module.css'

const ROUTED = 'policy:'

/** What one policy said, and whose it is to do where that is another's to say. */
function Said({ answer, title, named, href }: { answer: Answer; /** Whose answer it is, for one on the way to another. */ title?: string; named: (id: string) => string; href: (policy: string) => string }) {
  const prefix = title ? `${title}: ` : ''
  if (answer.missing.length > 0) {
    return (
      <Alert
        status="warning"
        statusLabel={<Locale.StatusWarning />}
        title={
          <>
            {prefix}
            <Locale.AnswerMissing facts={answer.missing.map(named).join('; ')} />
          </>
        }
      />
    )
  }
  if (answer.kind === 'choice') {
    const policy = answer.authority?.startsWith(ROUTED) ? answer.authority.slice(ROUTED.length) : undefined
    return (
      <Alert
        status="info"
        statusLabel={<Locale.StatusInformation />}
        title={
          <>
            {prefix}
            <Locale.AnswerIs outcome={answer.label ?? ''} />
          </>
        }
      >
        {policy ? (
          <Link href={href(policy)}>
            <Locale.AskThatPolicy />
          </Link>
        ) : null}
      </Alert>
    )
  }
  if (answer.kind === 'statement') return <p>{answer.statement}</p>
  return (
    <Alert
      status={answer.allow ? 'success' : 'warning'}
      statusLabel={answer.allow ? <Locale.StatusSuccess /> : <Locale.StatusWarning />}
      title={
        <>
          {prefix}
          {answer.allow ? <Locale.AnswerYes /> : <Locale.AnswerNo />}
        </>
      }
    >
      {answer.allow ? null : (
        <ul className={styles.list}>
          {Object.entries(answer.reasons).map(([id, reason]) => (
            <li key={id}>{reason}</li>
          ))}
        </ul>
      )}
    </Alert>
  )
}

/**
 * Asking a policy the way a service does: the facts go in, and its answer
 * comes back. One that goes by others is asked together with them, so what is
 * asked for is everything any of them has to know, and the answer says what
 * each of them said on the way.
 */
export function TryPolicy({
  policy: asked,
  asking,
  titles,
  currency,
  action,
  draft,
}: {
  /** The one they came to ask. */
  policy: string
  asking: readonly Asking[]
  /** What each policy that is asked is called. */
  titles: Readonly<Record<string, string>>
  currency: string
  action: (state: AskState, form: FormData) => Promise<AskState>
  /** The draft it is in, where it is not in force. */
  draft?: string
}) {
  const [state, submit, pending] = useActionState(action, {} as AskState)
  const { answer, behind = [], revision } = state
  const facts = asking.flatMap((policy) => policy.facts.map(({ fact }) => fact))
  const named = (id: string) => facts.find((fact) => fact.id === id)?.label ?? id
  const href = (policy: string) => (draft ? `/drafts/${draft}/policies/${policy}` : `/policies/${policy}`)
  return (
    <Form action={submit} busy={pending}>
      {asking.map((policy) => (
        <fieldset key={`${policy.policy}/${state.at}`} className={styles.plain}>
          {/* What they came to ask needs no name; it may ask nothing itself. */}
          {policy.policy !== asked ? (
            <legend>{policy.facts.some(({ required }) => required) ? <Locale.ToKnow title={policy.title} /> : <Locale.ToGoBy title={policy.title} />}</legend>
          ) : null}
          <FactFields facts={policy.facts.map(({ fact }) => fact)} currency={currency} values={state.facts} prefix="facts" />
        </fieldset>
      ))}
      <div>
        <Button type="submit">
          <Locale.Ask />
        </Button>
      </div>
      <div role="status" className={styles.inner}>
        {state.failed ? <Alert status="danger" statusLabel={<Locale.StatusError />} title={<Locale.AnswerUnavailable />} /> : null}
        {answer ? (
          <>
            <Said answer={answer} named={named} href={href} />
            {/* The nearest first, and then what that one went by. */}
            {behind.toReversed().map(({ policy, answer: said }) => (
              <Said key={policy} answer={said} title={titles[policy] ?? policy} named={named} href={href} />
            ))}
            {revision ? (
              <p className={`${type.typeCaption} ${styles.note}`}>
                <Locale.AnsweredBy revision={revision} />
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </Form>
  )
}
