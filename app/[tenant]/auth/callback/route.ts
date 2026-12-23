import { completeSignIn } from '@fairgarden/procedure/lib/auth'
import { href } from '@fairgarden/procedure/lib/href'
import { rememberSignIn } from '@fairgarden/procedure/lib/people'
import { rememberPerson } from '@fairgarden/procedure/lib/remember'
import { startSession, takeFlow } from '@fairgarden/procedure/lib/session'
import { resolveSite } from '@fairgarden/procedure/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// Back from the site's id service: check what it sent, and start a session
// on this site.
export const GET = async (request: Request, { params }: Params) => {
  const { tenant } = await params
  const site = resolveSite(tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const { url } = site
  const search = new URL(request.url).search
  const flow = await takeFlow(site)
  if (!flow) return Response.redirect(`${url}/?error=expired`, 303)

  // Home, which says what went wrong, whatever page they were on the way to:
  // some send someone signed out to sign in again, and so round and round.
  const failed = (error: string) => Response.redirect(`${url}/?${new URLSearchParams({ error })}`, 303)

  const query = new URLSearchParams(search)
  // Most often, the person cancelled signing in.
  if (query.has('error')) return failed(query.get('error')!)

  try {
    const { session, member, advisor, roles, preferences } = await completeSignIn(site, search, flow)
    await rememberSignIn(site.tenant, { ...session, member, advisor, roles })
    await startSession(site, session)
    // Back where they started, in the language they read: the id service may
    // have just asked them.
    const locale = await rememberPerson(site, preferences)
    const { origin } = new URL(url)
    return Response.redirect(`${origin}${href(flow.returnTo, { tenant, locale })}`, 303)
  } catch (error) {
    console.error('[procedure] sign-in failed', error)
    return failed('sign_in_failed')
  }
}
