import type { ReactNode } from 'react'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { signPolicies, signTheirPolicy, startAgreeing, writeDownSignature } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { agreedDigest, agreedPieces, toSign, type Side } from '@fairgarden/procedure/lib/handbook/agreed'
import { agreementTo, bindingsOnUs, bindingsTo, lastSigned, signatoriesOf, type AgreeingPolicy, type BindingPolicy } from '@fairgarden/procedure/lib/handbook/bindings'
import { namespaceOf, type Handbook, type Id } from '@fairgarden/procedure/lib/handbook/model'
import { standardsIn } from '@fairgarden/procedure/lib/handbook/standards'
import { onlyThere } from '@fairgarden/procedure/lib/handbook/repository'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { confirmedOf, partOf } from '@fairgarden/procedure/lib/meeting'
import { papersOf } from '@fairgarden/procedure/lib/papers'
import { newestOf, parentsOf, type Followed, type FollowedOrganization } from '@fairgarden/procedure/lib/parents'
import type { Confirmed } from '@fairgarden/procedure/lib/proofs'
import { signsFor } from '@fairgarden/procedure/lib/people'
import { anybodySigns } from '@fairgarden/procedure/lib/signatures'
import { ownAt, partiesIn, piecesAt, provenNow, theirsAt, type ReadAt } from '@fairgarden/procedure/lib/signed'
import type { Site } from '@fairgarden/procedure/lib/site'
import type { Viewer } from '@fairgarden/procedure/lib/viewer'
import { BindingState, BindsWhom, BoundWho, onDay, SignatureSides, signedBy, WhatIsSigned } from './Binding'
import { Citation } from './Citation'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import { KeepPaper } from './KeepPaper'
import { OneButton } from './OneButton'
import { Note, Section, Stack } from './Page'
import { PaperForm, SignForm } from './SignForms'

type Reader = Required<Pick<Viewer, 'session' | 'standing'>>

/** Whoever signs for this organization, by position: "President". */
async function Whose({ handbook, tenant }: { handbook: Handbook; tenant: string }) {
  const titles = signatoriesOf(handbook).map(({ title }) => title)
  const positions = new Intl.ListFormat('en', { type: 'disjunction' }).format(titles)
  if (await anybodySigns(tenant, handbook)) return <Note>{titles.length === 0 ? <Locale.SignWhoseOfficer /> : <Locale.SignWhose positions={positions} />}</Note>
  return <Note>{titles.length === 0 ? <Locale.SignNobodyOfficer /> : <Locale.SignNobody positions={positions} />}</Note>
}

/** Which ways it may go to somebody who signs on paper, where the documents say. */
function HowSent({ handbook }: { handbook: Handbook }) {
  const policy = standardsIn(handbook).get('delivery.fairgarden.org/policies/agreements')
  return policy ? (
    <Note>
      <Locale.HowItIsSent /> {' '}
      <Citation handbook={handbook} kind="policies" id={policy.id} href={`/policies/${policy.id}`}>
        {policy.title}
      </Citation>
    </Note>
  ) : null
}

/**
 * How far signing it has come: what there is to sign, and by whom; or who last
 * did. With every time before that, each to read as it was signed.
 */
async function Signings({
  handbook,
  binding,
  names,
  first,
  todo,
  read,
  at,
  confirmed,
  meeting,
}: {
  handbook: Handbook
  binding: BindingPolicy
  names: Record<Side, string>
  first: Side
  todo: Partial<Record<Side, ReactNode>>
  read: ReadAt
  /** Where the binding policy is read. */
  at: string
  /** The keys that somebody here saw to be the other side's. */
  confirmed: readonly Confirmed[]
  /** Where they make sure of the other side. */
  meeting?: string
}) {
  const { signings } = binding.binds
  if (!signings) return null
  const [left, last] = [toSign(handbook, binding), lastSigned(binding)]
  const before = left?.since ? await piecesAt(read, left.since, binding.id) : undefined
  // The one whose signatures are shown: the last, unless what is to be signed now has none yet.
  const shown = left ? signings.find((signing) => signing === signings.at(-1) && signing.digest === left.digest) : last
  const proven = shown ? await provenNow(handbook, binding, shown, { us: first === 'us' ? [] : confirmed, them: first === 'us' ? confirmed : [] }) : {}
  const waiting = left ? (['us', 'them'] as const).filter((side) => !left.signed[side]) : []
  // The one that is there already is on this page.
  const past = signings.flatMap((signing, index) => (signing.us && signing.them && (left || signing !== last) ? [{ signing, index }] : []))
  return (
    <>
      {left ? (
        <Alert
          status={left.since ? 'warning' : 'info'}
          statusLabel={left.since ? <Locale.StatusWarning /> : <Locale.StatusInformation />}
          title={left.since ? <Locale.SigningChanged /> : <Locale.BindingWaiting />}
        >
          {left.since ? (
            <Locale.SigningChangedNote date={onDay(signedBy(left.since))} />
          ) : waiting.length === 2 ? (
            <Locale.BindingWaitingBoth />
          ) : (
            <Locale.BindingWaitingFor organization={names[waiting[0]]} />
          )}
        </Alert>
      ) : last ? (
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<Locale.BindingSigned date={onDay(signedBy(last))} />} />
      ) : null}
      {left?.since && !before ? (
        <Note>
          <Locale.SigningBeforeGone />
        </Note>
      ) : null}
      {left ? <WhatIsSigned before={before} after={agreedPieces(handbook, binding)} /> : null}
      <SignatureSides signed={left?.signed ?? last ?? {}} names={names} first={first} proven={proven} meeting={meeting} todo={left ? todo : { us: todo.us && last?.us?.paper ? todo.us : undefined, them: todo.them && last?.them?.paper ? todo.them : undefined }} />
      {past.length > 0 ? (
        <Folded title={<Locale.SigningsPast />}>
          <Items>
            {past.toReversed().map(({ signing, index }) => (
              <Item key={index} href={`${at}/signed/${index + 1}`} title={index === 0 ? <Locale.SignedFirst date={onDay(signedBy(signing))} /> : <Locale.SignedLater date={onDay(signedBy(signing))} />} />
            ))}
          </Items>
        </Folded>
      ) : null}
      <p>
        <Link href={`${at}/signed/${left ? 'next' : signings.indexOf(last!) + 1}`}>{left ? <Locale.SigningPrint /> : <Locale.SigningRead />}</Link>
      </p>
    </>
  )
}

/** A policy of this organization's that binds an affiliate: whom, to what, and who has signed it, with what whoever reads it can do about that. */
export async function OurBinding({ handbook, binding, site: { tenant, url }, place, session, standing }: { handbook: Handbook; binding: BindingPolicy; site: Site; place: Place } & Reader) {
  const { signings } = binding.binds
  const parties = partiesIn(handbook, binding, url)
  const names = { us: parties.us.name, them: parties.them.name }
  const there = parties.them.url
  const [confirmed, papers] = await Promise.all([confirmedOf(tenant, there), standing!.officer ? papersOf(tenant, binding.id) : []])
  const signs = signsFor(handbook, standing!)
  // Its files are changed where they are kept.
  const fixed = onlyThere(handbook, { kind: 'policies', id: binding.id })
  const left = toSign(handbook, binding)
  const now = left?.signed ?? lastSigned(binding)
  const digest = left?.digest ?? lastSigned(binding)?.digest
  const paperAt = (side: Side) => href(`/policies/${binding.id}/signed/${left ? 'next' : signings!.indexOf(lastSigned(binding)!) + 1}/paper/${side}`, place)
  const paper = (side: Side) =>
    !standing!.officer || fixed ? null : left && !left.signed[side] ? (
      // Who has a site signs there: nobody says for them that they have.
      side === 'them' && there ? null : <Folded title={<Locale.PaperTitle />}>
        <PaperForm organization={names[side]} action={writeDownSignature.bind(null, place, binding.id, side)} />
      </Folded>
    ) : now?.[side]?.paper ? (
      <Stack tight>
        {papers.some((one) => one.side === side && one.digest === digest) ? (
          <p>
            <a href={paperAt(side)}>
              <Locale.PaperCopy />
            </a>
          </p>
        ) : (
          <Folded title={<Locale.PaperAdd />}>
            <KeepPaper to={paperAt(side)} />
          </Folded>
        )}
        {left?.signed[side] || signings?.at(-1) === lastSigned(binding) ? (
          <OneButton
            action={writeDownSignature.bind(null, place, binding.id, side)}
            intent="remove:signature"
            small
            quiet
            destructive
            icon="delete"
            confirm={{ title: <Locale.PaperRemoveAsk />, about: <Locale.PaperRemoveAbout />, yes: <Locale.PaperRemove />, no: <Locale.PaperRemoveKeep /> }}
          >
            <Locale.PaperRemove />
          </OneButton>
        ) : null}
      </Stack>
    ) : null
  return (
    <Section title={<Locale.BindingTitle />}>
      <BindsWhom handbook={handbook} binding={binding} />
      <Signings
        handbook={handbook}
        binding={binding}
        names={names}
        first="us"
        read={ownAt({ tenant })}
        confirmed={confirmed}
        meeting={there && standing!.officer ? `/meet/${partOf(there)}` : undefined}
        at={`/policies/${binding.id}`}
        todo={{
          us: (
            <>
              {!left || left.signed.us || fixed ? null : signs ? (
                <SignForm organization={names.us} name={session!.name ?? undefined} as={signs.position?.title} action={signPolicies.bind(null, place, { [binding.id]: left.digest })} />
              ) : (
                <Whose handbook={handbook} tenant={tenant} />
              )}
              {paper('us')}
            </>
          ),
          them: (
            <>
              {!left || left.signed.them ? null : (
                <>
                  <Note>{there ? <Locale.TheySign /> : <Locale.TheySignOnPaper />}</Note>
                  {there ? null : <HowSent handbook={handbook} />}
                </>
              )}
              {paper('them')}
            </>
          ),
        }}
      />
      {signings && fixed ? (
        <Note>
          <Locale.SignedInRepository />
        </Note>
      ) : null}
    </Section>
  )
}

/**
 * A policy of an organization that this one follows, which binds this one. Its
 * members decide whether to agree to it, as they decide anything, and whoever
 * signs for it then does; that is sent to the other's site. And again, to what
 * has changed, whenever it does.
 */
export async function BindingOnUs({ parent, binding, own, site, place, session, standing }: { parent: FollowedOrganization; binding: BindingPolicy; own: Handbook; site: Site; place: Place } & Reader) {
  const theirs = newestOf(parent)
  // As they have it: this one is the other side there.
  const names = { us: parent.name, them: own.organization.name }
  const there = (await parentsOf(site)).find(({ name }) => name === parent.parent)?.url
  const meeting = there && standing!.officer ? `/meet/${partOf(there)}` : undefined
  const left = toSign(theirs, binding)
  const agreement = agreementTo(own, theirs, binding.id)
  const agreed = agreement?.agrees.digest === left?.digest
  const signs = signsFor(own, standing!)
  const todo =
    !left || left.signed.them ? null : !parent.parent ? (
      // Their documents are here, and no address of theirs.
      <>
        <Note>
          <Locale.SignOnPaperFor organization={parent.name} />
        </Note>
        <HowSent handbook={own} />
      </>
    ) : !agreed ? (
      <Stack tight>
        <p>{agreement || left.since ? <Locale.AgreeAgain /> : <Locale.AgreeFirst organization={parent.name} />}</p>
        {standing!.drafts ? (
          <OneButton action={startAgreeing.bind(null, place, parent.id, binding.id, await Locale.Affiliates.text())} intent="start" solid>
            {left.since ? <Locale.AgreeStartAgain /> : <Locale.AgreeStart />}
          </OneButton>
        ) : null}
      </Stack>
    ) : (
      <>
        <Note>
          <Locale.AgreedIn /> <AgreementLink agreement={agreement!} handbook={own} />
        </Note>
        {signs ? (
          <SignForm organization={names.them} name={session!.name ?? undefined} as={signs.position?.title} action={signTheirPolicy.bind(null, place, parent.id, binding.id)} />
        ) : (
          <Whose handbook={own} tenant={site.tenant} />
        )}
        {meeting ? (
          <p>
            <Link href={meeting}>
              <Locale.MeetThem />
            </Link>
          </p>
        ) : null}
      </>
    )
  return (
    <Section title={<Locale.BindingTitle />}>
      <BindsWhom handbook={theirs} binding={binding} from={`/parents/${parent.id}`} />
      <Signings handbook={theirs} binding={binding} names={names} first="them" read={theirsAt(site, parent)} confirmed={await confirmedOf(site.tenant, there)} meeting={meeting} at={`/parents/${parent.id}/policies/${binding.id}`} todo={{ them: todo }} />
    </Section>
  )
}

function AgreementLink({ agreement: { id, title }, handbook }: { agreement: AgreeingPolicy; handbook: Handbook }) {
  return (
    <Citation handbook={handbook} kind="policies" id={id} href={`/policies/${id}`}>
      {title}
    </Citation>
  )
}

/** Where this organization agrees to another's policy: that policy, to read, and to sign. */
export function AgreesTo({ policy, followed }: { policy: AgreeingPolicy; followed: Followed }) {
  const parent = followed.organizations.find(({ handbook }) => namespaceOf(handbook.organization) === policy.agrees.with)
  const theirs = parent && newestOf(parent)
  const binding = theirs && bindingsOnUs(theirs).find(({ id }) => id === policy.agrees.to)
  if (!binding) return null
  return (
    <Section title={<Locale.AgreesTo />}>
      {agreedDigest(theirs, binding, [policy.agrees.digest]) === policy.agrees.digest ? null : (
        <Note>
          <Locale.AgreedToChanged />
        </Note>
      )}
      <Items>
        <Item href={`/parents/${parent.id}/policies/${binding.id}`} title={binding.title} meta={<BindingState binding={binding} />}>
          {parent.name}
        </Item>
      </Items>
    </Section>
  )
}

/** Who is bound by a policy, each by the policy that binds them. */
export function BoundBy({ handbook, id, from = '' }: { handbook: Handbook; id: Id; from?: string }) {
  const those = bindingsTo(handbook, id)
  if (those.length === 0) return null
  return (
    <Section title={<Locale.BoundBy />}>
      <BindingItems handbook={handbook} bindings={those} from={from} />
    </Section>
  )
}

/** Binding policies, each by whom it binds. */
export function BindingItems({ handbook, bindings, from = '' }: { handbook: Handbook; bindings: readonly BindingPolicy[]; from?: string }) {
  return (
    <Items>
      {bindings.map((binding) => (
        <Item
          key={binding.id}
          title={
            <Citation handbook={handbook} kind="policies" id={binding.id} href={`${from}/policies/${binding.id}`} theirs={from ? handbook.organization.name : undefined}>
              {binding.title}
            </Citation>
          }
          meta={<BindingState binding={binding} />}
        >
          <BoundWho handbook={handbook} binding={binding} />
        </Item>
      ))}
    </Items>
  )
}
