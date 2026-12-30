import { completeSignIn } from '@fairgarden/procedure/lib/auth'
import { beganJustNow, pageIn } from '@fairgarden/procedure/lib/flow-state'
import { href } from '@fairgarden/procedure/lib/href'
import { withoutValues } from '@fairgarden/procedure/lib/log'
import { rememberSignIn } from '@fairgarden/procedure/lib/people'
import { rememberPerson } from '@fairgarden/procedure/lib/remember'
import { databaseNow } from '@fairgarden/procedure/lib/revocations'
import { afterSignIn, keepForAgain, knownSession, saveCame, startSession, takeFlow } from '@fairgarden/procedure/lib/session'
import { resolveSite } from '@fairgarden/procedure/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// Back from the site's id service: check what it sent, and start a session
// on this site.
export const GET = async (request: Request, { params }: Params) => {
  const { tenant } = await params
  const site = resolveSite(tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const { origin } = new URL(site.url)
  const { search, searchParams: query } = new URL(request.url)
  const state = query.get('state') ?? ''
  const page = pageIn(state)

  // The front page, which says what went wrong, whatever page they were on the
  // way to: that one would send them to sign in again, and so round and round.
  const failed = async (error: string) => {
    await keepForAgain(site, page)
    return Response.redirect(`${site.url}/?${new URLSearchParams({ error })}`, 303)
  }

  const flow = await takeFlow(site, state)
  if (!flow) {
    // They are in by now, from another tab.
    const { session, outsider } = await knownSession(site)
    if (session ?? outsider) return Response.redirect(`${origin}${href(page, { tenant })}`, 303)
    return failed(beganJustNow(state) ? 'not_kept' : 'expired')
  }
  // Most often, the person cancelled signing in.
  if (query.has('error')) return failed(query.get('error')!)

  try {
    // From before the code is exchanged: what ends their sessions from then on ends this one, which may say what they were until then.
    const at = await databaseNow()
    const { session: told, member, advisor, roles, preferences } = await completeSignIn(site, search, flow)
    const session = { ...told, at }
    const known = await rememberSignIn(site.tenant, { ...session, member, advisor, roles })
    // It was ended while they were on the way here.
    if (!known) return failed('ended_meanwhile')
    await startSession(site, session)
    await saveCame(site)
    // Back where they started, in the language they read: the id service may
    // have just asked them.
    const locale = await rememberPerson(site, preferences)
    // Somebody who is no member is told so on the front page. The page they came for is kept, for when they are one.
    const to = await afterSignIn(site, { sub: session.sub, reads: known.reads, returnTo: page, again: flow.again })
    return Response.redirect(`${origin}${href(to, { tenant, locale })}`, 303)
  } catch (error) {
    console.error('[procedure] sign-in failed', withoutValues(error))
    return failed('sign_in_failed')
  }
}
