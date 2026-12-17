import { answering, listCommittees } from '@fairgarden/procedure/lib/api'

// Every committee there is, the positions on it and what it looks after.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => listCommittees(site))
}
