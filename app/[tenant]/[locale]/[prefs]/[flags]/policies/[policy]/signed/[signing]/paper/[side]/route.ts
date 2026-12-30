import { ourSigned } from '@fairgarden/procedure/lib/signed'
import { paperOf, said, takePaper } from '@fairgarden/procedure/lib/signed-files'
import { askedFor, turnedAway, viewerOf } from '@fairgarden/procedure/lib/viewer'

type Props = { params: Promise<{ tenant: string; locale: string; policy: string; signing: string; side: string }> }

// What came back signed on paper, for officers to keep and to look at: see lib/papers.ts.
export const GET = async (request: Request, { params }: Props) => paperOf(await ourSigned(askedFor(request, params)), (await params).side)

/** What somebody chose is not kept for them once they are signed out; and that begins no sign-in, which only opening a page does. */
export const POST = async (request: Request, { params }: Props) => {
  const { tenant, locale, policy, side } = await params
  const place = { tenant, locale }
  const { site, session, outsider } = await viewerOf(tenant)
  if (!session && !outsider) {
    // The page the form is on says what it is told; a browser that sent it without JavaScript goes to one that does.
    if (request.headers.get('sec-fetch-mode') === 'cors') return said(401, 'You have been signed out, and this is not kept yet. Sign in again in another tab, then come back and press the button again.')
    return turnedAway(site, place, `/policies/${encodeURIComponent(policy)}`)
  }
  return takePaper(await ourSigned(askedFor(request, params)), side, session!.sub, place, request)
}
