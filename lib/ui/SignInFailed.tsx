import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { pageToTryAgain } from '@fairgarden/procedure/lib/session'
import type { Site } from '@fairgarden/procedure/lib/site'
import { Page, Stack } from './Page'

/** What `?error=` says, by its code. */
const ERRORS: Record<string, ReactNode> = {
  access_denied: <Locale.ErrorAccessDenied />,
  ended_meanwhile: <Locale.ErrorEndedMeanwhile />,
  expired: <Locale.ErrorExpired />,
  not_kept: <Locale.ErrorNotKept />,
  sign_in_failed: <Locale.ErrorSignInFailed />,
  signed_out: <Locale.ErrorSignedOut />,
  signed_out_here: <Locale.ErrorSignedOutHere />,
  unreachable: <Locale.ErrorUnreachable />,
}
const what = (error: string): ReactNode => (Object.hasOwn(ERRORS, error) ? ERRORS[error] : <Locale.ErrorUnknown />)

/** Nothing went wrong with signing in for these: they are to do it once more. */
const SIGNED_OUT = ['signed_out', 'signed_out_here']

/** That signing in did not work, to somebody who is signed in all the same. */
export const SignInFailed = ({ error }: { error: string | undefined }) =>
  error ? (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.ErrorTitle />}>
      {what(error)}
    </Alert>
  ) : null

/**
 * The one page there is for somebody who is not signed in: every other sends
 * them to the id service. It says why they are here, and tries again only as
 * they say so.
 */
export async function NotSignedIn({ site, place, error }: { site: Site; place: Place; error: string }) {
  const page = await pageToTryAgain(site)
  return (
    <Page title={<Locale.NotSignedIn />} lede={what(error)}>
      <Stack row>
        <Button variant="solid" size="lg" render={<a href={signInHref(place, page)} />} nativeButton={false}>
          {SIGNED_OUT.includes(error) ? <Locale.SignIn /> : <Locale.TryAgain />}
        </Button>
      </Stack>
    </Page>
  )
}
