import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { policyInEnglish, situationInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { isWorkedOut } from '@fairgarden/procedure/lib/handbook/authority'
import { budgetsOf, SPENDING_FROM_THE_BUDGET } from '@fairgarden/procedure/lib/handbook/budget'
import { decides } from '@fairgarden/procedure/lib/handbook/model'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { homesOf, usesOf } from '@fairgarden/procedure/lib/handbook/placement'
import { policyTestRego, policyToRego, regoOptions } from '@fairgarden/procedure/lib/handbook/rego'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Reference } from '@fairgarden/procedure/lib/ui/Documents'
import { InNumbers } from '@fairgarden/procedure/lib/ui/InNumbers'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Item, Items } from '@fairgarden/procedure/lib/ui/Items'
import { Terms } from '@fairgarden/procedure/lib/ui/Terms'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { PolicyText, Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { Rego } from '@fairgarden/procedure/lib/ui/Rego'
import { TakenOut } from '@fairgarden/procedure/lib/ui/TakenOut'
import { TryPolicy } from '@fairgarden/procedure/lib/ui/TryPolicy'
import { UpkeepSection } from '@fairgarden/procedure/lib/ui/Upkeep'
import { readerOf } from '@fairgarden/procedure/lib/viewer'
import { askPolicy } from '../actions'
import styles from './policy.module.css'

type Props = { params: Promise<{ tenant: string; locale: string; policy: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PoliciesAndProcedures.text() }
}

/**
 * One policy in force: what it says, where it is used, what it does with the
 * situations its authors thought of and with any other, and, for whoever
 * audits it, the Rego it is.
 */
export default async function PolicyPage({ params }: Props) {
  const { policy: id } = await params
  const { site, place, standing } = await readerOf(params, `/policies/${encodeURIComponent(id)}`)
  const { handbook } = await inForce(site.tenant)
  const simulation = simulationOf(handbook, id)
  // A link to one outlives it: said to be out of force, with what it was, rather than to be missing.
  if (!simulation) return <TakenOut tenant={site.tenant} kind="policies" id={id} />
  const { policy, asking, titles } = simulation
  // Put together from the documents, rather than written in them.
  const workedOut = isWorkedOut(handbook, id)
  // A budget is tried by what can be spent from it.
  const budget = budgetsOf(handbook).some((one) => one.policy === id) ? simulationOf(handbook, SPENDING_FROM_THE_BUDGET)?.policy : undefined
  const goesBy = Object.keys(titles).filter((other) => other !== id)
  const { currency } = handbook.organization
  const uses = usesOf(handbook, id)
  const english = policyInEnglish(policy, { currency })
  const reason = (requirement: string) =>
    english.kind === 'permission' ? (english.items.find((item) => item.id === requirement)?.reason ?? requirement) : requirement
  // Its examples as tests, and what still stands where else it is asked: none, for one with nothing to test.
  const tests = policyTestRego(policy, regoOptions(handbook))

  return (
    <Page eyebrow={<Reference home={homesOf(handbook).get(id)} />} title={policy.title}>
      <PolicyText policy={policy} currency={currency} />
      <InNumbers policy={policy} />
      {policy.purpose ? (
        <Section title={<Locale.Why />}>
          <Prose>{policy.purpose}</Prose>
        </Section>
      ) : null}
      {goesBy.length > 0 ? (
        <Section title={<Locale.GoesBy />}>
          <Items>
            {goesBy.map((other) => (
              <Item key={other} href={`/policies/${other}`} title={titles[other]} />
            ))}
          </Items>
        </Section>
      ) : null}
      {budget ? (
        <Section title={<Locale.SpendingFromIt />}>
          <Note>
            <Locale.SpendingFromItLede />
          </Note>
          <Items>
            <Item href={`/policies/${SPENDING_FROM_THE_BUDGET}`} title={budget.title} />
          </Items>
        </Section>
      ) : null}
      {workedOut ? null : (
      <Section title={<Locale.UsedIn />}>
        {uses.length > 0 ? (
          <ul>
            {uses.map(({ procedure, step }) => {
              const { title, steps } = handbook.procedures[procedure]
              const index = steps.findIndex((candidate) => candidate.id === step)
              return (
                <li key={`${procedure}/${step}`}>
                  <TextLink render={<Link href={`/procedures/${procedure}`} />}>{title}</TextLink>: {steps[index].actor} {steps[index].action}
                </li>
              )
            })}
          </ul>
        ) : (
          <Note>
            <Locale.NotUsed />
          </Note>
        )}
      </Section>
      )}
      {decides(policy) ? (
        <>
          <Section title={<Locale.TryIt />}>
            <Note>{goesBy.length > 0 ? <Locale.TryItWith /> : <Locale.TryItLede />}</Note>
            <TryPolicy policy={id} asking={asking} titles={titles} currency={currency} action={askPolicy.bind(null, place, id)} />
          </Section>
        </>
      ) : null}
      {workedOut ? null : <UpkeepSection tenant={site.tenant} place={place} handbook={handbook} kind="policies" id={id} title={policy.title} writes={standing.drafts && !holderOf(handbook, { kind: 'policies', id })} />}
      {workedOut ? null : (
        <Stack row>
          <Button render={<Link href={`/ask?policy=${id}`} />} nativeButton={false}>
            <Locale.AskAgentButton />
          </Button>
        </Stack>
      )}
      <Folds>
        {decides(policy) ? (
          <Fold value="examples" title={<Locale.Examples />} note={<Locale.ExamplesLede />}>
            <ul className={styles.examples}>
              {policy.examples.map((example) => {
                const situation = situationInEnglish(policy, example.facts, { currency })
                const answer = 'allow' in example.expect ? undefined : example.expect.outcome
                return (
                  <li key={example.id}>
                    <Badge variant="static">
                      {'allow' in example.expect ? (
                        example.expect.allow ? (
                          <Locale.ExampleAllowed />
                        ) : (
                          <Locale.ExampleRefused />
                        )
                      ) : policy.kind === 'choice' ? (
                        policy.outcomes.find((outcome) => outcome.id === answer)?.label
                      ) : null}
                    </Badge>{' '}
                    {situation.startsWith(example.title) ? null : <strong>{example.title}. </strong>}
                    {situation}{' '}
                    {'allow' in example.expect && example.expect.because?.length ? (
                      <Locale.Because reasons={example.expect.because.map(reason).join(' ')} />
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </Fold>
        ) : null}
        <Fold value="terms" title={<Locale.ForPrograms />} note={<Locale.ForProgramsLede />}>
          <p>
            <Locale.KnownTo /> <code>{id}</code>
          </p>
          <Terms policy={policy} />
        </Fold>
        <Fold value="auditors" title={<Locale.ForAuditors />} note={<Locale.ForAuditorsLede />}>
        <Stack tight>
          <Rego open={<Locale.ReadRego />} close={<Locale.HideRego />} label={await Locale.RegoOf.text({ title: policy.title })}>
            {policyToRego(policy, regoOptions(handbook))}
          </Rego>
          {tests !== undefined ? (
            <Rego open={<Locale.ReadRegoTests />} close={<Locale.HideRegoTests />} label={await Locale.RegoOf.text({ title: policy.title })}>
              {tests}
            </Rego>
          ) : null}
        </Stack>
        <Stack row>
          {/* A file rather than a page, so never `Link`, which would fetch it. */}
          <Button render={<a href={href('/api/v1alpha1/revisions/current/bundle', place)} download />} nativeButton={false}>
            <Locale.DownloadBundle />
          </Button>
        </Stack>
        </Fold>
      </Folds>
    </Page>
  )
}
