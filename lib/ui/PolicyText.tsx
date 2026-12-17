import { Fragment, type ReactNode } from 'react'
import { notesInEnglish, policyInEnglish, type ConditionInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import type { Policy } from '@fairgarden/procedure/lib/handbook/model'
import styles from './policy-text.module.css'

/** Words with a blank line between paragraphs, as paragraphs. */
export function Prose({ children }: { children: string | undefined }) {
  if (!children) return null
  return children.split(/\n\s*\n/).map((paragraph, index) => (
    <p key={index} className={styles.prose}>
      {paragraph}
    </p>
  ))
}

/** A condition: its one test in the sentence, or every one of them in a list under whether all or any are asked. */
function Condition({ condition }: { condition: ConditionInEnglish }) {
  if (condition.lead === null) return condition.text
  return (
    <>
      {condition.lead}
      <ol className={styles.roman}>
        {condition.tests.map((test, index) => (
          <li key={index}>{test}</li>
        ))}
      </ol>
    </>
  )
}

/**
 * What a policy says: the same sentences that are in its Rego, set out to be
 * read. The few words between them are English like the rest, and so are
 * `english.ts`'s to agree with rather than a translation's.
 */
export function PolicyText({ policy, currency }: { policy: Policy; currency: string }) {
  const said = policyInEnglish(policy, { currency })
  let body: ReactNode
  if (said.kind === 'statement') body = <Prose>{said.text}</Prose>
  else if (said.items.length === 0) body = <p>{said.lead}</p>
  else if (said.kind === 'permission') {
    const items = said.items.map((item) => (
      <Fragment key={item.id}>
        <Condition condition={item.condition} />
        {item.exception ? (
          // After a list, on a line of its own: an exception is to all of it, and not to its last item.
          <span className={item.condition.lead === null ? undefined : styles.line}>
            {item.condition.lead === null ? ', unless ' : 'unless '}
            <Condition condition={item.exception} />
          </span>
        ) : null}
      </Fragment>
    ))
    body =
      items.length === 1 ? (
        <div>
          {said.lead} {items}
          {/* One sentence, and so its full stop: a list has none to end. */}
          {(said.items[0].exception ?? said.items[0].condition).lead === null ? '.' : null}
        </div>
      ) : (
        <>
          <p>{said.lead}</p>
          <ol className={styles.lettered}>
            {items.map((item, index) => (
              <li key={said.items[index].id}>{item}</li>
            ))}
          </ol>
        </>
      )
  } else {
    body = (
      <>
        <p>{said.lead}</p>
        <ol className={styles.lettered}>
          {said.items.map((item) => (
            <li key={item.id}>
              {item.outcome}, if <Condition condition={item.condition} />
            </li>
          ))}
          <li>{said.otherwise ? `${said.otherwise}, in any other case` : said.unanswered}</li>
        </ol>
      </>
    )
  }
  return (
    <div className={styles.text}>
      {body}
      <Prose>{notesInEnglish(policy, { currency })}</Prose>
    </div>
  )
}
