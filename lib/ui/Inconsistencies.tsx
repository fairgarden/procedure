import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { countFound, whereAnswered, type FoundByComparing, type ListedInconsistency } from '@fairgarden/procedure/lib/checklist-page'
import { comparedInEnglish, nothingInEnglish, uncomparedInEnglish } from '@fairgarden/procedure/lib/handbook/compared'
import { keyOf, wordsOf, type Finding } from '@fairgarden/procedure/lib/handbook/consistent'
import type { Disagreement } from '@fairgarden/procedure/lib/handbook/overlaps'
import { policiesNamed } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import type { Handbook, Id, Inconsistency } from '@fairgarden/procedure/lib/handbook/model'
import { Link } from '@fairgarden/procedure/lib/link'
import { Citation } from './Citation'
import { ClashItem, clashKey } from './Clashes'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import { Note, Section, Stack } from './Page'
import styles from './editor.module.css'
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

/** Two policies that have somebody different decide the same thing: the example they part on, and the two, each where it is read or changed. */
function DisagreementItem({ of: { policy, example, says, other, otherSays }, handbook, hrefOf }: { of: Disagreement; handbook: Handbook; hrefOf: (policy: Id) => string }) {
  const [title, otherTitle] = [handbook.policies[policy]?.title || policy, handbook.policies[other]?.title || other]
  return (
    <Item
      href={hrefOf(policy)}
      title={<Locale.DisagreementTitle policy={title} other={otherTitle} />}
      meta={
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
}

/** Something that does not go with the rest of the documents: what each side says, and what can be done. */
function FindingItem({ finding, handbook, href, action }: { finding: Finding; handbook: Handbook; href?: string; action?: ReactNode }) {
  const { what, todo } = wordsOf(handbook, finding)
  return (
    <Item href={href} title={finding.title} action={action}>
      {what} {todo}
    </Item>
  )
}

/** Those of one policy, or of what an item wrote, on the page where they are put right. */
export function FindingList({ findings, handbook }: { findings: readonly Finding[]; handbook: Handbook }) {
  return (
    <Items>
      {findings.map((finding) => (
        <FindingItem key={keyOf(finding)} finding={finding} handbook={handbook} />
      ))}
    </Items>
  )
}

/**
 * Everything that was found by holding the policies against one another, each
 * with the way to where it is put right: in `draft`, or from what is in force.
 * With `note`, what there is beside one that a group can't settle now.
 */
export function FoundList({
  found: { disagreements, findings, clashes },
  handbook,
  draft,
  note,
}: {
  found: FoundByComparing
  handbook: Handbook
  draft?: string
  note?: (finding: Finding) => ReactNode
}) {
  const at = draft ? `/drafts/${draft}` : ''
  return (
    <Items>
      {findings.map((finding) => (
        <FindingItem key={keyOf(finding)} finding={finding} handbook={handbook} href={whereAnswered(handbook, finding.in, draft)} action={note?.(finding)} />
      ))}
      {disagreements.map((one) => (
        <DisagreementItem key={`${one.policy} ${one.example.id}`} of={one} handbook={handbook} hrefOf={(id) => `${at}/policies/${id}`} />
      ))}
      {clashes.map((clash) => (
        <ClashItem key={clashKey(clash)} clash={clash} href={`${at}${'policy' in clash.ours ? `/policies/${clash.ours.policy}` : '/structure'}`}>
          <Locale.ClashesAbout />
        </ClashItem>
      ))}
    </Items>
  )
}

/** The same as a part of a page about something else. Nothing, where nothing was found. */
export function FoundSection({ found, handbook, draft }: { found: FoundByComparing; handbook: Handbook; draft?: string }) {
  if (countFound(found) === 0) return null
  return (
    <Section title={<Locale.DisagreementsTitle />}>
      <Note>
        <Locale.DisagreementsNote />
      </Note>
      <FoundList found={found} handbook={handbook} draft={draft} />
    </Section>
  )
}

/** More than these are folded: they are read once, by whoever looks after the documents. */
const READ_AT_ONCE = 2

/**
 * What the policies were held against one another for, whether or not anything
 * was found, and what could not be, each with why. Or that nothing could be:
 * then nothing here says that they go together. That nothing was found is said
 * only where the page lists nothing of it, with how many the group has noted.
 */
export function ComparedSection({ found, handbook }: { found: FoundByComparing; handbook: Handbook }) {
  const { noted, compared, uncompared, failed } = found
  if (failed) {
    return (
      <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.ComparedFailedTitle />}>
        <Locale.ComparedFailed />
      </Alert>
    )
  }
  // With no year there is only that to say, and nothing for anybody to look at.
  const none = uncompared.find(({ about }) => about === 'year')
  const looked = comparedInEnglish(compared)
  const each = (
    <>
      <Note>
        <Locale.UncomparedNote />
      </Note>
      <ul className={styles.list}>
        {uncompared.map((one) => (
          <li key={[one.about, one.standard, one.of?.id, one.body].join(' ')}>{uncomparedInEnglish(handbook, one)}</li>
        ))}
      </ul>
    </>
  )
  return (
    <Section title={<Locale.ComparedTitle />}>
      {looked ? (
        <p>
          {looked}
          {countFound(found) === 0 ? ` ${nothingInEnglish(noted)}` : null}
        </p>
      ) : null}
      {none ? <p>{uncomparedInEnglish(handbook, none)}</p> : uncompared.length === 0 ? null : uncompared.length > READ_AT_ONCE ? (
        <Folded title={<Locale.UncomparedTitle count={uncompared.length} />}>{each}</Folded>
      ) : (
        <Stack tight>
          <h3 className={type.typeSubhead}>
            <Locale.UncomparedTitle count={uncompared.length} />
          </h3>
          {each}
        </Stack>
      )}
    </Section>
  )
}
