import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Badge } from '@fairgarden/design/feedback/badge'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { AskState } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/policies/actions'
import { affiliatesIn } from '@fairgarden/procedure/lib/handbook/affiliates'
import { isWorkedOut } from '@fairgarden/procedure/lib/handbook/authority'
import { bindingsOn, policiesHeldTo } from '@fairgarden/procedure/lib/handbook/bindings'
import { budgetsOf, SPENDING_FROM_THE_BUDGET } from '@fairgarden/procedure/lib/handbook/budget'
import { policyInEnglish, situationInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { headingTitles, hrefOfHeading } from '@fairgarden/procedure/lib/handbook/headings'
import { decides, ownPoliciesIn, type Handbook, type Id } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf, placeName, saidAgainIn, usesOf, wordsAt, type Home } from '@fairgarden/procedure/lib/handbook/placement'
import { policyTestRego, policyToRego, regoOptions } from '@fairgarden/procedure/lib/handbook/rego'
import { simulationOf, type Simulation } from '@fairgarden/procedure/lib/handbook/simulation'
import { Link } from '@fairgarden/procedure/lib/link'
import type { Site } from '@fairgarden/procedure/lib/site'
import { BoundBy } from './BindingSections'
import { Citation } from './Citation'
import { ruleTrail } from './crumbs'
import { Fold, Folds } from './Folds'
import { InNumbers } from './InNumbers'
import { InTheApps } from './InTheApps'
import { Item, Items } from './Items'
import { Note, Page, Section, Stack } from './Page'
import { PolicyText, Prose } from './PolicyText'
import { Reference } from './Reference'
import { SubjectTag } from './SubjectTag'
import styles from './policy-details.module.css'
import { Rego } from './Rego'
import { Terms } from './Terms'
import { TryPolicy } from './TryPolicy'
import { Words } from './Words'
import wordStyles from './words.module.css'
import { YearByMonth } from './YearByMonth'

/** The heading its words are under, as `headingTitles` names it: a passage has none that was adopted, only the one it is in. */
const headingOf = ({ passage: _passage, ...home }: Home): string => placeName(home)

/** The affiliates that something in effect binds to any of these policies, to ask them about. */
const boundTo = (handbook: Handbook, policies: readonly Id[]) =>
  affiliatesIn(handbook).flatMap((affiliate) =>
    bindingsOn(handbook, affiliate).some((binding) => policiesHeldTo(handbook, binding).some((policy) => policies.includes(policy))) ? [{ value: affiliate.id, label: affiliate.name }] : []
  )

/**
 * One policy: what it says, where it is used, what it does with the
 * situations its authors thought of and with any other, and, for whoever
 * audits it, the Rego it is. The organization's own, or one of an
 * organization that it follows.
 */
export async function PolicyDetails({
  site,
  handbook,
  simulation,
  id,
  marks,
  locale,
  from = '',
  theirs,
  action,
  bundle,
  binding,
  rests,
  children,
}: {
  /** Whose documents they are. Nobody's here, where they are another organization's: what does not go together there is not for this one to say. */
  site: Site | undefined
  handbook: Handbook
  simulation: Simulation
  id: Id
  /** Beside where it is: whose it is, where that is not plain. */
  marks?: ReactNode
  /** Of the page. */
  locale?: string
  /** Where the documents it is in are read, before `/policies`. */
  from?: string
  /** Whose they are, where they are another organization's. */
  theirs?: string
  /** Asks it, with whatever was answered. */
  action: (state: AskState, form: FormData) => Promise<AskState>
  /** Where the compiled policies can be had, as a file. */
  bundle?: string
  /** Whom it binds, and who has signed it; or what it agrees to of another organization's. */
  binding?: ReactNode
  /** The minutes it rests on, where a meeting decided what it says. */
  rests?: ReactNode
  children?: ReactNode
}) {
  const { policy, asking, titles } = simulation
  // Put together from the documents, rather than written in them.
  const workedOut = isWorkedOut(handbook, id)
  // A budget is tried by what can be spent from it.
  const budget = budgetsOf(handbook).some((one) => one.policy === id) ? simulationOf(handbook, SPENDING_FROM_THE_BUDGET)?.policy : undefined
  const goesBy = Object.keys(titles).filter((other) => other !== id)
  const { currency } = handbook.organization
  const home = homesOf(handbook).get(id)
  // Where its own words are printed, those are what is binding: there are no others to show over them.
  const words = wordsAt(handbook, home)
  // Where the rule is said again, or the rest of it is: as binding as where it is said first.
  const again = saidAgainIn(handbook, id).flatMap((there) => {
    const found = wordsAt(handbook, there)
    return found ? [{ home: there, words: found }] : []
  })
  const beside = (words ? ownPoliciesIn(words.passage ?? words) : []).filter((other) => other !== id && Object.hasOwn(handbook.policies, other))
  const uses = usesOf(handbook, id)
  const english = policyInEnglish(policy, { currency })
  const reason = (requirement: string) =>
    english.kind === 'permission' ? (english.items.find((item) => item.id === requirement)?.reason ?? requirement) : requirement
  // Its examples as tests, and what still stands where else it is asked: none, for one with nothing to test.
  const tests = policyTestRego(policy, regoOptions(handbook))
  const rule = (other: Id, title: string) => (
    <Citation handbook={handbook} kind="policies" id={other} href={`${from}/policies/${other}`} theirs={theirs}>
      {title}
    </Citation>
  )

  return (
    <Page
      trail={ruleTrail(handbook, id, theirs ? { name: theirs, from } : undefined)}
      eyebrow={
        <>
          <Reference home={home} /> {marks} <SubjectTag topic={policy.topic} />
        </>
      }
      title={policy.title}
    >
      {rests ? <Note>{rests}</Note> : null}
      {/* What was adopted comes first, for whoever is pointed here to read it: how it is read is only said of it. */}
      {words && home ? (
        <>
          {[{ home, words }, ...again].map((said) => (
            <figure key={placeName(said.home)} className={wordStyles.adopted}>
              <Words passages={said.words.passage ? undefined : said.words.passages} handbook={handbook} hrefOf={(kind, other) => `${from}/${kind}/${other}`} theirs={theirs}>
                {said.words.text}
              </Words>
              <figcaption className={type.typeSmall}>
                <Locale.AdoptedIn /> <TextLink render={<Link href={`${from}${hrefOfHeading(placeName(said.home))}`} />}>{headingTitles(handbook).get(headingOf(said.home))}</TextLink>
              </figcaption>
            </figure>
          ))}
          <Section title={<Locale.HowItIsRead />}>
            <Note>
              <Locale.HowItIsReadLede />
            </Note>
            <PolicyText policy={policy} currency={currency} />
          </Section>
        </>
      ) : (
        <PolicyText policy={policy} currency={currency} />
      )}
      <YearByMonth site={site} handbook={handbook} policy={policy} />
      {/* Another organization's apps are not these. */}
      {theirs ? null : <InTheApps handbook={handbook} id={id} locale={locale} />}
      <InNumbers policy={policy} />
      {beside.length > 0 ? (
        <Section title={<Locale.AlsoRead />}>
          <Items>
            {beside.map((other) => (
              <Item key={other} title={rule(other, handbook.policies[other].title)} />
            ))}
          </Items>
        </Section>
      ) : null}
      {binding}
      {policy.purpose ? (
        <Section title={<Locale.Why />}>
          <Prose>{policy.purpose}</Prose>
        </Section>
      ) : null}
      {goesBy.length > 0 ? (
        <Section title={<Locale.GoesBy />}>
          <Items>
            {goesBy.map((other) => (
              <Item key={other} title={rule(other, titles[other])} />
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
            <Item title={rule(SPENDING_FROM_THE_BUDGET, budget.title)} />
          </Items>
        </Section>
      ) : null}
      {workedOut ? null : <BoundBy handbook={handbook} id={id} from={from} />}
      {/* What binds somebody is done by nobody's procedure. */}
      {workedOut || binding ? null : (
      <Section title={<Locale.UsedIn />}>
        {uses.length > 0 ? (
          <ul>
            {uses.map(({ procedure, step }) => {
              const { title, steps } = handbook.procedures[procedure]
              const index = steps.findIndex((candidate) => candidate.id === step)
              return (
                <li key={`${procedure}/${step}`}>
                  <Citation handbook={handbook} kind="procedures" id={procedure} href={`${from}/procedures/${procedure}`} theirs={theirs}>
                    {title}
                  </Citation>
                  : {steps[index].actor} {steps[index].action}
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
            <TryPolicy policy={id} asking={asking} titles={titles} currency={currency} action={action} about={from ? undefined : boundTo(handbook, [id, ...goesBy])} />
          </Section>
        </>
      ) : null}
      {children}
      <Folds>
        {decides(policy) ? (
          <Fold value="examples" title={<Locale.Examples />} note={<Locale.ExamplesLede />}>
            <ul className={styles.examples}>
              {policy.examples.map((example) => {
                const situation = situationInEnglish(policy, example.facts, { currency })
                const answer = 'allow' in example.expect ? undefined : example.expect.outcome
                return (
                  <li key={example.id}>
                    <Badge variant="static" secondary={'allow' in example.expect ? (example.expect.allow ? 'green' : 'red') : undefined}>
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
        {bundle ? (
          <Stack row>
            {/* A file rather than a page, so never `Link`, which would fetch it. */}
            <Button icon="download" render={<a href={bundle} download />} nativeButton={false}>
              <Locale.DownloadBundle />
            </Button>
          </Stack>
        ) : null}
        </Fold>
      </Folds>
    </Page>
  )
}
