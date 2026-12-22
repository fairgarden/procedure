import { Alert } from '@fairgarden/design/feedback/alert'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { signPolicies } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { agreedDigest, waitsFor } from '@fairgarden/procedure/lib/handbook/agreed'
import { bindingsIn, bindingsOnUs } from '@fairgarden/procedure/lib/handbook/bindings'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { onlyThere } from '@fairgarden/procedure/lib/handbook/repository'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { newestOf, type Followed, type FollowedOrganization } from '@fairgarden/procedure/lib/parents'
import type { Standing } from '@fairgarden/procedure/lib/people'
import type { Session } from '@fairgarden/procedure/lib/session'
import { signsFor } from '@fairgarden/procedure/lib/signatures'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Stack } from '@fairgarden/procedure/lib/ui/Page'
import { SignForm } from '@fairgarden/procedure/lib/ui/SignForms'

/** An organization that this one follows has changed its documents, and it has yet to be looked over here. */
export function WaitingNotice({
  parent: { id, name, waiting },
  organization,
  now,
  seeing = false,
}: {
  parent: FollowedOrganization
  organization: Handbook['organization']
  now: Date
  /** On the page that shows what changed, which it need not lead to. */
  seeing?: boolean
}) {
  if (!waiting) return null
  const { due } = waiting
  const late = due !== undefined && due < now
  return (
    <Alert status={late ? 'warning' : 'info'} statusLabel={late ? <Locale.StatusWarning /> : <Locale.StatusInformation />} title={<Locale.WaitingTitle name={name} />}>
      <Stack>
        <p>{!due ? <Locale.WaitingAny /> : late ? <Locale.WaitingOverdue date={localTo(organization, due)} /> : <Locale.WaitingBy date={localTo(organization, due)} />}</p>
        {seeing ? null : (
          <Stack row>
            <Button render={<Link href={`/parents/${id}/changes`} />} nativeButton={false}>
              <Locale.WaitingSee />
            </Button>
          </Stack>
        )}
      </Stack>
    </Alert>
  )
}

/** What waits for this organization to sign it, for whoever signs for it or can have it agreed to. */
export function ToSign({ handbook, followed, session, standing, place }: { handbook: Handbook; followed: Followed; session: Session; standing: Standing; place: Place }) {
  const signs = signsFor(handbook, standing)
  const ours = signs ? bindingsIn(handbook).filter((binding) => waitsFor(handbook, binding, 'us') && !onlyThere(handbook, { kind: 'policies', id: binding.id })) : []
  const theirs = standing.drafts
    ? followed.organizations.flatMap((parent) => (parent.parent ? bindingsOnUs(newestOf(parent)).flatMap((binding) => (waitsFor(newestOf(parent), binding, 'them') ? [{ parent, binding }] : [])) : []))
    : []
  if (ours.length + theirs.length === 0) return null
  return (
    <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<Locale.ToSign count={ours.length + theirs.length} />}>
      <Stack>
        <Stack tight>
          {theirs.map(({ parent, binding }) => (
            <Link key={`${parent.id}/${binding.id}`} href={`/parents/${parent.id}/policies/${binding.id}`}>
              {binding.title}
            </Link>
          ))}
          {ours.map(({ id, title }) => (
            <Link key={id} href={`/policies/${id}`}>
              {title}
            </Link>
          ))}
        </Stack>
        {/* One agreement that changed is signed for everybody who is bound by it. */}
        {ours.length > 1 ? (
          <Folded title={<Locale.SignAll count={ours.length} />}>
            <SignForm
              organization={handbook.organization.name}
              name={session.name ?? undefined}
              as={signs?.position?.title}
              action={signPolicies.bind(null, place, Object.fromEntries(ours.map((binding) => [binding.id, agreedDigest(handbook, binding)])))}
            />
          </Folded>
        ) : null}
      </Stack>
    </Alert>
  )
}
