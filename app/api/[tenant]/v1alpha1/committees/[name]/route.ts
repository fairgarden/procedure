import { answering, getCommittee } from '@fairgarden/procedure/lib/api'

// One committee, by the name people are assigned to it by.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getCommittee(site, name))
}
