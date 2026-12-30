import { signOutUrl } from '@fairgarden/procedure/lib/auth'
import { endSession, forgetCame, forgetWanted } from '@fairgarden/procedure/lib/session'
import { resolveSite } from '@fairgarden/procedure/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// Sign out here, then at the site's id service, which asks the person to
// confirm, and is where they stay. Only from this service's own pages: another
// site's form cannot sign anyone out.
export const POST = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(site.url).origin) {
    return new Response('Sign out from this service.', { status: 403 })
  }
  const session = await endSession(site)
  await forgetWanted(site)
  await forgetCame(site)
  return Response.redirect((await signOutUrl(site, session?.idToken)) ?? `${site.url}/?error=signed_out_here`, 303)
}
