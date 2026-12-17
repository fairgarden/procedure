import { answering, getPosition } from '@fairgarden/procedure/lib/api'

// One position, by the name people are assigned to it by.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getPosition(site, name))
}
