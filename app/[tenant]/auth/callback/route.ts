import { completeSignIn } from '@fairgarden/procedure/lib/auth'
import { href } from '@fairgarden/procedure/lib/href'
import { withoutValues } from '@fairgarden/procedure/lib/log'
import { rememberSignIn } from '@fairgarden/procedure/lib/people'
import { rememberPerson } from '@fairgarden/procedure/lib/remember'
import { databaseNow } from '@fairgarden/procedure/lib/revocations'
import { afterSignIn, saveWanted, startSession, takeFlow } from '@fairgarden/procedure/lib/session'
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
    // From before the code is exchanged: what ends their sessions from then on ends this one, which may say what they were until then.
    const at = await databaseNow()
    const { session: told, member, advisor, roles, preferences } = await completeSignIn(site, search, flow)
    const session = { ...told, at }
    const known = await rememberSignIn(site.tenant, { ...session, member, advisor, roles })
    // It was ended while they were on the way here. As they sign in again, they go on to the page they came for.
    if (!known) {
      if (flow.returnTo !== '/') await saveWanted(site, { sub: session.sub, page: flow.returnTo })
      return failed('ended_meanwhile')
    }
    await startSession(site, session)
    // Back where they started, in the language they read: the id service may
    // have just asked them.
    const locale = await rememberPerson(site, preferences)
    const { origin } = new URL(url)
    // Somebody who is no member is told so on the front page. The page they came for is kept, for when they are one.
    const to = await afterSignIn(site, { sub: session.sub, reads: known.reads, returnTo: flow.returnTo, again: flow.again })
    return Response.redirect(`${origin}${href(to, { tenant, locale })}`, 303)
  } catch (error) {
    console.error('[procedure] sign-in failed', withoutValues(error))
    return failed('sign_in_failed')
  }
}
