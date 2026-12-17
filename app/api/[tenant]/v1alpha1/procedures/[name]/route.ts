import { answering, getProcedure } from '@fairgarden/procedure/lib/api'

// One procedure in force, by its id.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; name: string }> }) => {
  const { tenant, name } = await params
  return answering(request, tenant, (site) => getProcedure(site, name))
}
