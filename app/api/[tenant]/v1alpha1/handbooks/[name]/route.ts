import { answering, getHandbook } from '@fairgarden/procedure/lib/api'

// The documents whole, by the number of a version that was adopted, or `current`.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getHandbook(site, name))
}
