import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { ListedInconsistency } from '@fairgarden/procedure/lib/checklist-page'
import type { Disagreement } from '@fairgarden/procedure/lib/handbook/overlaps'
import { policiesNamed } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import type { Handbook, Id, Inconsistency } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { Citation } from './Citation'
import { Item, Items } from './Items'
import { Section, Stack } from './Page'
import { Prose } from './PolicyText'

/** Where the documents disagree with themselves, in short: each with what is to be decided, and the draft deciding it, where one is. */
export function InconsistencyList({ listed }: { listed: readonly ListedInconsistency[] }) {
  return (
    <Items>
      {listed.map(({ inconsistency, href, draft }) => (
        <Item key={inconsistency.id} href={href} title={inconsistency.title} meta={draft ? <Locale.InconsistencyInDraft title={draft} /> : undefined}>
          {inconsistency.question}
        </Item>
      ))}
    </Items>
  )
}

/**
 * One of them in full: what is to be decided, what each passage says, what the
 * policies keep to meanwhile, and the policies, each where it is read or
 * changed. What can be done about it goes under, as `children`.
 */
export function InconsistencyDetails({
  inconsistency,
  handbook,
  hrefOf,
  children,
}: {
  inconsistency: Inconsistency
  handbook: Handbook
  hrefOf: (policy: Id) => string
  children?: ReactNode
}) {
  const named = policiesNamed(handbook, inconsistency)
  return (
    <Section id={inconsistency.id} title={inconsistency.title}>
      <p>
        <strong>{inconsistency.question}</strong>
      </p>
      <Prose>{inconsistency.says}</Prose>
      {inconsistency.reading ? (
        <Stack tight>
          <h3 className={type.typeSubhead}>
            <Locale.InconsistencyMeanwhile />
          </h3>
          <Prose>{inconsistency.reading}</Prose>
        </Stack>
      ) : null}
      {named.length > 0 ? (
        <Stack tight>
          <h3 className={type.typeSubhead}>
            <Locale.InconsistencyPolicies count={named.length} />
          </h3>
          <Items>
            {named.map((id) => (
              <Item
                key={id}
                title={
                  <Citation handbook={handbook} kind="policies" id={id} href={hrefOf(id)}>
                    {handbook.policies[id].title}
                  </Citation>
                }
              />
            ))}
          </Items>
        </Stack>
      ) : null}
      {children}
    </Section>
  )
}

/**
 * Where two policies have somebody different decide the same thing, as the
 * checks found by asking both: each with the example they part on, and the
 * two policies, each where it is read or changed.
 */
export function DisagreementList({ disagreements, handbook, hrefOf }: { disagreements: readonly Disagreement[]; handbook: Handbook; hrefOf: (policy: Id) => string }) {
  return (
    <Items>
      {disagreements.map(({ policy, example, says, other, otherSays }) => {
        const [title, otherTitle] = [handbook.policies[policy]?.title || policy, handbook.policies[other]?.title || other]
        return (
          <Item key={`${policy} ${example.id}`} href={hrefOf(policy)} title={<Locale.DisagreementTitle policy={title} other={otherTitle} />} meta={
              <>
                <Locale.DisagreementOther />{' '}
                <Citation handbook={handbook} kind="policies" id={other} href={hrefOf(other)}>
                  {otherTitle}
                </Citation>
              </>
            }
          >
            <Locale.DisagreementSays example={example.title} policy={title} says={says} other={otherTitle} otherSays={otherSays} />
          </Item>
        )
      })}
    </Items>
  )
}
