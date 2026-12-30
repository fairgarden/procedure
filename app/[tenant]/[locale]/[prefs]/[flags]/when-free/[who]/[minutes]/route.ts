import { LENGTHS } from '@fairgarden/procedure/lib/handbook/regular-days'
import { viewerOf } from '@fairgarden/procedure/lib/viewer'
import { isWhoMeets, whenFree } from '@fairgarden/procedure/lib/when-free'

const NO_STORE = { 'Cache-Control': 'no-store' }

// When the people who meet are free for a meeting of one length: for a form
// whose page came with the counts for another. Only for whoever can fill that
// form in.
export const GET = async (_request: Request, { params }: { params: Promise<{ tenant: string; who: string; minutes: string }> }) => {
  const { tenant, who, minutes } = await params
  const { site, standing } = await viewerOf(tenant)
  if (!standing) return new Response('Sign in first.', { status: 401, headers: NO_STORE })
  if (!standing.drafts) return new Response('Only somebody who writes drafts is told.', { status: 403, headers: NO_STORE })
  const asked = isWhoMeets(who) && Object.hasOwn(LENGTHS, minutes) ? await whenFree(site, who, Number(minutes)) : undefined
  if (!asked) return new Response('There is nothing here.', { status: 404, headers: NO_STORE })
  return Response.json(await asked.free, { headers: NO_STORE })
}
