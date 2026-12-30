import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import { askDraft } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/policies/actions'
import { simulationOf } from '@fairgarden/procedure/lib/handbook/simulation'
import { Terms } from '@fairgarden/procedure/lib/ui/Terms'
import { TryPolicy } from '@fairgarden/procedure/lib/ui/TryPolicy'
import { adjustPolicy, matchAmending, saveBinding, saveExample, savePolicy, saveReaders } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { changesSaidBy, numbersIn } from '@fairgarden/procedure/lib/handbook/amending'
import { ChangesInWords } from '@fairgarden/procedure/lib/ui/Documents'
import { documentsToBind, policiesToBind, settledIn, whomToBind } from '@fairgarden/procedure/lib/binding-page'
import { editorOf, type DraftParams } from '@fairgarden/procedure/lib/draft-page'
import { isAdjustable, knobsIn, settable } from '@fairgarden/procedure/lib/handbook/adjust'
import { capitalize, conditionInEnglish, factLabel, limitInEnglish, policyInEnglish, situationInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { suggestExamples, type ExampleResult } from '@fairgarden/procedure/lib/handbook/examples'
import { boundTitle, isAgreeing, isBinding, lastSigned } from '@fairgarden/procedure/lib/handbook/bindings'
import { digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { canMakeOwn, holderOf } from '@fairgarden/procedure/lib/handbook/inherit'
import { namesSomebody, readersIn } from '@fairgarden/procedure/lib/handbook/readers'
import { inRepository, onlyThere } from '@fairgarden/procedure/lib/handbook/repository'
import { decides, type Condition, type DecidingPolicy, type Example, type Organization } from '@fairgarden/procedure/lib/handbook/model'
import { wholeOnlyThough } from '@fairgarden/procedure/lib/handbook/dues-ways'
import { adviceFor, homesOf, usesOf, type Advice } from '@fairgarden/procedure/lib/handbook/placement'
import { policyToRego, regoOptions } from '@fairgarden/procedure/lib/handbook/rego'
import { isComplete, problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { tryOut, type Trial } from '@fairgarden/procedure/lib/handbook/trial'
import { Link } from '@fairgarden/procedure/lib/link'
import { followedBy } from '@fairgarden/procedure/lib/parents'
import { AgreesTo } from '@fairgarden/procedure/lib/ui/BindingSections'
import { withArticle } from '@fairgarden/procedure/lib/handbook/calling'
import { askedFor } from '@fairgarden/procedure/lib/handbook/checklist'
import { AskedBefore } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AskedBefore'
import { trailOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/trail'
import { OneButton } from '@fairgarden/procedure/lib/ui/OneButton'
import { IntentButton } from '@fairgarden/procedure/lib/ui/EditorForm'
import { AlsoForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AlsoForm'
import { AdjustForm, type Adjustable } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/AdjustForm'
import { BindingEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/BindingEditor'
import { ExampleForm, SuggestedExample } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ExampleForms'
import { Fold, Folded, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { InNumbers } from '@fairgarden/procedure/lib/ui/InNumbers'
import { InTheApps } from '@fairgarden/procedure/lib/ui/InTheApps'
import { RepositoryAlert, RepositoryBadge } from '@fairgarden/procedure/lib/ui/InRepository'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { ReadBy, ReadByShort } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadBy'
import { ReadersForm } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/ReadersForm'
import { Placed } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Placed'
import { PolicyEditor } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/PolicyEditor'
import { PolicyText } from '@fairgarden/procedure/lib/ui/PolicyText'
import { DuesWhole, Problems } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/Problems'
import { Reads } from '@fairgarden/procedure/lib/ui/Reads'
import { Rego } from '@fairgarden/procedure/lib/ui/Rego'
import { YearByMonth } from '@fairgarden/procedure/lib/ui/YearByMonth'

type Props = { params: Promise<DraftParams & { policy: string }>; searchParams: Promise<{ from?: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleDrafts.EditPolicyTitle.text() }
}

function AdviceText({ advice }: { advice: Advice }) {
  if (advice.place === 'bylaws') {
    return advice.word ? <LocaleDrafts.AdviceBylawsWord word={advice.word} /> : <LocaleDrafts.AdviceBylawsTopic />
  }
  return advice.because === 'amount' ? <LocaleDrafts.AdvicePnpAmount /> : <LocaleDrafts.AdvicePnpTopic />
}

/** What the policy says of an example, and what its author said should happen. */
function Outcome({ policy, example, result }: { policy: DecidingPolicy; example: Example; result: ExampleResult | undefined }) {
  if (!result) return null
  if (result.passed) {
    return (
      <div>
        <Badge status="success">
          <LocaleDrafts.ExampleRight />
        </Badge>
      </div>
    )
  }
  const { answer } = result
  const label = (id: string | null) => (policy.kind === 'choice' && policy.outcomes.find((outcome) => outcome.id === id)?.label) || (id ?? '')
  return (
    <Alert status="danger" statusLabel={<Locale.StatusError />} title={<LocaleDrafts.ExampleWrongTitle />}>
      {'allow' in example.expect ? (
        example.expect.allow ? (
          <LocaleDrafts.ExampleShouldAllow />
        ) : (
          <LocaleDrafts.ExampleShouldDeny />
        )
      ) : (
        <LocaleDrafts.ExampleShouldOutcome outcome={label(example.expect.outcome)} />
      )}{' '}
      {!answer || answer.missing.length > 0 ? (
        <LocaleDrafts.ExampleSaysMissing
          facts={(answer?.missing ?? []).map((id) => policy.facts.find((fact) => fact.id === id)).flatMap((fact) => (fact ? [factLabel(fact)] : [])).join('; ')}
        />
      ) : answer.kind === 'choice' ? (
        <LocaleDrafts.ExampleSaysOutcome outcome={label(answer.outcome)} />
      ) : answer.kind === 'statement' || answer.allow ? (
        <LocaleDrafts.ExampleSaysAllow />
      ) : (
        <LocaleDrafts.ExampleSaysDeny reasons={Object.values(answer.reasons).join(' ')} />
      )}{' '}
      <LocaleDrafts.ExampleWhich />
    </Alert>
  )
}

/** An example, named, and what is so in it; only that where its name is no more than the start of it. */
function Situation({ title, situation }: { title: string; situation: string }) {
  return (
    <p>
      {situation.startsWith(title) ? null : (
        <>
          <strong>{title}.</strong>{' '}
        </>
      )}
      {situation}
    </p>
  )
}

/** What each of its rules says, and the numbers in it, for changing it without the whole editor. */
const adjustableIn = (policy: DecidingPolicy, currency: string): Adjustable[] => {
  const says = (condition: Condition) => conditionInEnglish(condition, policy, { currency })
  // An answer is known by its name: what it takes is set out above already.
  const rules =
    policy.kind === 'permission'
      ? policy.requirements.map(({ id, condition, unless }) => ({ id, says: `${says(condition)}${unless ? `, unless ${says(unless)}` : ''}` }))
      : policy.cases.map(({ id, outcome }) => ({ id, says: policy.outcomes.find((each) => each.id === outcome)?.label ?? outcome }))
  return rules.map(({ id, says }, index) => ({
    id,
    says: capitalize(says),
    numbers: knobsIn(policy, index).map(({ at, fact, compare, value }) => ({ at, label: limitInEnglish(fact, compare), value, suffix: fact.type === 'money' ? currency : fact.unit })),
  }))
}

/** Null when it would not compile, which is a fault of this service's: the form is still there to write in. */
const tried = (policy: DecidingPolicy, organization: Organization): Promise<Trial | null> =>
  tryOut(policy, organization).catch((error: unknown) => {
    console.error(`[procedure] ${policy.id} could not be tried out`, error)
    return null
  })

/**
 * Changing a policy. One that has a rule already shows what it says, and the
 * numbers in it to change; the whole editor, the situations it is tried on and
 * the Rego it is are folded away under that. One that is being written opens
 * with the editor.
 */
export default async function PolicyEditorPage({ params, searchParams }: Props) {
  const { policy: id } = await params
  const { site, place, draft, handbook } = await editorOf({ params, searchParams }, `/policies/${encodeURIComponent(id)}`)
  if (!Object.hasOwn(handbook.policies, id)) notFound()
  const policy = handbook.policies[id]
  const { organization } = handbook
  const { currency, sends } = organization
  const seen = digestOf(policy)
  const holder = holderOf(handbook, { kind: 'policies', id })
  const complete = isComplete(policy)
  const home = homesOf(handbook).get(id)
  const advice = home && adviceFor(policy, home.place)
  // It takes all of the year's dues, though they can be paid in parts, and it is the group's own: that one thing can be changed, on a page of its own.
  const whole = wholeOnlyThough(handbook)
  const counts = whole?.own && whole.standing.id === id ? whole : undefined
  // Where it is has a place of its own on this page, and so has that. What does not go with the rest of the documents is said in the year, at its month.
  const problems = problemsIn(handbook).filter(
    ({ about, code }) => about.kind === 'policy' && about.id === id && code !== 'belongs-in-bylaws' && code !== 'belongs-in-pnp' && !(counts && (code === 'dues-whole-to-vote' || code === 'dues-whole-to-stand'))
  )
  const named = home?.place === 'bylaws' ? await LocaleDrafts.FirstChapter.text() : policy.title
  const action = savePolicy.bind(null, place, draft.id, id, named)

  const trial = complete && decides(policy) ? await tried(policy, organization) : undefined
  const english = policyInEnglish(policy, { currency })
  const reasons = english.kind === 'permission' ? english.items.map((item) => ({ value: item.id, label: item.text })) : []
  const uses = usesOf(handbook, id)
  const readers = readersIn(handbook).get(id) ?? 'members'

  const resultOf = (example: string) => trial?.examples.find((result) => result.example === example)
  // What somebody changed, shown by the situations that come out another way for it.
  const wrong = decides(policy) && trial ? policy.examples.filter((example) => resultOf(example.id)?.passed === false) : []
  // There is a rule here already, so what most people came for is a number in it.
  // Somebody in the middle of writing one goes on with that.
  const known = !decides(policy) ? Boolean(policy.terms?.length) : policy.examples.length > 0 || (policy.kind === 'permission' ? Boolean(policy.always) : policy.cases.length === 0)
  const simple = complete && known && !(await searchParams).from
  // What was answered is kept, and what is written from it: changed here, the two would say different things.
  const asked = askedFor(handbook, 'policies', id)
  const values = asked ? [] : settable(policy)
  const simulation = complete ? simulationOf(handbook, id) : undefined
  const adjust = adjustPolicy.bind(null, place, draft.id, id)
  // It says how the bylaws change, and something else than they do: which is right is for somebody to say.
  // Its numbers may be ones the bylaws cannot keep, like notice of more than a year: then only the bylaws' can be used.
  const differs = problems.some(({ code }) => code === 'bylaws-changes-differ') ? numbersIn(policy) : undefined
  const fits = changesSaidBy(policy) !== undefined
  const used =
    uses.length > 0 ? (
      <Note>
        <Locale.UsedIn />:{' '}
        {uses.map(({ procedure, step }, index) => (
          <span key={`${procedure}/${step}`}>
            {index > 0 ? ', ' : null}
            <Link href={`/drafts/${draft.id}/procedures/${procedure}`}>{handbook.procedures[procedure].title}</Link>
          </span>
        ))}
      </Note>
    ) : null

  if (onlyThere(handbook, { kind: 'policies', id })) {
    return (
      <Page trail={trailOf(draft)} title={policy.title}>
        <RepositoryAlert handbook={handbook} />
        <PolicyText policy={policy} currency={currency} />
        <YearByMonth site={site} handbook={handbook} policy={policy} />
        <InTheApps handbook={handbook} id={id} locale={place.locale} />
        <InNumbers policy={policy} />
        <Rego open={<Locale.ReadRego />} close={<Locale.HideRego />} label={await Locale.RegoOf.text({ title: policy.title })}>
          {policyToRego(policy, regoOptions(handbook))}
        </Rego>
      </Page>
    )
  }

  if (holder) {
    const ours = savePolicy.bind(null, place, draft.id, id, await LocaleDrafts.OwnChapter.text())
    return (
      <Page trail={trailOf(draft)} title={policy.title}>
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleDrafts.HeldTitle name={holder.name} />}>
          <LocaleDrafts.HeldNote />
        </Alert>
        <PolicyText policy={policy} currency={currency} />
        <YearByMonth site={site} handbook={handbook} policy={policy} />
        <InTheApps handbook={handbook} id={id} locale={place.locale} />
        <InNumbers policy={policy} />
        <Rego open={<Locale.ReadRego />} close={<Locale.HideRego />} label={await Locale.RegoOf.text({ title: policy.title })}>
          {policyToRego(policy, regoOptions(handbook))}
        </Rego>
        {canMakeOwn(handbook, id) ? (
          <Section>
            <Note>
              <LocaleDrafts.MakeOwnNote />
            </Note>
            <OneButton action={ours} intent="own">
              <LocaleDrafts.MakeOwn />
            </OneButton>
          </Section>
        ) : null}
      </Page>
    )
  }

  if (isBinding(policy)) {
    const { settled, open } = settledIn(handbook, policy)
    const each = await Locale.BindingEach.text({ name: '%' })
    const { signings, to } = policy.binds
    return (
      <Page
        trail={trailOf(draft)}
        eyebrow={inRepository(handbook, { kind: 'policies', id }) ? <RepositoryBadge handbook={handbook} /> : undefined}
        title={policy.title || <LocaleDrafts.EditPolicyTitle />}
      >
        <ReadBy handbook={handbook} id={id} />
        <PolicyText policy={policy} currency={currency} />
        {problems.length > 0 ? <Problems problems={problems} handbook={handbook} /> : null}
        {signings ? <Note>{lastSigned(policy) ? <LocaleDrafts.BindingSignedAlready /> : <LocaleDrafts.BindingSignedNext />}</Note> : null}
        <BindingEditor
          key={seen}
          binding={policy}
          whos={whomToBind(handbook, (name) => each.replace('%', name))}
          documents={documentsToBind(handbook, to)}
          policies={policiesToBind(handbook, to)}
          titles={to.map((one) => boundTitle(handbook, one))}
          settled={settled}
          open={open}
          currency={currency}
          action={saveBinding.bind(null, place, draft.id, id)}
          seen={seen}
        />
        <Section plain>
          <OneButton action={saveBinding.bind(null, place, draft.id, id)} intent="delete" destructive quiet icon="delete" confirm={{ title: <LocaleDrafts.DeleteAsk title={policy.title || id} />, about: <LocaleDrafts.DeleteAbout />, yes: <LocaleDrafts.DeleteYes />, no: <LocaleDrafts.DeleteKeep /> }}>
            <LocaleDrafts.DeletePolicy />
          </OneButton>
        </Section>
      </Page>
    )
  }

  return (
    <Page
      wide
      trail={trailOf(draft)}
      eyebrow={inRepository(handbook, { kind: 'policies', id }) ? <RepositoryBadge handbook={handbook} /> : undefined}
      title={policy.title || <LocaleDrafts.EditPolicyTitle />}
    >
      {advice ? (
        <Alert
          status="info"
          statusLabel={<Locale.StatusInformation />}
          title={advice.place === 'bylaws' ? <LocaleDrafts.AdviceBylawsTitle /> : <LocaleDrafts.AdvicePnpTitle />}
        >
          <Stack tight>
            <span>
              <AdviceText advice={advice} />
            </span>
            <OneButton action={action} intent={`move:${advice.place}`}>
              {advice.place === 'bylaws' ? <LocaleDrafts.MoveToBylaws /> : <LocaleDrafts.MoveToPnp />}
            </OneButton>
          </Stack>
        </Alert>
      ) : home ? (
        <Placed handbook={handbook} id={id} />
      ) : null}
      <ReadBy handbook={handbook} id={id} />

      {differs ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.AmendingDiffersTitle />}>
          <Stack tight>
            <span>
              <LocaleDrafts.AmendingDiffersNote />
            </span>
            <ul>
              <li>
                <strong>
                  <LocaleDrafts.AmendingBylawsSay />
                </strong>{' '}
                <ChangesInWords changes={handbook.bylaws.changes} />
              </li>
              <li>
                <strong>
                  <LocaleDrafts.AmendingRuleSays />
                </strong>{' '}
                <ChangesInWords changes={differs} />
              </li>
            </ul>
            {fits ? null : (
              <span>
                <LocaleDrafts.AmendingRuleUnfit />
              </span>
            )}
            <OneButton
              action={matchAmending.bind(null, place, draft.id)}
              intent="match:bylaws"
              beside={
                fits ? (
                  <IntentButton intent="match:rule">
                    <LocaleDrafts.AmendingUseRule />
                  </IntentButton>
                ) : undefined
              }
            >
              <LocaleDrafts.AmendingUseBylaws />
            </OneButton>
          </Stack>
        </Alert>
      ) : null}

      {counts ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.DueSoFarTitle />}>
          <Stack tight>
            <span>
              <DuesWhole code={counts.votes ? 'dues-whole-to-vote' : 'dues-whole-to-stand'} what={sends && withArticle(sends.one)} /> <LocaleDrafts.DueSoFarNote />
            </span>
            <div>
              <Button size="sm" render={<Link href={`/drafts/${draft.id}/policies/${encodeURIComponent(id)}/so-far`} />} nativeButton={false}>
                <LocaleDrafts.DueSoFarButton />
              </Button>
            </div>
          </Stack>
        </Alert>
      ) : null}

      <AskedBefore draft={draft.id} at={asked} />
      {isAgreeing(policy) ? <AgreesTo policy={policy} followed={await followedBy(site)} /> : null}

      {decides(policy) && wrong.length > 0 ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleDrafts.CameOut count={wrong.length} />}>
          <Stack tight>
            <span>
              <LocaleDrafts.CameOutNote />
            </span>
            <ul>
              {wrong.map((example) => (
                <li key={example.id}>
                  {example.title}: <Differs policy={policy} example={example} result={resultOf(example.id)} />
                </li>
              ))}
            </ul>
            <OneButton action={adjust} intent="agree">
              <LocaleDrafts.CameOutRight />
            </OneButton>
          </Stack>
        </Alert>
      ) : null}

      {simple ? (
        <>
          <PolicyText policy={policy} currency={currency} />
          <YearByMonth site={site} handbook={handbook} policy={policy} answers={asked && `/drafts/${draft.id}/${asked}`} />
          <InTheApps handbook={handbook} id={id} locale={place.locale} advised />
          <InNumbers policy={policy} />
          {problems.length > 0 ? <Problems problems={problems} handbook={handbook} /> : null}
          {used}
          {decides(policy) || values.length > 0 ? (
            <Section title={<LocaleDrafts.Adjust />}>
              {isAdjustable(policy) || values.length > 0 ? (
                <AdjustForm key={seen} rules={isAdjustable(policy) ? adjustableIn(policy, currency) : []} values={values} currency={currency} action={adjust} seen={seen} />
              ) : null}
              {decides(policy) ? (
                <Folded title={policy.kind === 'permission' ? <LocaleDrafts.AlsoTitle /> : <LocaleDrafts.AlsoTitleChoice />}>
                  <AlsoForm key={seen} kind={policy.kind} action={adjust} seen={seen} />
                </Folded>
              ) : null}
            </Section>
          ) : null}
        </>
      ) : null}

      <Folds open={simple ? [] : ['write', 'examples']}>
        <Fold value="write" title={simple ? <LocaleDrafts.WholeEditor /> : <LocaleDrafts.TheRule />} note={simple ? <LocaleDrafts.WholeEditorNote /> : undefined}>
          <Reads
            title={<LocaleDrafts.HowItReads />}
            reads={
              <>
                <PolicyText policy={policy} currency={currency} />
                {simple ? null : (
                  <>
                    <YearByMonth site={site} handbook={handbook} policy={policy} answers={asked && `/drafts/${draft.id}/${asked}`} />
                    <InTheApps handbook={handbook} id={id} locale={place.locale} advised />
                    <InNumbers policy={policy} />
                    {problems.length > 0 ? <Problems problems={problems} handbook={handbook} /> : null}
                    {used}
                  </>
                )}
                {complete ? (
                  <Rego open={<Locale.ReadRego />} close={<Locale.HideRego />} label={await Locale.RegoOf.text({ title: policy.title })}>
                    {policyToRego(policy, regoOptions(handbook))}
                  </Rego>
                ) : null}
              </>
            }
          >
            <PolicyEditor
              policy={policy}
              others={Object.values(handbook.policies).flatMap((other) => (other.id !== id && decides(other) ? [{ value: other.id, label: other.title }] : []))}
              currency={currency}
              action={action}
              seen={seen}
            />
          </Reads>
        </Fold>

        {simulation && simulation.asking.length > 0 ? (
          <Fold value="try" title={<Locale.TryIt />} note={simulation.asking.length > 1 || Object.keys(simulation.titles).length > 1 ? <Locale.TryItWith /> : <LocaleDrafts.TryItDraft />}>
            <TryPolicy policy={id} asking={simulation.asking} titles={simulation.titles} currency={currency} action={askDraft.bind(null, place, draft.id, id)} draft={draft.id} />
          </Fold>
        ) : null}

        {namesSomebody(policy) ? null : (
          <Fold value="readers" title={<LocaleDrafts.ReadersTitle />} note={<ReadByShort readers={readers} />}>
            <ReadersForm key={seen} readers={readers} action={saveReaders.bind(null, place, draft.id, id)} seen={seen} />
          </Fold>
        )}

        {complete ? (
          <Fold value="terms" title={<Locale.ForPrograms />} note={<Locale.ForProgramsLede />}>
            <p>
              <Locale.KnownTo /> <code>{id}</code>
            </p>
            <Terms policy={policy} />
          </Fold>
        ) : null}

        {decides(policy) ? (
          <Fold value="examples" title={<LocaleDrafts.Examples />} note={complete ? <LocaleDrafts.ExamplesCount count={policy.examples.length} /> : undefined}>
            <Note>{complete ? <LocaleDrafts.ExamplesNote /> : <LocaleDrafts.ExamplesAfterRules />}</Note>
            {trial === null ? (
              <Alert status="danger" statusLabel={<Locale.StatusError />} title={<LocaleDrafts.CompilerFailed />} />
            ) : null}
            {policy.examples.map((example) => (
              <Stack tight key={example.id}>
                <Situation title={example.title} situation={situationInEnglish(policy, example.facts, { currency })} />
                <Outcome policy={policy} example={example} result={resultOf(example.id)} />
                <Folded title={<LocaleDrafts.EditExample />}>
                  <ExampleForm
                    policy={policy}
                    currency={currency}
                    example={example}
                    reasons={reasons}
                    action={saveExample.bind(null, place, draft.id, id, example.id)}
                    seen={seen}
                  />
                </Folded>
              </Stack>
            ))}
            {complete ? (
              <>
                <Suggested policy={policy} currency={currency} action={saveExample.bind(null, place, draft.id, id, null)} seen={seen} />
                <Folded title={<LocaleDrafts.AddExample />}>
                  {/* Afresh once one is added. */}
                  <ExampleForm key={policy.examples.length} policy={policy} currency={currency} reasons={reasons} action={saveExample.bind(null, place, draft.id, id, null)} seen={seen} />
                </Folded>
              </>
            ) : null}
          </Fold>
        ) : null}
      </Folds>

      <Section plain>
        <OneButton action={action} intent="delete" destructive quiet icon="delete" confirm={{ title: <LocaleDrafts.DeleteAsk title={policy.title || id} />, about: <LocaleDrafts.DeleteAbout />, yes: <LocaleDrafts.DeleteYes />, no: <LocaleDrafts.DeleteKeep /> }}>
          <LocaleDrafts.DeletePolicy />
        </OneButton>
      </Section>
    </Page>
  )
}

/** What an example was said to be, and what it is now. */
async function Differs({ policy, example, result }: { policy: DecidingPolicy; example: Example; result?: ExampleResult }) {
  const [yes, no, nothing] = await Promise.all([Locale.Yes.text(), Locale.No.text(), LocaleDrafts.AnswerNothing.text()])
  const label = (outcome: string | null | undefined) => (policy.kind === 'choice' && policy.outcomes.find(({ id }) => id === outcome)?.label) || nothing
  const was = 'allow' in example.expect ? (example.expect.allow ? yes : no) : label(example.expect.outcome)
  const answer = result?.answer
  const is = !answer || answer.missing.length > 0 ? nothing : answer.kind === 'permission' ? (answer.allow ? yes : no) : answer.kind === 'choice' ? label(answer.outcome) : nothing
  return was === is ? <LocaleDrafts.CameOutReason /> : <LocaleDrafts.CameOutAs was={was.toLowerCase()} now={is.toLowerCase()} />
}

function Suggested({ policy, currency, action, seen }: { policy: DecidingPolicy; currency: string; action: Parameters<typeof SuggestedExample>[0]['action']; seen: string }) {
  const suggestions = suggestExamples(policy, { currency })
  if (suggestions.length === 0) return null
  return (
    <Stack>
      <Stack tight>
        <h3>
          <LocaleDrafts.Suggested />
        </h3>
        <Note>
          <LocaleDrafts.SuggestedNote />
        </Note>
      </Stack>
      {suggestions.slice(0, 5).map((suggestion) => (
        <SuggestedExample
          key={digestOf(suggestion.facts)}
          policy={policy}
          title={suggestion.title}
          facts={suggestion.facts}
          situation={situationInEnglish(policy, suggestion.facts, { currency })}
          action={action}
          seen={seen}
        />
      ))}
    </Stack>
  )
}
