import { answering, listProcedures } from '@fairgarden/procedure/lib/api'

// Every procedure in force.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => {
  const { tenant } = await params
  return answering(request, tenant, (site) => listProcedures(site))
}
