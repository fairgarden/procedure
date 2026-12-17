import { answering, listRevisions } from '@fairgarden/procedure/lib/api'

// Every compiled policy that has been in force, the latest first.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => listRevisions(site))
}
