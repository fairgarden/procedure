import { beginSignIn } from '@fairgarden/procedure/lib/auth'
import { saveFlow } from '@fairgarden/procedure/lib/session'
import { resolveSite } from '@fairgarden/procedure/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// Off to the site's id service to sign in; it comes back to /auth/callback.
// `?consent` asks the person again what to share.
export const GET = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const query = new URL(request.url).searchParams
  const returnTo = query.get('returnTo')
  const { url, flow } = await beginSignIn(
    site,
    returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/',
    { consent: query.has('consent') }
  )
  await saveFlow(site, flow)
  return Response.redirect(url, 303)
}
