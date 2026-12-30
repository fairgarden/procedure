import { beginSignIn } from '@fairgarden/procedure/lib/auth'
import { isOwnPath } from '@fairgarden/procedure/lib/flow-state'
import { withoutValues } from '@fairgarden/procedure/lib/log'
import { forgetCame, hasJustCome, isOpened, keepForAgain, knownSession, saveFlow } from '@fairgarden/procedure/lib/session'
import { resolveSite } from '@fairgarden/procedure/lib/site'

type Params = { params: Promise<{ tenant: string }> }

/** The page it is for: one of this site's. */
const pageOf = (request: Request): string => {
  const asked = new URL(request.url).searchParams.get('returnTo')
  return isOwnPath(asked) ? asked : '/'
}

/**
 * Off to the site's id service to sign in; it comes back to /auth/callback.
 * Every page sends whoever is not signed in here, by itself, so this is what
 * sees that it begins only for somebody who opened one, and does not go round.
 * `?consent` asks the person again what to share.
 */
export const GET = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  // A script that asked for a page is told nothing, so that the browser opens it instead.
  if (!isOpened(request)) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })

  const page = pageOf(request)
  const failed = async (error: string) => {
    await keepForAgain(site, page)
    return Response.redirect(`${site.url}/?${new URLSearchParams({ error })}`, 303)
  }
  // Back from there a moment ago, and nobody is signed in all the same.
  if (await hasJustCome()) {
    const { session, outsider, over } = await knownSession(site)
    await forgetCame(site)
    if (!session && !outsider) return failed(over ? 'ended_meanwhile' : 'not_kept')
  }
  try {
    const { url, flow } = await beginSignIn(site, page, { consent: new URL(request.url).searchParams.has('consent') })
    await saveFlow(site, flow)
    return Response.redirect(url, 303)
  } catch (error) {
    console.error('[procedure] nobody can sign in', withoutValues(error))
    return failed('unreachable')
  }
}

/**
 * A form that somebody sent without JavaScript once they were signed out: the
 * page it was on sends the browser here with it. That begins no sign-in, but
 * says that nothing came of it, and leads back to that page.
 */
export const POST = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  await keepForAgain(site, pageOf(request))
  return Response.redirect(`${site.url}/?error=signed_out`, 303)
}
