import { answering, getRevision } from '@fairgarden/procedure/lib/api'

// One compiled policy, by its revision; `current` is the one in force.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getRevision(site, name))
}
