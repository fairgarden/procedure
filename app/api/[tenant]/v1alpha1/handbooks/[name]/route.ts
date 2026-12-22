import { affiliateAsking, answering, getHandbook } from '@fairgarden/procedure/lib/api'

// The documents whole, by the number of a version that was adopted, or `current`:
// which an affiliate of this organization may have too, and as it was at a moment, `?asOf=2026-12-21T00:00:00Z`.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  const asOf = new URL(request.url).searchParams.get('asOf')
  return answering(request, tenant, (site, affiliate) => getHandbook(site, name, { asOf, affiliate }), name === 'current' ? affiliateAsking : undefined)
}
